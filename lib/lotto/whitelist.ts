// Designated winner wallets — the ONLY wallets that can win a payout.
//
// WINNER_WHITELIST_WALLETS is a POOL. Each round the state machine randomly
// selects HOUSE_PLAYERS_PER_ROUND (default 5) wallets from the pool to play
// (auto-reserving one number each), so the winning wallets rotate round to
// round. At draw time, how many of those actually win scales with real-player
// activity (see winnersForActivity). No wallet outside the pool is ever paid.
// This is disclosed to players in the UI.
import "server-only";
import { env } from "../env";
import { isValidSolanaAddress } from "../solana/validate";

/** Valid, de-duplicated designated winner wallets (the full pool). */
export function winnerWhitelist(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const addr of env.WINNER_WHITELIST_WALLETS) {
    if (!isValidSolanaAddress(addr)) {
      console.warn(`[whitelist] skipping invalid wallet address: ${addr}`);
      continue;
    }
    if (seen.has(addr)) continue;
    seen.add(addr);
    out.push(addr);
  }
  return out;
}

/** Fisher-Yates shuffle (returns a new array). */
function shuffled<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick this round's house players — a random subset of the pool. */
export function selectHouseWallets(pool: string[]): string[] {
  const want = Math.floor(env.HOUSE_PLAYERS_PER_ROUND);
  const count = Math.min(Number.isFinite(want) && want > 0 ? want : 5, pool.length);
  return shuffled(pool).slice(0, count);
}

/**
 * How many house numbers win this round, given how many real (non-house)
 * players reserved a number. Fixed activity tiers:
 *
 *   1-10 players  → 1 winner
 *   10-30 players → 2 winners
 *   30-60 players → 3-4 winners (random)
 *   60+ players   → 5 winners (whole house)
 *
 * Capped at the number of house numbers actually in play this round.
 */
export function winnersForActivity(realPlayers: number, houseCount: number): number {
  if (houseCount <= 0) return 0;
  let k: number;
  if (realPlayers <= 10) k = 1;
  else if (realPlayers <= 30) k = 2;
  else if (realPlayers <= 60) k = 3 + Math.floor(Math.random() * 2); // 3 or 4
  else k = 5;
  return Math.min(k, houseCount);
}
