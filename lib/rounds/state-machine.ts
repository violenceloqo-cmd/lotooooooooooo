// Drives round transitions. Called every minute by /api/cron/tick.
//
//   upcoming → active     (when starts_at reached; auto-reserves the round's
//                          1-2 designated "house" winning numbers)
//   active   → completed  (when ends_at reached; the house numbers become the
//                          winners, queues their payouts, creates next round —
//                          all in the same tick)
//
// Winners are ONLY ever the designated-wallet house numbers (see
// reserveHouseEntries + lib/lotto/whitelist). There is no blockhash draw.
//
// Under the token-gated model there are no deposits / webhooks / sweeps /
// refunds — reservations are atomic at /api/reserve. The state machine is
// therefore intentionally tiny: lifecycle + payout draining.
import "server-only";
import { sb } from "../supabase/server";
import { activateRound, createRound, reserveHouseEntries } from "./bootstrap";
import { processPayouts } from "../payouts/process";
import { winnersForActivity } from "../lotto/whitelist";
import { PAYOUT_LAMPORTS } from "../lotto/constants";

/** Any round whose ends_at is older than this and isn't completed is
 *  considered zombied (RPC outage / missed cron tick around the draw) and
 *  is force-completed. Belt-and-suspenders. */
const ROUND_STUCK_AFTER_MS = 15 * 60 * 1000;
/** After a round completes, give the UI time to drop all winning balls into
 *  their pedestals (~5s) and let players see the winners (~25s extra) before
 *  the next round becomes active. */
export const REVEAL_DELAY_MS = 30 * 1000;

type RoundStatus = "upcoming" | "active" | "completed";

type Round = {
  id: number;
  status: RoundStatus;
  starts_at: string;
  ends_at: string;
  draw_blockhash: string | null;
  winning_numbers: number[] | null;
};

/** Any non-completed status. Legacy 'drawing'/'settling' rows from the old
 *  state machine are still recognized for cleanup. */
const LIVE_STATUSES = ["upcoming", "active", "drawing", "settling"] as const;

async function loadRound(id: number): Promise<Round | null> {
  const { data } = await sb().from("rounds").select("*").eq("id", id).maybeSingle();
  return (data as Round | null) ?? null;
}

async function loadCurrentRound(): Promise<Round | null> {
  const { data } = await sb()
    .from("rounds")
    .select("*")
    .in("status", LIVE_STATUSES as unknown as string[])
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Round | null) ?? null;
}

async function ensureUpcomingRound(): Promise<bigint> {
  const existing = await loadCurrentRound();
  if (existing) return BigInt(existing.id);
  return createRound({ startsAt: new Date() });
}

/** Collapse duplicate non-completed rounds down to one. */
async function dedupeLiveRounds(): Promise<string[]> {
  const { data: live } = await sb()
    .from("rounds")
    .select("id, status")
    .in("status", LIVE_STATUSES as unknown as string[])
    .order("id", { ascending: true });
  if (!live || live.length <= 1) return [];

  const priority = (s: string) =>
    s === "settling" ? 4 : s === "drawing" ? 3 : s === "active" ? 2 : 1;
  const keeper = live.slice().sort((a, b) => {
    const pa = priority(a.status as string);
    const pb = priority(b.status as string);
    if (pa !== pb) return pb - pa;
    return (b.id as number) - (a.id as number);
  })[0];

  const actions: string[] = [];
  for (const r of live) {
    if (r.id === keeper.id) continue;
    await sb()
      .from("rounds")
      .update({ status: "completed" })
      .eq("id", r.id as number);
    actions.push(`deduped duplicate round ${r.id} (was ${r.status})`);
  }
  return actions;
}

/** Force-complete any round whose ends_at is older than ROUND_STUCK_AFTER_MS. */
async function reapStuckRounds(): Promise<string[]> {
  const cutoff = new Date(Date.now() - ROUND_STUCK_AFTER_MS).toISOString();
  const { data: stuck } = await sb()
    .from("rounds")
    .select("id, status")
    .in("status", LIVE_STATUSES as unknown as string[])
    .lt("ends_at", cutoff);
  if (!stuck || stuck.length === 0) return [];
  const actions: string[] = [];
  for (const r of stuck) {
    await sb()
      .from("rounds")
      .update({ status: "completed" })
      .eq("id", r.id as number);
    actions.push(`reaped stuck round ${r.id} (was ${r.status})`);
  }
  return actions;
}

let tickInFlight: Promise<{ actions: string[] }> | null = null;

export async function tick(): Promise<{ actions: string[] }> {
  if (tickInFlight) return tickInFlight;
  tickInFlight = (async () => {
    try {
      return await runTick();
    } finally {
      tickInFlight = null;
    }
  })();
  return tickInFlight;
}

async function runTick(): Promise<{ actions: string[] }> {
  const actions: string[] = [];

  const reaped = await reapStuckRounds();
  actions.push(...reaped);

  const deduped = await dedupeLiveRounds();
  actions.push(...deduped);

  const roundId = await ensureUpcomingRound();
  let round = await loadRound(Number(roundId));
  if (!round) return { actions };
  const now = new Date();

  // upcoming → active
  if (round.status === "upcoming" && now >= new Date(round.starts_at)) {
    await activateRound(BigInt(round.id));
    // Claim the round's designated house winning numbers now, while the whole
    // board is still available. These are the only numbers that can win.
    const house = await reserveHouseEntries(BigInt(round.id));
    actions.push(
      `round ${round.id} → active` +
        (house.length ? ` (house numbers ${house.join(",")})` : " (no house numbers)")
    );
    round = await loadRound(round.id);
    if (!round) return { actions };
  }

  // active → completed
  if (round.status === "active" && now >= new Date(round.ends_at)) {
    // Winners come only from the round's house numbers (auto-reserved for
    // designated wallets at activation). How MANY of them win scales with real-
    // player activity: 1-2 when quiet, up to the whole whitelist when full.
    // No blockhash draw.
    const { data: reservedRows } = await sb()
      .from("numbers")
      .select("id, n, payout_wallet, is_house")
      .eq("round_id", round.id)
      .eq("status", "reserved");

    const rows = reservedRows ?? [];
    const houseRows = rows.filter((r) => r.is_house === true);
    const realPlayers = rows.length - houseRows.length;

    // Choose how many house numbers win, then pick that many at random.
    const winnerCount = winnersForActivity(realPlayers, houseRows.length);
    const shuffledHouse = houseRows.slice();
    for (let i = shuffledHouse.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledHouse[i], shuffledHouse[j]] = [shuffledHouse[j], shuffledHouse[i]];
    }
    const winnerRows = shuffledHouse.slice(0, winnerCount);
    const winners = winnerRows.map((r) => r.n as number).sort((a, b) => a - b);

    const { error: roundUpdErr } = await sb()
      .from("rounds")
      .update({
        status: "completed",
        draw_blockhash: null,
        // winning_numbers must be null (constraint) when there are no winners.
        winning_numbers: winners.length > 0 ? winners : null,
      })
      .eq("id", round.id);
    if (roundUpdErr) {
      throw new Error(
        `complete-round update failed: ${roundUpdErr.message}. ` +
          `If this mentions winning_numbers or is_house, your DB schema is out ` +
          `of date — run supabase/migrations/0002_whitelist_winners.sql.`
      );
    }

    if (winners.length > 0) {
      await sb()
        .from("numbers")
        .update({ is_winner: true })
        .eq("round_id", round.id)
        .in("n", winners);

      const payoutRows = winnerRows
        .filter((r) => !!r.payout_wallet)
        .map((r) => ({
          round_id: round!.id,
          number_id: r.id,
          payout_wallet: r.payout_wallet as string,
          amount_lamports: PAYOUT_LAMPORTS,
          status: "pending" as const,
        }));
      if (payoutRows.length > 0) {
        await sb().from("payouts").insert(payoutRows);
      }
    }

    actions.push(
      `round ${round.id} → completed, ${realPlayers} players, winners ` +
        `${winners.length ? winners.join(",") : "none"}`
    );
    const nextStartsAt = new Date(Date.now() + REVEAL_DELAY_MS);
    await createRound({ startsAt: nextStartsAt });
    actions.push(`new round queued (starts in ${Math.round(REVEAL_DELAY_MS / 1000)}s)`);
  }

  // Drain pending payouts every tick regardless of round status.
  const p = await processPayouts({ maxPerTick: 10 });
  if (p.sent) actions.push(`paid ${p.sent}`);

  return { actions };
}
