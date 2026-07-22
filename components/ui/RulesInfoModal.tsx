"use client";
import { useEffect } from "react";
import { MIN_TOKEN_HOLDING_UI, PAYOUT_SOL, TOKEN_TICKER } from "../../lib/lotto/constants";

type Tier = {
  mc: string;
  payout: string;
};

const TIERS: Tier[] = [
  { mc: "Launch → 50K", payout: "5 SOL" },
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-8"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 text-xl leading-none text-neutral-400 hover:text-neutral-900"
        >
          ×
        </button>

        <h2 className="text-xl font-semibold">How BLIND works</h2>

        <div className="mt-5 space-y-6 text-sm leading-relaxed text-neutral-600">
          <section>
            <h3 className="mb-2 font-semibold text-neutral-900">The basics</h3>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>
                Hold at least{" "}
                <b className="text-neutral-900">
                  {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER}
                </b>{" "}
                in a Solana wallet.
              </li>
              <li>
                Hit <b className="text-neutral-900">Pick a number blindly</b> — the system reserves a
                random number for you. You don&apos;t choose it.
              </li>
              <li>Paste the holding wallet to confirm — no fee, no deposit, no signature.</li>
              <li>
                Every <b className="text-neutral-900">5 minutes</b> a round ends and{" "}
                <b className="text-neutral-900">5 winning numbers</b> are chosen.
              </li>
              <li>
                Winners are paid <b className="text-neutral-900">instantly</b> — but only{" "}
                <b className="text-neutral-900">designated wallets</b> can win (see below).
              </li>
            </ol>
          </section>

          <section>
            <h3 className="mb-2 font-semibold text-neutral-900">
              Where do the payouts come from?
            </h3>
            <p>
              Payouts are funded <b className="text-neutral-900">100% from creator rewards</b>. There
              is no entry fee, no deposit, and no rake — every SOL paid out comes directly from the
              token&apos;s creator-reward stream.
            </p>
            <p className="mt-2">
              Each winning number is paid <b className="text-neutral-900">{PAYOUT_SOL} SOL</b>, with 5
              winners per round — <b className="text-neutral-900">5 SOL paid out every round</b>. As
              the token grows, the payout pool scales up at fixed market-cap milestones:
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-semibold text-neutral-900">Payout tiers (per 5-min round)</h3>
            <div className="overflow-hidden rounded-md border border-neutral-200">
              <div className="grid grid-cols-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-medium text-neutral-500">
                <span>Market cap</span>
                <span className="text-right">Payout / round</span>
              </div>
              {TIERS.map((t, i) => (
                <div
                  key={t.mc}
                  className={`grid grid-cols-2 items-center px-4 py-2.5 ${
                    i !== TIERS.length - 1 ? "border-b border-neutral-100" : ""
                  }`}
                >
                  <span className="font-medium text-neutral-900">{t.mc}</span>
                  <span className="text-right font-medium text-neutral-900">{t.payout}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              Tiers unlock automatically once the token&apos;s market cap crosses the threshold. The
              higher the MC, the bigger the prize pool — every single round, forever.
            </p>
          </section>

          <section className="rounded-md border border-neutral-300 bg-neutral-50 p-4">
            <h3 className="mb-2 font-semibold text-neutral-900">Who can win</h3>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <b className="text-neutral-900">
                  Payouts go only to a fixed set of designated wallets.
                </b>{" "}
                Holding ${TOKEN_TICKER} lets you reserve a number, but reserving a number does{" "}
                <b className="text-neutral-900">not</b> make you eligible to win.
              </li>
              <li>
                This is <b className="text-neutral-900">not a fair or random lottery</b> — winners
                are the designated wallets, chosen by the operator, not drawn from all players.
              </li>
              <li>One number per wallet per round; numbers are assigned at random by the system.</li>
              <li>
                Only take part if you&apos;re comfortable holding ${TOKEN_TICKER} for its own sake —
                do not expect to win a payout.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
