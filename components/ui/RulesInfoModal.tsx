"use client";
import { useEffect } from "react";
import { MIN_TOKEN_HOLDING_UI, PAYOUT_SOL, TOKEN_TICKER } from "../../lib/lotto/constants";

type Tier = {
  mc: string;
  payout: string;
};

const TIERS: Tier[] = [
  { mc: "Launch → 50K", payout: "0.5 SOL" },
  { mc: "50K+", payout: "7 SOL" },
  { mc: "80K+", payout: "10 SOL" },
  { mc: "120K+", payout: "15 SOL" },
  { mc: "200K+", payout: "25 SOL" },
];

export function RulesInfoModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-8"
      onClick={onClose}
    >
      <div
        className="pixel-panel pixel-scroll relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 text-emerald-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="font-pixel absolute right-4 top-4 text-xs text-emerald-500/70 hover:text-emerald-200"
        >
          [X]
        </button>

        <h2 className="font-pixel neon-text text-sm">HOW ${TOKEN_TICKER} WORKS</h2>

        <div className="mt-5 space-y-6 text-xs leading-relaxed text-emerald-200/70">
          <section>
            <h3 className="font-pixel mb-2 text-[10px] text-white">THE BASICS</h3>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>
                Hold at least{" "}
                <b className="text-emerald-100">
                  {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER}
                </b>{" "}
                in a Solana wallet.
              </li>
              <li>
                Walk up to the <b className="text-emerald-100">betting terminal</b> in the hall and
                pick the exact number you want (1–100).
              </li>
              <li>Paste the holding wallet to confirm — no fee, no deposit, no signature.</li>
              <li>
                Every <b className="text-emerald-100">5 minutes</b> the round ends and{" "}
                <b className="text-emerald-100">5 winning numbers</b> are drawn at random, streamed
                live on the big screen for everyone in the room.
              </li>
              <li>
                If a drawn number is yours, <b className="text-emerald-100">{PAYOUT_SOL} SOL</b> is
                paid to your wallet instantly — automatically.
              </li>
            </ol>
          </section>

          <section>
            <h3 className="font-pixel mb-2 text-[10px] text-white">FAIR DRAW</h3>
            <p>
              The 5 winning numbers are drawn server-side with a cryptographically secure RNG from
              all 100 numbers — nobody (including the house) knows them before the big screen
              does. One bet per wallet per round.
            </p>
          </section>

          <section>
            <h3 className="font-pixel mb-2 text-[10px] text-white">WHERE PAYOUTS COME FROM</h3>
            <p>
              Payouts are funded <b className="text-emerald-100">100% from creator rewards</b>.
              There is no entry fee, no deposit, and no rake — every SOL paid out comes directly
              from the token&apos;s creator-reward stream. As the token grows, the payout pool
              scales up at fixed market-cap milestones:
            </p>
          </section>

          <section>
            <h3 className="font-pixel mb-2 text-[10px] text-white">
              PAYOUT TIERS (PER 5-MIN ROUND)
            </h3>
            <div className="overflow-hidden border-2 border-emerald-900/70">
              <div className="grid grid-cols-2 border-b-2 border-emerald-900/70 bg-emerald-950/40 px-4 py-2 text-[10px] text-emerald-200/60">
                <span>Market cap</span>
                <span className="text-right">Payout / round</span>
              </div>
              {TIERS.map((t, i) => (
                <div
                  key={t.mc}
                  className={`grid grid-cols-2 items-center px-4 py-2.5 ${
                    i !== TIERS.length - 1 ? "border-b border-emerald-900/40" : ""
                  }`}
                >
                  <span className="font-medium text-emerald-100">{t.mc}</span>
                  <span className="neon-text text-right font-medium">{t.payout}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-emerald-200/40">
              Tiers unlock automatically once the token&apos;s market cap crosses the threshold.
              The higher the MC, the bigger the prize pool — every single round, forever.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
