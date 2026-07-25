"use client";
// Pre-join screen: choose one of the three Trader skins and a display name.
import { useState } from "react";
import { SKINS, type SkinId } from "../../lib/game/skins";
import { MIN_TOKEN_HOLDING_UI, PAYOUT_SOL, TOKEN_TICKER } from "../../lib/lotto/constants";
import { sfx } from "../../lib/game/sfx";

interface Props {
  initialName: string;
  initialSkin: SkinId;
  onJoin: (name: string, skin: SkinId) => void;
}

export function SkinSelect({ initialName, initialSkin, onJoin }: Props) {
  const [name, setName] = useState(initialName);
  const [skin, setSkin] = useState<SkinId>(initialSkin);

  function join() {
    sfx.join();
    onJoin(name.trim() || "TRADER", skin);
  }

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-4 py-10"
      style={{
        background:
          "radial-gradient(ellipse at 50% -20%, rgba(153,69,255,0.25), transparent 55%), radial-gradient(ellipse at 50% 120%, rgba(20,241,149,0.18), transparent 55%), #04060a",
      }}
    >
      <h1 className="font-pixel neon-text text-center text-2xl sm:text-3xl">${TOKEN_TICKER}</h1>
      <p className="font-pixel purple-text mt-3 text-center text-[11px] sm:text-xs">
        THE SPACE HALL — LIVE SOLANA LOTTO
      </p>
      <p className="mt-4 max-w-md text-center text-xs leading-relaxed text-emerald-200/60">
        Pick your Trader, walk into the hall, bet on the number YOU want at the terminal. Every 5
        minutes the big screen draws 5 numbers — each winning pick pays {PAYOUT_SOL} SOL. Free to
        play, just hold {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER}.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {SKINS.map((s) => {
          const active = s.id === skin;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                sfx.click();
                setSkin(s.id);
              }}
              className={
                "pixel-panel flex w-40 flex-col items-center px-4 pb-4 pt-5 transition-transform hover:-translate-y-1 " +
                (active ? "!border-emerald-400" : "opacity-70 hover:opacity-100")
              }
              style={active ? { boxShadow: `0 0 18px ${s.accent}55` } : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                alt={s.name}
                className="pixelated h-36 w-auto"
                draggable={false}
              />
              <span
                className="font-pixel mt-3 text-[11px]"
                style={{ color: active ? s.accent : undefined }}
              >
                {s.name}
              </span>
              <span className="mt-1.5 text-center text-[10px] leading-snug text-emerald-200/50">
                {s.tagline}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex w-full max-w-xs flex-col items-stretch gap-3">
        <input
          value={name}
          maxLength={16}
          onChange={(e) => setName(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") join();
          }}
          placeholder="YOUR TAG…"
          className="font-pixel w-full border-2 border-emerald-900/70 bg-black/60 px-3 py-3 text-center text-[11px] text-emerald-100 outline-none placeholder:text-emerald-800 focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={join}
          className="font-pixel border-2 border-emerald-400 bg-emerald-500/20 py-3.5 text-xs text-emerald-100 hover:bg-emerald-500/40"
        >
          ▶ ENTER THE HALL
        </button>
      </div>
    </div>
  );
}
