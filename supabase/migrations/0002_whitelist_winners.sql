-- Migration 0002 — blind pick + whitelist-only winners.
--
-- Changes the game from "player picks a specific number, winners drawn from a
-- blockhash" to:
--   * Blind pick — the server atomically assigns a random available number to
--     the reserving wallet (see reserve_random_number below).
--   * Whitelist-only winners — each round the state machine auto-reserves 1-2
--     "house" numbers (is_house = true) for designated wallets, and only those
--     numbers are ever marked winners / paid. No blockhash draw.
--
-- Apply after 0001_init.sql on the same database.

----------------------------------------------------------------
-- 1. House-entry flag on numbers.
--    A reserved number with is_house = true is a designated-wallet entry and
--    is the only kind of number that can win a payout.
----------------------------------------------------------------
alter table numbers
  add column if not exists is_house boolean not null default false;

create index if not exists numbers_house_idx
  on numbers (round_id, is_house) where is_house = true;

----------------------------------------------------------------
-- 2. Relax the winner-count constraint.
--    Winners are now 1-2 per round (the auto-reserved house numbers), not a
--    fixed 5. Allow any length 1..5.
----------------------------------------------------------------
alter table rounds drop constraint if exists rounds_winning_numbers_count;
alter table rounds
  add constraint rounds_winning_numbers_count
  check (winning_numbers is null or array_length(winning_numbers, 1) between 1 and 5);

----------------------------------------------------------------
-- 3. Atomic random reservation.
--    Picks one still-available number in the round and flips it to reserved in
--    a single statement. FOR UPDATE SKIP LOCKED makes concurrent callers grab
--    different rows instead of colliding. Returns the chosen n, or NULL when
--    the board is full. Used by /api/reserve (blind pick) and by the state
--    machine's house auto-reserve (p_house = true).
--
--    The numbers_one_per_wallet_per_round unique index still raises 23505 if
--    p_wallet already reserved a number this round; callers surface that as
--    wallet_already_picked.
----------------------------------------------------------------
create or replace function reserve_random_number(
  p_round_id bigint,
  p_wallet   text,
  p_house    boolean default false
)
returns smallint
language plpgsql
as $$
declare
  chosen_id bigint;
  chosen_n  smallint;
begin
  select id, n into chosen_id, chosen_n
  from numbers
  where round_id = p_round_id and status = 'available'
  order by random()
  limit 1
  for update skip locked;

  if chosen_id is null then
    return null;  -- board full
  end if;

  update numbers
  set status       = 'reserved',
      payout_wallet = p_wallet,
      holding_wallet = p_wallet,
      reserved_at   = now(),
      is_house      = p_house
  where id = chosen_id;

  return chosen_n;
end;
$$;

-- Only the server (service role) may call this; never exposed to anon.
revoke all on function reserve_random_number(bigint, text, boolean) from public, anon, authenticated;
