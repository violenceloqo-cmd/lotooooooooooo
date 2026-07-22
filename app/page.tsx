"use client";
import { useState } from "react";
import { RealtimeProvider, useRealtime } from "../components/providers/RealtimeProvider";
import { NumberGrid } from "../components/ui/NumberGrid";
import { ReservationModal } from "../components/ui/ReservationModal";
import { RoundTimer } from "../components/ui/RoundTimer";
import { WinnersBanner } from "../components/ui/WinnersBanner";
import { ActivityFeed } from "../components/ui/ActivityFeed";
import { RulesInfoModal } from "../components/ui/RulesInfoModal";
import { ContractAddress } from "../components/ui/ContractAddress";
import { MIN_TOKEN_HOLDING_UI, PAYOUT_SOL, TOKEN_TICKER } from "../lib/lotto/constants";

function PageInner() {
  const { round, myNumbers, numbers } = useRealtime();
  const [showPick, setShowPick] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const reservedCount = numbers.filter((x) => x.status === "reserved").length;
  const hasPicked = myNumbers.size > 0;
  const canPick =
    !!round && (round.status === "upcoming" || round.status === "active") && reservedCount < 100;

  return (
    <>
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="BLIND" width={22} height={22} className="h-[22px] w-[22px]" />
            BLIND
          </span>
          <div className="flex items-center gap-2">
            <ContractAddress />
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100"
            >
              How it works
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16">
        <section className="py-8">
          <p className="text-sm text-neutral-500">Round #{round?.id ?? "—"} · live</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Pick blind. Win SOL.</h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-neutral-600">
            Hold {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER} and the system reserves a
            random number for you — you never choose it. A new round runs every 5 minutes.
          </p>

          <DisclosureBanner />

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Stat label="Prize / number" value={`${PAYOUT_SOL} SOL`} />
            <Stat label="Numbers taken" value={`${reservedCount}/100`} />
            <Stat label="Your status" value={hasPicked ? "In play" : "Not in"} />
          </div>

          <button
            type="button"
            onClick={() => setShowPick(true)}
            disabled={!canPick}
            className="mt-6 w-full rounded-md bg-black py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-30 sm:w-auto sm:px-8"
          >
            Pick a number blindly
          </button>
        </section>

        <RoundTimer />

        <WinnersBanner />

        <section className="mt-6 rounded-lg border border-neutral-200 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">The board</h2>
            <span className="text-xs text-neutral-500">Live status</span>
          </div>
          <NumberGrid />
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-neutral-500">
            <Legend dot="border border-neutral-300 bg-white" label="Open" />
            <Legend dot="bg-neutral-200" label="Taken" />
            <Legend dot="bg-black" label="Yours" />
            <Legend dot="bg-green-600" label="Winner" />
          </div>
        </section>

        <div className="mt-6">
          <ActivityFeed />
        </div>

        <div className="mt-8 flex flex-wrap gap-4 text-xs text-neutral-500">
          <a
            href="https://solana.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-neutral-900"
          >
            Powered by Solana
          </a>
          <a
            href="https://pump.fun"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-neutral-900"
          >
            Powered by pump.fun
          </a>
        </div>
      </main>

      {showPick && <ReservationModal onClose={() => setShowPick(false)} />}
      {showRules && <RulesInfoModal onClose={() => setShowRules(false)} />}
    </>
  );
}

function DisclosureBanner() {
  return (
    <div className="mt-4 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs leading-relaxed text-neutral-600">
      <b className="text-neutral-900">Only designated wallets can win.</b> Holding ${TOKEN_TICKER}{" "}
      lets you reserve a number, but payouts go only to a fixed set of designated wallets. This is
      not a fair lottery and reserving a number does not make you eligible to win.
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 px-3 py-2.5">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="mt-0.5 text-lg font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded ${dot}`} />
      <span>{label}</span>
    </div>
  );
}

export default function Page() {
  return (
    <RealtimeProvider>
      <PageInner />
    </RealtimeProvider>
  );
}
