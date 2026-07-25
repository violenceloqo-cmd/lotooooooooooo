"use client";
// The giant wall screen in the space hall. Rendered inside the scaled stage,
// positioned over the screen area of the background art. Everyone in the room
// sees the same content:
//   * upcoming  — countdown to round start
//   * active    — round timer, numbers taken, latest picks ticker
//   * completed — the draw: 5 winning numbers stream in one by one
import { useEffect, useRef, useState } from "react";
import { useRealtime } from "../providers/RealtimeProvider";
import { PAYOUT_SOL } from "../../lib/lotto/constants";
import { sfx } from "../../lib/game/sfx";

const REVEAL_FIRST_DELAY_MS = 1800;
const REVEAL_STEP_MS = 3200;

function fmt(ms: number) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function BigScreen() {
  const { round, numbers, feed, myNumbers } = useRealtime();
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);

  // Local anchor for the reveal animation: starts when this client first sees
  // the round's winning numbers. Realtime delivers them to everyone within
  // ~1s, so the stream is effectively synchronized across the room.
  const revealAnchor = useRef<{ roundId: number; at: number } | null>(null);
  const winners = round?.winning_numbers ?? null;
  if (round && winners && revealAnchor.current?.roundId !== round.id) {
    revealAnchor.current = { roundId: round.id, at: Date.now() };
  }

  const reservedCount = numbers.filter((x) => x.status === "reserved").length;

  let content: React.ReactNode;
  if (!round) {
    content = (
      <Centered>
        <div className="font-pixel neon-text soft-blink text-[26px]">BOOTING…</div>
        <div className="mt-4 text-[15px] text-emerald-200/60">connecting to the draw feed</div>
      </Centered>
    );
  } else if (round.status === "upcoming") {
    const toStart = new Date(round.starts_at).getTime() - Date.now();
    content = (
      <Centered>
        <div className="font-pixel text-[16px] text-emerald-200/70">ROUND #{round.id}</div>
        <div className="font-pixel neon-text mt-4 text-[42px] tabular-nums">{fmt(toStart)}</div>
        <div className="font-pixel purple-text soft-blink mt-4 text-[14px]">
          NEXT DRAW STARTING
        </div>
      </Centered>
    );
  } else if (round.status === "active") {
    const remaining = new Date(round.ends_at).getTime() - Date.now();
    if (remaining <= 0) {
      content = (
        <Centered>
          <div className="font-pixel neon-text soft-blink text-[30px]">DRAWING…</div>
          <div className="mt-4 text-[15px] text-emerald-200/60">locking the balls in</div>
        </Centered>
      );
    } else {
      const latest = feed.slice(0, 3);
      content = (
        <div className="flex h-full flex-col px-8 py-5">
          <div className="flex items-baseline justify-between">
            <span className="font-pixel text-[14px] text-emerald-200/70">
              ROUND #{round.id} · LIVE
            </span>
            <span className="font-pixel text-[13px] purple-text">
              {PAYOUT_SOL} SOL / WINNING NUMBER
            </span>
          </div>
          <div className="flex flex-1 items-center justify-center gap-12">
            <div className="text-center">
              <div className="text-[13px] text-emerald-200/60">TIME LEFT</div>
              <div className="font-pixel neon-text text-[40px] tabular-nums">{fmt(remaining)}</div>
            </div>
            <div className="text-center">
              <div className="text-[13px] text-emerald-200/60">NUMBERS TAKEN</div>
              <div className="font-pixel text-[40px] text-white tabular-nums">
                {reservedCount}
                <span className="text-[20px] text-emerald-200/50">/100</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap text-[14px] text-emerald-200/70">
            <span className="font-pixel text-[11px] neon-text shrink-0">PICKS ›</span>
            {latest.length === 0 ? (
              <span className="soft-blink">walk to the terminal and place the first bet</span>
            ) : (
              latest.map((e) => (
                <span key={e.number_id} className="shrink-0">
                  #{e.n}
                  <span className="text-emerald-200/40">
                    {" "}
                    {e.sender_wallet ? `${e.sender_wallet.slice(0, 4)}…` : ""}
                  </span>
                </span>
              ))
            )}
          </div>
        </div>
      );
    }
  } else {
    // completed
    content = (
      <DrawReveal
        winners={winners}
        anchorAt={revealAnchor.current?.at ?? Date.now()}
        myNumbers={myNumbers}
        roundId={round.id}
      />
    );
  }

  return (
    <div
      className="scanlines screen-glow absolute overflow-hidden"
      style={{ left: "34.4%", top: "7.6%", width: "31.2%", height: "19%" }}
    >
      {content}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">{children}</div>
  );
}

/** Streams the 5 winning numbers one at a time with a slot-roll effect. */
function DrawReveal({
  winners,
  anchorAt,
  myNumbers,
  roundId,
}: {
  winners: number[] | null;
  anchorAt: number;
  myNumbers: Set<number>;
  roundId: number;
}) {
  const [, force] = useState(0);
  const lastLocked = useRef(-1);
  const wonPlayed = useRef<number | null>(null);

  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 80);
    return () => clearInterval(id);
  }, []);

  // Sounds: tick while rolling, chord on each lock, fanfare if we won.
  useEffect(() => {
    if (!winners || winners.length === 0) return;
    const elapsed = Date.now() - anchorAt;
    const lockedCount = Math.max(
      0,
      Math.min(winners.length, Math.floor((elapsed - REVEAL_FIRST_DELAY_MS) / REVEAL_STEP_MS) + 1)
    );
    const rolling = lockedCount < winners.length && elapsed > REVEAL_FIRST_DELAY_MS - 900;
    if (lockedCount > lastLocked.current) {
      if (lastLocked.current >= 0) sfx.lock();
      lastLocked.current = lockedCount;
    } else if (rolling) {
      sfx.roll();
    }
    if (lockedCount >= winners.length && wonPlayed.current !== roundId) {
      const myWins = winners.filter((n) => myNumbers.has(n));
      if (myWins.length > 0) {
        wonPlayed.current = roundId;
        sfx.win();
      }
    }
  });

  if (!winners || winners.length === 0) {
    return (
      <Centered>
        <div className="font-pixel text-[22px] text-emerald-200/70">ROUND #{roundId} OVER</div>
        <div className="soft-blink mt-4 text-[15px] text-emerald-200/50">
          next round starting soon
        </div>
      </Centered>
    );
  }

  const elapsed = Date.now() - anchorAt;
  const lockedCount = Math.max(
    0,
    Math.min(winners.length, Math.floor((elapsed - REVEAL_FIRST_DELAY_MS) / REVEAL_STEP_MS) + 1)
  );
  const rolling = lockedCount < winners.length && elapsed > REVEAL_FIRST_DELAY_MS - 900;
  const done = lockedCount >= winners.length;
  const myWins = winners.filter((n) => myNumbers.has(n));

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div className="font-pixel text-[14px] text-emerald-200/70">
        ROUND #{roundId} — WINNING NUMBERS
      </div>
      <div className="flex gap-4">
        {winners.map((n, i) => {
          const locked = i < lockedCount;
          const isNext = i === lockedCount;
          return (
            <div
              key={i}
              className={
                "font-pixel flex h-[64px] w-[64px] items-center justify-center border-2 text-[22px] " +
                (locked
                  ? "pop-in border-emerald-400 bg-emerald-500/20 neon-text"
                  : "border-emerald-900/80 bg-black/40 text-emerald-200/40")
              }
            >
              {locked ? n : isNext && rolling ? 1 + Math.floor(Math.random() * 100) : "?"}
            </div>
          );
        })}
      </div>
      {done ? (
        myWins.length > 0 ? (
          <div className="font-pixel neon-text pop-in text-[16px]">
            YOU WON {myWins.length * PAYOUT_SOL} SOL! (#{myWins.join(", #")})
          </div>
        ) : (
          <div className="font-pixel purple-text text-[13px]">
            {PAYOUT_SOL} SOL PAID PER WINNING PICK — NEXT ROUND SOON
          </div>
        )
      ) : (
        <div className="soft-blink font-pixel text-[13px] text-emerald-200/60">DRAWING…</div>
      )}
    </div>
  );
}
