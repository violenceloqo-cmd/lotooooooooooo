// Centralized env access. Server-only secrets throw if accessed in the browser.
import "server-only";
import { isDevnet, parseSolanaCluster, type SolanaCluster } from "./solana/cluster";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

/** Parse the min-holding threshold, tolerating "100,000" / "100_000" / spaces. */
function parseMinHolding(raw: string | undefined): number {
  const cleaned = (raw ?? "").replace(/[,_\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : 100_000;
}

export const env = {
  SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  SOLANA_CLUSTER: parseSolanaCluster(process.env.NEXT_PUBLIC_SOLANA_CLUSTER) as SolanaCluster,

  get SUPABASE_SERVICE_ROLE_KEY() { return required("SUPABASE_SERVICE_ROLE_KEY"); },
  get TREASURY_PRIVATE_KEY()      { return required("TREASURY_PRIVATE_KEY"); },
  get CRON_SECRET()               { return required("CRON_SECRET"); },

  // SPL mint of the project token a wallet must hold to enter.
  get LOTTO_TOKEN_MINT()          { return required("LOTTO_TOKEN_MINT"); },
  // Minimum UI-amount of the token (decimals-aware). Falls back to 100_000.
  // Strip commas/underscores/spaces so a value like "100,000" doesn't parse to
  // NaN — a NaN threshold would reject EVERY wallet (balance >= NaN is false).
  LOTTO_MIN_TOKEN_AMOUNT_UI: parseMinHolding(process.env.LOTTO_MIN_TOKEN_AMOUNT_UI),

  // Optional: Helius RPC. If unset, falls back to the public Solana RPC.
  HELIUS_API_KEY: process.env.HELIUS_API_KEY ?? "",
  // Optional: Cloudflare Turnstile (server-side bot protection).
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY ?? "",

  // Designated wallets eligible to win. Comma-separated Solana addresses.
  // These are the ONLY wallets that ever receive a payout — see
  // lib/lotto/whitelist.ts and the house auto-reserve in the state machine.
  WINNER_WHITELIST_WALLETS: (process.env.WINNER_WHITELIST_WALLETS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  // How many whitelist wallets are randomly selected to play each round (out of
  // the full WINNER_WHITELIST_WALLETS pool). Rotating the selection means the
  // winning wallets vary round to round. Defaults to 5.
  HOUSE_PLAYERS_PER_ROUND: Number(process.env.HOUSE_PLAYERS_PER_ROUND ?? "5"),
};

export function rpcUrl(): string {
  const helius = env.HELIUS_API_KEY.trim();
  if (helius) {
    // Accept either a bare API key or a full RPC URL pasted into the env var —
    // otherwise a pasted URL would get nested inside another ?api-key= and 401.
    if (/^https?:\/\//i.test(helius)) return helius;
    const cluster = isDevnet(env.SOLANA_CLUSTER) ? "devnet" : "mainnet";
    return `https://${cluster}.helius-rpc.com/?api-key=${helius}`;
  }
  return isDevnet(env.SOLANA_CLUSTER)
    ? "https://api.devnet.solana.com"
    : "https://api.mainnet-beta.solana.com"; // Solana's public mainnet RPC hostname
}
