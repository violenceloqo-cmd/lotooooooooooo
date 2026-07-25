"use client";
// The space hall. A fixed 1536x1024 "stage" (matching the background art) is
// scaled to fit the viewport; everything inside is positioned in stage
// coordinates. Players walk the floor with WASD/arrows, remote players are
// interpolated at 60fps straight into the DOM (no React re-render per frame).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRealtime } from "../providers/RealtimeProvider";
import { skinById, type SkinId } from "../../lib/game/skins";
import { isMuted, setMuted, sfx } from "../../lib/game/sfx";
import { useMultiplayer, type SelfState } from "./useMultiplayer";
import { BigScreen } from "./BigScreen";
import { ChatBox } from "./ChatBox";
import { PickNumberModal } from "./PickNumberModal";
import { RulesInfoModal } from "../ui/RulesInfoModal";
import { ContractAddress } from "../ui/ContractAddress";
import { PAYOUT_SOL } from "../../lib/lotto/constants";
import { shortAddr, solscanAddr, solscanTx } from "../../lib/solscan";
import { parseSolanaCluster } from "../../lib/solana/cluster";

const CLUSTER = parseSolanaCluster(process.env.NEXT_PUBLIC_SOLANA_CLUSTER);

// Stage = background art pixel grid.
const STAGE_W = 1536;
const STAGE_H = 1024;

// Walkable floor: the isometric hall floor is an octagon (back wall base,
// angled side walls, beveled bottom corners). Stage-pixel coordinates,
// clockwise from the back-left corner.
const FLOOR_POLY: Array<[number, number]> = [
  [469, 372],
  [1068, 372],
  [1513, 568],
  [1513, 795],
  [1128, 968],
  [408, 968],
  [22, 795],
  [22, 568],
];
// The entrance door plinth at the bottom center juts into the floor.
const DOOR_BLOCK = { x1: 655, x2: 880, y1: 815, y2: 1024 };

function isWalkable(x: number, y: number): boolean {
  if (x >= DOOR_BLOCK.x1 && x <= DOOR_BLOCK.x2 && y >= DOOR_BLOCK.y1 && y <= DOOR_BLOCK.y2) {
    return false;
  }
  // Ray-casting point-in-polygon.
  let inside = false;
  for (let i = 0, j = FLOOR_POLY.length - 1; i < FLOOR_POLY.length; j = i++) {
    const [xi, yi] = FLOOR_POLY[i];
    const [xj, yj] = FLOOR_POLY[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Isometric view: sprites keep a near-constant size, with a whisper of depth.
const FLOOR_TOP = 372;
const FLOOR_BOTTOM = 968;
function spriteHeight(y: number): number {
  const t = (y - FLOOR_TOP) / (FLOOR_BOTTOM - FLOOR_TOP);
  return 104 + 18 * t;
}

// The betting kiosk in the background art (right side of the floor).
const TERMINAL = { x: 1253, y: 680, radius: 160 };
const SPAWN = { x: 768, y: 780 };
const SPEED = 300; // px/s
// Classic isometric feel: vertical screen movement is slower than horizontal.
const ISO_Y_FACTOR = 0.62;

interface Props {
  playerId: string;
  name: string;
  skin: SkinId;
}

export function GameRoom({ playerId, name, skin }: Props) {
  const { feed, round } = useRealtime();

  // Spawn in front of the entrance door with a random spread so a crowd of
  // joining players doesn't stack on one tile.
  const selfRef = useRef<SelfState>({
    x: SPAWN.x + (Math.random() - 0.5) * 220,
    y: SPAWN.y + (Math.random() - 0.5) * 80,
    moving: false,
    flip: false,
  });
  const { roster, positionsRef, chat, bubbles, online, sendChat } = useMultiplayer({
    playerId,
    name,
    skin,
    selfRef,
  });

  const [scale, setScale] = useState(1);
  const [nearTerminal, setNearTerminal] = useState(false);
  const [showBet, setShowBet] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showFeed, setShowFeed] = useState(false);
  const [muted, setMutedState] = useState(false);
  const chatFocusedRef = useRef(false);
  const showBetRef = useRef(false);
  showBetRef.current = showBet;

  const keysRef = useRef<Set<string>>(new Set());
  const playerEls = useRef<Map<string, HTMLDivElement>>(new Map());
  const selfEl = useRef<HTMLDivElement | null>(null);

  useEffect(() => setMutedState(isMuted()), []);

  // Fit the stage to the viewport.
  useEffect(() => {
    const onResize = () =>
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Keyboard input.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
      if (k === "e" && !showBetRef.current) {
        // Interact with the terminal when close enough.
        const s = selfRef.current;
        const dx = s.x - TERMINAL.x;
        const dy = s.y - TERMINAL.y;
        if (dx * dx + dy * dy < TERMINAL.radius * TERMINAL.radius) {
          sfx.click();
          setShowBet(true);
        }
      }
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const onBlur = () => keysRef.current.clear();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const applyTransform = useCallback(
    (el: HTMLDivElement, x: number, y: number, moving: boolean, flip: boolean) => {
      const h = spriteHeight(y);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      el.style.zIndex = String(Math.round(y));
      el.classList.toggle("walking", moving);
      const inner = el.querySelector<HTMLElement>(".sprite-box");
      if (inner) inner.style.height = `${h}px`;
      const flipEl = el.querySelector<HTMLElement>(".sprite-flip");
      if (flipEl) flipEl.style.transform = flip ? "scaleX(-1)" : "scaleX(1)";
    },
    []
  );

  // Main loop: move self, interpolate remotes, write transforms to the DOM.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let wasNear = false;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const s = selfRef.current;
      let vx = 0;
      let vy = 0;
      if (!chatFocusedRef.current && !showBetRef.current) {
        const k = keysRef.current;
        if (k.has("a") || k.has("arrowleft")) vx -= 1;
        if (k.has("d") || k.has("arrowright")) vx += 1;
        if (k.has("w") || k.has("arrowup")) vy -= 1;
        if (k.has("s") || k.has("arrowdown")) vy += 1;
      }
      const moving = vx !== 0 || vy !== 0;
      if (moving) {
        const len = Math.hypot(vx, vy);
        const nx = s.x + (vx / len) * SPEED * dt;
        const ny = s.y + (vy / len) * SPEED * ISO_Y_FACTOR * dt;
        // Slide along walls: try the full move, then each axis alone.
        if (isWalkable(nx, ny)) {
          s.x = nx;
          s.y = ny;
        } else if (isWalkable(nx, s.y)) {
          s.x = nx;
        } else if (isWalkable(s.x, ny)) {
          s.y = ny;
        }
        if (vx !== 0) s.flip = vx < 0;
      }
      s.moving = moving;

      if (selfEl.current) applyTransform(selfEl.current, s.x, s.y, s.moving, s.flip);

      for (const [id, p] of positionsRef.current) {
        const el = playerEls.current.get(id);
        if (!el) continue;
        const ease = Math.min(1, dt * 9);
        p.x += (p.tx - p.x) * ease;
        p.y += (p.ty - p.y) * ease;
        const stillMoving = p.moving && Math.hypot(p.tx - p.x, p.ty - p.y) > 1.5;
        applyTransform(el, p.x, p.y, stillMoving, p.flip);
      }

      const dx = s.x - TERMINAL.x;
      const dy = s.y - TERMINAL.y;
      const near = dx * dx + dy * dy < TERMINAL.radius * TERMINAL.radius;
      if (near !== wasNear) {
        wasNear = near;
        setNearTerminal(near);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [applyTransform, positionsRef]);

  const mySkin = skinById(skin);
  const remoteIds = useMemo(() => Object.keys(roster), [roster]);

  // Virtual d-pad (touch devices).
  const pressVirtual = (k: string, down: boolean) => {
    if (down) keysRef.current.add(k);
    else keysRef.current.delete(k);
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-black">
      {/* ---- scaled stage ---- */}
      <div
        className="relative shrink-0"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/game/space-hall.png"
          alt=""
          width={STAGE_W}
          height={STAGE_H}
          className="pixelated absolute inset-0 h-full w-full select-none"
          draggable={false}
        />

        <BigScreen />

        {/* Terminal marker */}
        <div
          className="pointer-events-none absolute text-center"
          style={{ left: TERMINAL.x, top: TERMINAL.y - 175, transform: "translateX(-50%)" }}
        >
          <div
            className={
              "font-pixel border-2 px-2.5 py-1.5 text-[11px] " +
              (nearTerminal
                ? "neon-text border-emerald-400 bg-black/80"
                : "soft-blink border-emerald-800/60 bg-black/60 text-emerald-200/60")
            }
          >
            BET HERE
          </div>
          <div className={nearTerminal ? "neon-text text-[14px]" : "text-[14px] text-emerald-500/60"}>
            ▼
          </div>
        </div>

        {/* Remote players */}
        {remoteIds.map((id) => {
          const entry = roster[id];
          const s = skinById(entry.skin);
          const bubble = bubbles[id];
          return (
            <div
              key={id}
              ref={(el) => {
                if (el) playerEls.current.set(id, el);
                else playerEls.current.delete(id);
              }}
              className="absolute left-0 top-0 will-change-transform"
            >
              <PlayerVisual name={entry.name} src={s.src} accent={s.accent} bubble={bubble?.msg} />
            </div>
          );
        })}

        {/* Self */}
        <div ref={selfEl} className="absolute left-0 top-0 will-change-transform">
          <PlayerVisual
            name={name}
            src={mySkin.src}
            accent={mySkin.accent}
            bubble={bubbles[playerId]?.msg}
            self
          />
        </div>
      </div>

      {/* ---- HUD (screen space) ---- */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
        {/* top row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-2">
            <div className="pixel-panel pointer-events-auto flex items-center gap-2.5 px-3 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mySkin.src} alt="" className="pixelated h-8 w-auto" draggable={false} />
              <div>
                <div className="font-pixel text-[10px] text-white">{name}</div>
                <div className="font-pixel mt-1 text-[8px]" style={{ color: mySkin.accent }}>
                  {mySkin.name}
                </div>
              </div>
            </div>
            <div className="pixel-panel pointer-events-auto px-3 py-1.5">
              <span className="font-pixel text-[9px] text-emerald-200/70">
                SPACE HALL · <span className="neon-text">ONLINE: {online}</span>
              </span>
            </div>
            <div className="hidden flex-col gap-2 md:flex">
              <PicksPanel />
              <WinnersPanel />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="pointer-events-auto">
              <ContractAddress />
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setShowRules(true);
              }}
              className="pixel-panel font-pixel pointer-events-auto px-3 py-2 text-[10px] text-emerald-200/80 hover:text-white"
            >
              i INFO
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setMutedState(next);
                if (!next) sfx.click();
              }}
              className="pixel-panel font-pixel pointer-events-auto px-3 py-2 text-[10px] text-emerald-200/80 hover:text-white"
              aria-label="Toggle sound"
            >
              {muted ? "SND OFF" : "SND ON"}
            </button>
          </div>
        </div>

        {/* center prompt */}
        <div className="flex justify-center">
          {nearTerminal && !showBet && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setShowBet(true);
              }}
              className="pixel-panel font-pixel pop-in pointer-events-auto mb-16 px-4 py-3 text-[11px] neon-text"
            >
              PRESS [E] TO BET
            </button>
          )}
        </div>

        {/* bottom row */}
        <div className="flex items-end justify-between gap-2">
          <ChatBox
            chat={chat}
            sendChat={sendChat}
            onFocusChange={(f) => {
              chatFocusedRef.current = f;
            }}
          />

          <div className="flex flex-col items-end gap-2">
            {/* touch d-pad */}
            <div className="touch-only pointer-events-auto grid-cols-3 gap-1">
              <span />
              <DPad k="w" label="▲" press={pressVirtual} />
              <span />
              <DPad k="a" label="◀" press={pressVirtual} />
              <DPad k="s" label="▼" press={pressVirtual} />
              <DPad k="d" label="▶" press={pressVirtual} />
            </div>

            {showFeed && <FeedPanel />}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setShowFeed((v) => !v);
                }}
                className="pixel-panel font-pixel pointer-events-auto px-3 py-2.5 text-[10px] text-emerald-200/80 hover:text-white"
              >
                {showFeed ? "▾ TABLE INFO" : "▸ TABLE INFO"}
              </button>
              <div className="pixel-panel font-pixel pointer-events-auto px-3 py-2.5 text-[10px] text-emerald-200/50">
                WASD / ARROWS TO MOVE
              </div>
            </div>
          </div>
        </div>
      </div>

      {showBet && <PickNumberModal onClose={() => setShowBet(false)} />}
      {showRules && <RulesInfoModal onClose={() => setShowRules(false)} />}

      {/* Round status strip (top center, screen space) */}
      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2">
        <div className="pixel-panel px-4 py-2 text-center">
          <span className="font-pixel text-[10px] text-emerald-200/80">
            {round
              ? round.status === "active"
                ? `ROUND #${round.id} LIVE · ${feed.length} PICKS · ${PAYOUT_SOL} SOL PER WIN`
                : round.status === "completed"
                ? `ROUND #${round.id} — DRAW ON THE BIG SCREEN`
                : `ROUND #${round.id} STARTING SOON`
              : "CONNECTING…"}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Static visual for one player; position/flip/walk are applied imperatively. */
function PlayerVisual({
  name,
  src,
  accent,
  bubble,
  self,
}: {
  name: string;
  src: string;
  accent: string;
  bubble?: string;
  self?: boolean;
}) {
  return (
    <div className="flex -translate-x-1/2 -translate-y-full flex-col items-center">
      {bubble && (
        <div className="pop-in mb-1 max-w-[190px] border-2 border-emerald-700/70 bg-black/85 px-2 py-1 text-center text-[11px] leading-snug text-emerald-100">
          {bubble}
        </div>
      )}
      <div
        className="font-pixel mb-1 px-1.5 py-0.5 text-[9px]"
        style={{
          color: self ? "#ffffff" : accent,
          background: "rgba(0,0,0,0.65)",
          textShadow: `0 0 6px ${accent}`,
        }}
      >
        {name}
      </div>
      <div className="sprite-box" style={{ height: 140 }}>
        <span className="sprite-flip block h-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            className="sprite-img pixelated h-full w-auto select-none"
            draggable={false}
          />
        </span>
      </div>
      <div
        className="h-[7px] w-12 rounded-[50%] opacity-40"
        style={{ background: "radial-gradient(ellipse, #000 0%, transparent 70%)" }}
      />
    </div>
  );
}

function DPad({
  k,
  label,
  press,
}: {
  k: string;
  label: string;
  press: (k: string, down: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="pixel-panel font-pixel h-11 w-11 text-[12px] text-emerald-200/80 active:bg-emerald-500/30"
      onPointerDown={(e) => {
        e.preventDefault();
        press(k, true);
      }}
      onPointerUp={() => press(k, false)}
      onPointerLeave={() => press(k, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

/** Left-side board: who reserved which number this round (sorted by number). */
function PicksPanel() {
  const { feed, round } = useRealtime();
  const winningSet = new Set(round?.winning_numbers ?? []);
  const sorted = feed.slice().sort((a, b) => a.n - b.n);

  return (
    <div className="pixel-panel pointer-events-auto w-60">
      <div className="font-pixel border-b-2 border-emerald-900/70 px-3 py-2 text-[9px] text-emerald-200/70">
        WHO PICKED WHAT{round ? ` · R#${round.id}` : ""}
      </div>
      <div className="pixel-scroll max-h-40 space-y-1 overflow-y-auto p-2">
        {sorted.length === 0 ? (
          <p className="px-1 py-1 text-[10px] text-emerald-200/40">No picks yet this round.</p>
        ) : (
          sorted.map((e) => {
            const won = winningSet.has(e.n) || e.is_winner;
            return (
              <div
                key={e.number_id}
                className={
                  "flex items-center gap-2 border px-2 py-1 " +
                  (won ? "border-emerald-500/70 bg-emerald-500/10" : "border-emerald-900/50")
                }
              >
                <span
                  className={
                    "font-pixel w-7 shrink-0 text-center text-[10px] " +
                    (won ? "neon-text" : "text-emerald-200/80")
                  }
                >
                  {e.n}
                </span>
                {e.sender_wallet ? (
                  <a
                    href={solscanAddr(e.sender_wallet, CLUSTER)}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate font-mono text-[10px] text-emerald-200/60 underline decoration-emerald-800/70 hover:text-emerald-100"
                    title={e.sender_wallet}
                  >
                    {shortAddr(e.sender_wallet)}
                  </a>
                ) : (
                  <span className="font-mono text-[10px] text-emerald-200/40">unknown</span>
                )}
                {won && <span className="font-pixel ml-auto shrink-0 text-[8px] neon-text">WIN</span>}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Left-side winner feed across recent rounds, with payout Solscan links. */
function WinnersPanel() {
  const { winners } = useRealtime();

  return (
    <div className="pixel-panel pointer-events-auto w-60">
      <div className="font-pixel border-b-2 border-emerald-900/70 px-3 py-2 text-[9px] text-emerald-200/70">
        WINNER FEED
      </div>
      <div className="pixel-scroll max-h-40 space-y-1 overflow-y-auto p-2">
        {winners.length === 0 ? (
          <p className="px-1 py-1 text-[10px] text-emerald-200/40">No winners yet — next draw soon.</p>
        ) : (
          winners.slice(0, 25).map((w) => (
            <div
              key={w.number_id}
              className="border border-emerald-500/40 bg-emerald-500/5 px-2 py-1"
            >
              <div className="flex items-center gap-2">
                <span className="font-pixel w-7 shrink-0 text-center text-[10px] neon-text">
                  {w.n}
                </span>
                <span
                  className="truncate font-mono text-[10px] text-emerald-100/80"
                  title={w.sender_wallet ?? undefined}
                >
                  {shortAddr(w.sender_wallet)}
                </span>
                <span className="font-pixel ml-auto shrink-0 text-[8px] neon-text">
                  +{PAYOUT_SOL} SOL
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 pl-9 text-[9px]">
                <span className="text-emerald-200/40">R#{w.round_id}</span>
                {w.payout_signature ? (
                  <a
                    href={solscanTx(w.payout_signature, CLUSTER)}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto text-emerald-300 underline decoration-emerald-700 hover:text-white"
                  >
                    payout ↗ solscan
                  </a>
                ) : (
                  <span className="ml-auto text-emerald-200/40">
                    {w.payout_status === "failed" ? "payout failed" : "payout pending…"}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** Compact live activity feed (current round picks + winners). */
function FeedPanel() {
  const { feed, round } = useRealtime();
  const winners = new Set(round?.winning_numbers ?? []);
  const sorted = feed
    .slice()
    .sort((a, b) => {
      const aw = winners.has(a.n) || a.is_winner;
      const bw = winners.has(b.n) || b.is_winner;
      if (aw !== bw) return aw ? -1 : 1;
      const ta = a.reserved_at ? Date.parse(a.reserved_at) : 0;
      const tb = b.reserved_at ? Date.parse(b.reserved_at) : 0;
      return tb - ta;
    })
    .slice(0, 30);

  return (
    <div className="pixel-panel pointer-events-auto w-64 sm:w-72">
      <div className="font-pixel border-b-2 border-emerald-900/70 px-3 py-2 text-[9px] text-emerald-200/70">
        ROUND #{round?.id ?? "—"} PICKS
      </div>
      <div className="pixel-scroll max-h-48 space-y-1 overflow-y-auto p-2 text-[11px]">
        {sorted.length === 0 ? (
          <p className="px-1 py-2 text-emerald-200/40">No bets yet — be the first.</p>
        ) : (
          sorted.map((e) => {
            const won = winners.has(e.n) || e.is_winner;
            return (
              <div
                key={e.number_id}
                className={
                  "flex items-center gap-2 border px-2 py-1 " +
                  (won ? "border-emerald-500/70 bg-emerald-500/10" : "border-emerald-900/50")
                }
              >
                <span
                  className={
                    "font-pixel w-8 shrink-0 text-center text-[10px] " +
                    (won ? "neon-text" : "text-emerald-200/80")
                  }
                >
                  {e.n}
                </span>
                <span className="truncate font-mono text-[10px] text-emerald-200/50">
                  {e.sender_wallet
                    ? `${e.sender_wallet.slice(0, 4)}…${e.sender_wallet.slice(-4)}`
                    : "unknown"}
                </span>
                <span className="ml-auto shrink-0 text-[9px]">
                  {won ? (
                    e.payout_signature ? (
                      <a
                        href={solscanTx(e.payout_signature, CLUSTER)}
                        target="_blank"
                        rel="noreferrer"
                        className="neon-text underline decoration-emerald-700 hover:text-white"
                      >
                        +{PAYOUT_SOL} SOL ↗
                      </a>
                    ) : (
                      <span className="neon-text">+{PAYOUT_SOL} SOL</span>
                    )
                  ) : (
                    <span className="text-emerald-200/40">in play</span>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
