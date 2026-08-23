// Shared lotto economics + token-gating (safe for client and server).

/** Payout per winning number (5 winners × 0.3 SOL = 1.5 SOL per round). */
export const PAYOUT_SOL = 0.3;
export const PAYOUT_LAMPORTS = 300_000_000;

/** Minimum UI amount of the project token a wallet must hold to enter. */
export const MIN_TOKEN_HOLDING_UI = 100_000;

/** Display ticker for the project token. Cosmetic only. */
export const TOKEN_TICKER = "CyberLotto";
