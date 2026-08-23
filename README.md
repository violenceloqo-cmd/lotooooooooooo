# LOTTO — The Space Hall

Multiplayer mini web-game on Solana. Players pick a Trader skin, walk into a pixel-art space hall, chat, and bet on the exact number they want (1–100) at the in-room betting terminal. Every 5 minutes the round ends and **5 winning numbers are drawn fairly at random**, streamed live on the giant wall screen for everyone in the room. Each winning pick pays 0.3 SOL from the treasury.

**Token-gated entry** — a wallet must hold at least `LOTTO_MIN_TOKEN_AMOUNT_UI` (default 100,000) of the project SPL token (`$LOTTO`) to place a bet. No fees, no deposits — just hold the bag.

## How a round works

1. The state machine creates a new round and seeds 100 number rows (`1..100`).
2. Players walk their Trader up to the betting terminal (or press `E` next to it), pick the exact number they want on the live board, and paste the wallet that holds `$LOTTO`. `/api/reserve` verifies the token balance over RPC (classic SPL Token and Token-2022) and atomically reserves the chosen number via the `reserve_chosen_number` DB function. A partial unique index enforces one bet per wallet per round.
3. At round end (`ends_at`), the state machine draws **5 distinct winning numbers with a CSPRNG** (`crypto.randomInt`) from all 100 numbers and stores them on the round.
4. The big screen in the game room streams the winning numbers one by one to every connected player.
5. Any reserved number that matches a drawn number wins: a payout row is queued and `processPayouts` sends 0.3 SOL from `TREASURY_PRIVATE_KEY` to the holder's wallet automatically.

## Multiplayer

Player presence, movement, and chat sync through **Supabase Realtime** (presence + broadcast on the `lotto-spacehall` channel) — no dedicated game server, works on Vercel as-is. Round/board state streams through `postgres_changes` on the `rounds` and `numbers` tables.

## Game assets

- `public/game/space-hall.png` — the room background (pixel-art space hall with the big screen and betting kiosk).
- `public/game/trader-*.png` — the three playable Trader skins (transparent cutouts).
- `scripts/process-sprites.js` — regenerates the transparent sprites from `public/game/raw-trader-*.png` (chroma-key flood fill via `sharp`).

## Setup

### 1. Supabase

Create a project, then paste and run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in the SQL editor (one file, fresh database).

Confirm Realtime is enabled on the `numbers` and `rounds` tables (the migration does this via `alter publication`).

### 2. Project token

- Deploy/identify your SPL token mint on Solana (e.g. via pump.fun).
- Put the mint address in `LOTTO_TOKEN_MINT` (and `NEXT_PUBLIC_LOTTO_TOKEN_MINT` for the CA button).
- Set `LOTTO_MIN_TOKEN_AMOUNT_UI` to the human-readable minimum holding (default `100000`).

### 3. Treasury

- Generate (or use an existing) Solana keypair as your treasury. Export the secret key and put it in `TREASURY_PRIVATE_KEY` (base58 string or JSON byte array).
- Fund it with enough SOL for the expected payouts (worst case 0.5 SOL per round).

### 4. Optional: Helius RPC / Turnstile

- `HELIUS_API_KEY` for a faster RPC endpoint (falls back to public RPC).
- `TURNSTILE_SECRET_KEY` to enforce Cloudflare Turnstile bot checks on bets.

### 5. Env vars

Copy `.env.example` to `.env.local` and fill in every value.

### 6. Run

```bash
npm install
npm run dev
```

Then in a second terminal, trigger the state machine once to bootstrap the first round:

```bash
curl -H "Authorization: Bearer $(grep CRON_SECRET .env.local | cut -d= -f2)" http://localhost:3000/api/cron/tick
```

In production, Vercel Cron runs `/api/cron/tick` every minute automatically (configured in [`vercel.json`](vercel.json)).

## Test plan (devnet first)

1. Set `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`.
2. Airdrop SOL to the treasury (`solana airdrop 5 <treasury_address> --url devnet`).
3. Create a devnet SPL token and mint at least 100,000 of it to a test wallet. Set `LOTTO_TOKEN_MINT` to the new mint.
4. Run `npm run dev`, hit `/api/cron/tick` once to start a round.
5. Open two browsers, pick different skins — both avatars should see each other move and chat.
6. Walk to the terminal, bet on a specific number with the token-holding wallet. Confirm that exact number flips to `reserved` on the board in both browsers.
7. Wait 5 minutes. Watch the big screen stream the 5 drawn numbers. If one matches your pick, verify the payout tx on the devnet explorer.
8. Flip `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet` and use your real pump.fun mint for production.

## Files

| Path | Purpose |
|---|---|
| `supabase/migrations/*.sql` | Schema (run them in order) |
| `lib/solana/token-holding.ts` | RPC check that a wallet holds ≥ N of the project token |
| `lib/solana/treasury.ts` | Treasury signer loader |
| `lib/solana/transfer.ts` | `sendSol` helper |
| `lib/rounds/state-machine.ts` | `tick()`: drives upcoming → active → completed; fair CSPRNG draw |
| `lib/rounds/bootstrap.ts` | `createRound`, `activateRound` |
| `lib/payouts/process.ts` | Pays winners from treasury |
| `lib/game/skins.ts` | The three playable Trader skins |
| `lib/game/sfx.ts` | WebAudio sound effects (no assets) |
| `app/api/cron/tick/route.ts` | Vercel Cron entrypoint |
| `app/api/reserve/route.ts` | Token-gated pick-your-number endpoint |
| `app/api/round/current/route.ts` | Current-round summary for the browser |
| `app/api/feed/route.ts` | Public activity feed |
| `components/game/*` | Game, SkinSelect, GameRoom, BigScreen, ChatBox, PickNumberModal, useMultiplayer |
| `components/providers/RealtimeProvider.tsx` | Supabase Realtime round/board subscriptions |

## Operational notes

- **Treasury balance**: worst case is 5 winners × 0.3 SOL per round. Keep enough SOL for the rounds you want to cover.
- **Token-gate bypass**: the check happens server-side via Solana RPC. A wallet that proves the holding once can still transfer the tokens out afterwards and remain reserved — by design, per the simplest UX.
- **Cron failures**: the state machine is idempotent. If a tick fails, the next one resumes. Look for stuck rounds via `select * from rounds where status != 'completed'`.
- **Manual reconciliation**: failed payouts land in `payouts.status='failed'` after 3 attempts. Investigate `last_error`.
