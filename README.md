# BLIND

Live Solana number game. 5-minute rounds. 100 numbers. **Token-gated entry** — hold at least `LOTTO_MIN_TOKEN_AMOUNT_UI` (default 100,000) of the project SPL token in your wallet to reserve a number. Players do **not** pick a number; the system assigns one at random ("blind pick"). Each round, 1–2 winning numbers belong to a fixed set of **designated wallets** (`WINNER_WHITELIST_WALLETS`) — only those wallets are ever paid, 0.2 SOL each, from the treasury.

> **This is not a fair or random lottery.** Winners are the operator's designated wallets, not drawn from all players. Reserving a number does not make a player eligible to win. This is disclosed to players in the UI (disclosure banner + "Who can win" rules section). Do not run this without that disclosure.

## How a round works

1. The state machine creates a new round and seeds 100 number rows (`1..100`).
2. When the round activates, it auto-reserves 1–2 "house" numbers (`is_house = true`) to distinct wallets from `WINNER_WHITELIST_WALLETS`, while the whole board is still available.
3. Players open the page, hit **Pick a number blindly**, and paste the wallet that holds the project token. `/api/reserve` verifies the token balance over RPC (classic SPL Token and Token-2022) and, if the balance is at or above the minimum, calls the `reserve_random_number` DB function to atomically assign a random available number. A partial unique index enforces one pick per wallet per round.
4. At round end (`ends_at`), the state machine designates the round's `is_house` numbers as the winners — there is no blockhash draw.
5. The state machine queues a payout row for each winning house number, then `processPayouts` drains them by signing and sending 0.2 SOL from `TREASURY_PRIVATE_KEY` to each designated wallet.

No on-chain deposits, no webhook plumbing, no sweep/refund queues — the entry gate is pure RPC + a single SQL update.

## Setup

### 1. Supabase

Create a project, then run the migrations in order in the SQL editor: [`0001_init.sql`](supabase/migrations/0001_init.sql) (base schema) then [`0002_whitelist_winners.sql`](supabase/migrations/0002_whitelist_winners.sql) (blind-pick function + `is_house` flag + relaxed winner-count constraint).

Confirm Realtime is enabled on the `numbers` and `rounds` tables (the migration does this via `alter publication`).

### 2. Project token

- Deploy/identify your SPL token mint on Solana (e.g. via pump.fun).
- Put the mint address in `LOTTO_TOKEN_MINT`.
- Set `LOTTO_MIN_TOKEN_AMOUNT_UI` to the human-readable minimum holding (default `100000`). Decimals are handled by the RPC's parsed `tokenAmount.uiAmount`, so you don't multiply by `10^decimals`.

### 3. Treasury

- Generate (or use an existing) Solana keypair as your treasury. Export the secret key (Phantom → Settings → Export private key) and put it in `TREASURY_PRIVATE_KEY` (base58 string or JSON byte array).
- Fund the treasury with enough SOL to cover ~50× max round payout (`50 × 5 × 0.2 = 50 SOL` recommended).

### 4. Designated winner wallets

- Put the wallets that should win into `WINNER_WHITELIST_WALLETS` as a comma-separated list of Solana addresses (typically 5). These are the **only** wallets that ever receive a payout.
- Optionally tune `HOUSE_WINNERS_MIN` / `HOUSE_WINNERS_MAX` (default 1–2 winners per round).
- These wallets do **not** need to hold the token — the state machine auto-reserves their numbers directly, bypassing the token gate.

### 5. Optional: Helius RPC

Put your Helius API key in `HELIUS_API_KEY` for a faster RPC endpoint. Unset, the app falls back to the public Solana RPC.

### 6. Optional: Cloudflare Turnstile

Create a site, copy the site key into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the secret into `TURNSTILE_SECRET_KEY`. Turnstile is enforced when `TURNSTILE_SECRET_KEY` is set — in dev you can leave it unset to bypass.

### 7. Env vars

Copy `.env.example` to `.env.local` and fill in every value.

### 8. Run

```bash
npm install
npm run dev
```

Then in a second terminal, trigger the state machine once to bootstrap the first round:

```bash
curl -H "Authorization: Bearer $(grep CRON_SECRET .env.local | cut -d= -f2)" http://localhost:3000/api/cron/tick
```

In production, Vercel Cron runs `/api/cron/tick` every minute automatically (configured in [`vercel.json`](vercel.json)).

## Deploy

1. Push to GitHub.
2. Connect the repo on Vercel.
3. Add all env vars from `.env.example` to the Vercel project.
4. Set `APP_URL` to your deployed URL.
5. First deploy registers the Vercel Cron automatically.

## Test plan (devnet first)

1. Set `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`.
2. Airdrop SOL to the treasury (`solana airdrop 5 <treasury_address> --url devnet`).
3. Create a devnet SPL token and mint at least 100,000 of it to a test wallet (`spl-token create-token --url devnet`, then `spl-token mint`). Set `LOTTO_TOKEN_MINT` to the new mint.
4. Run `npm run dev`, hit `/api/cron/tick` once to start a round.
5. Set `WINNER_WHITELIST_WALLETS` to one or more test wallets you control. Hit **Pick a number blindly** in the browser and paste the (token-holding) test wallet. Confirm a random number is assigned and flips to `reserved` instantly.
6. Wait 5 minutes. Verify the `active → completed` transition in `rounds`, that `winning_numbers` are the auto-reserved `is_house` numbers, and that a payout tx appears on the devnet explorer for a designated wallet only.
7. Flip `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet` and use your real pump.fun mint for production.

## Files

| Path | Purpose |
|---|---|
| `supabase/migrations/*.sql` | Schema (run them in order) |
| `lib/solana/token-holding.ts` | RPC check that a wallet holds ≥ N of the project token |
| `lib/solana/treasury.ts` | Treasury signer loader |
| `lib/solana/transfer.ts` | `sendSol` helper |
| `lib/lotto/whitelist.ts` | Designated winner wallets (the only wallets that can win) |
| `lib/rounds/state-machine.ts` | `tick()`: drives upcoming → active → completed; picks house winners |
| `lib/rounds/bootstrap.ts` | `createRound`, `activateRound`, `reserveHouseEntries` |
| `lib/payouts/process.ts` | Pays winners from treasury |
| `app/api/cron/tick/route.ts` | Vercel Cron entrypoint |
| `app/api/reserve/route.ts` | Token-gated blind-pick reservation endpoint |
| `app/api/round/current/route.ts` | Current-round summary for the browser |
| `app/api/feed/route.ts` | Public activity feed |
| `components/ui/*` | NumberGrid, ReservationModal, RoundTimer, WinnersBanner, ActivityFeed |
| `components/providers/RealtimeProvider.tsx` | Supabase Realtime subscriptions |

## Operational notes

- **Treasury balance**: keep at least `5 × 0.2 × N` SOL where `N` is the number of rounds you want to cover without topping up. ~50 SOL covers ~50 fully-claimed rounds.
- **Token-gate bypass**: the check happens server-side via Solana RPC. A wallet that proves the holding once can still transfer the tokens out afterwards and remain reserved — by design, per the simplest UX.
- **Cron failures**: the state machine is idempotent. If a tick fails, the next one resumes. Look for stuck rounds via `select * from rounds where status != 'completed'`.
- **Manual reconciliation**: failed payouts land in `payouts.status='failed'` after 3 attempts. Investigate `last_error`.
