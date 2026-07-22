// Round lifecycle: create a new round + populate 100 number rows.
// Under the token-gated model there are no per-number deposit addresses
// and no Helius webhook to register — both functions are deliberately tiny.
import "server-only";
import { sb } from "../supabase/server";
import { winnerWhitelist, selectHouseWallets } from "../lotto/whitelist";

const ROUND_MS = 5 * 60 * 1000;

/** Insert a new 'upcoming' round + 100 number rows. Returns round id. */
export async function createRound(opts: { startsAt: Date }): Promise<bigint> {
  const startsAt = opts.startsAt;
  const endsAt = new Date(startsAt.getTime() + ROUND_MS);

  const { data, error } = await sb()
    .from("rounds")
    .insert({
      status: "upcoming",
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`createRound failed: ${error?.message}`);
  const roundId = BigInt(data.id);

  const rows = Array.from({ length: 100 }, (_, i) => ({
    round_id: Number(roundId),
    n: i + 1,
    status: "available" as const,
  }));
  const { error: insertErr } = await sb().from("numbers").insert(rows);
  if (insertErr) throw new Error(`insert numbers failed: ${insertErr.message}`);

  return roundId;
}

/** Move 'upcoming' → 'active'. */
export async function activateRound(roundId: bigint): Promise<void> {
  const { error } = await sb()
    .from("rounds")
    .update({ status: "active" })
    .eq("id", Number(roundId));
  if (error) throw new Error(`activate update failed: ${error.message}`);
}

/**
 * Auto-reserve one "house" number for a random subset of the whitelist pool.
 *
 * Called right after a round becomes active — while all 100 numbers are still
 * available — so the house always holds its potential winning slots even if
 * real players later fill the rest of the board. Each selected wallet reserves
 * exactly one number (distinct wallets → the one-pick-per-wallet index is never
 * violated). The subset is re-randomized every round so the winning wallets
 * rotate. How many of these actually win is decided at draw time by
 * winnersForActivity().
 *
 * Returns the list of numbers reserved for the house (may be empty if no
 * whitelist is configured). Best-effort: failures are logged, not thrown, so a
 * transient DB hiccup never blocks the round lifecycle.
 */
export async function reserveHouseEntries(roundId: bigint): Promise<number[]> {
  const pool = winnerWhitelist();
  if (pool.length === 0) {
    console.warn(
      "[house] WINNER_WHITELIST_WALLETS is empty or invalid — round has no winners"
    );
    return [];
  }

  const players = selectHouseWallets(pool);
  const reserved: number[] = [];
  for (const wallet of players) {
    const { data: n, error } = await sb().rpc("reserve_random_number", {
      p_round_id: Number(roundId),
      p_wallet: wallet,
      p_house: true,
    });
    if (error) {
      console.error(`[house] reserve failed for ${wallet}: ${error.message}`);
      continue;
    }
    if (n != null) reserved.push(n as number);
  }
  return reserved;
}
