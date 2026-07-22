"use client";
import { useEffect, useState } from "react";
import { useRealtime, type FeedEntry } from "../providers/RealtimeProvider";
import { solscanAddr, solscanTx, shortAddr } from "../../lib/solscan";
import { cn } from "../../lib/utils";
import { PAYOUT_SOL } from "../../lib/lotto/constants";
import { parseSolanaCluster } from "../../lib/solana/cluster";

const CLUSTER = parseSolanaCluster(process.env.NEXT_PUBLIC_SOLANA_CLUSTER);

interface PastRound {
  id: number;
  status: string;
  ends_at: string;
  winning_numbers: number[] | null;
  draw_blockhash: string | null;
  picks: FeedEntry[];
}

type Tab = "current" | "past";

export function ActivityFeed() {
  const { feed, round } = useRealtime();
  const [tab, setTab] = useState<Tab>("current");
  const [past, setPast] = useState<PastRound[]>([]);
  const [pastLoading, setPastLoading] = useState(false);

  useEffect(() => {
    if (tab !== "past") return;
    let cancelled = false;
    setPastLoading(true);
    (async () => {
      try {
        const r = await fetch("/api/feed", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { past: PastRound[] };
        if (!cancelled) setPast(j.past ?? []);
      } catch {
        // ignore
      } finally {
        if (!cancelled) setPastLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, round?.id]);

  return (
    <div className="rounded-lg border border-neutral-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">Activity</h2>
        <div className="flex gap-4 text-sm">
          <TabButton active={tab === "current"} onClick={() => setTab("current")}>
            Current
          </TabButton>
          <TabButton active={tab === "past"} onClick={() => setTab("past")}>
            Past rounds
          </TabButton>
        </div>
      </div>

      {tab === "current" ? (
        <CurrentTab feed={feed} />
      ) : (
        <PastTab past={past} loading={pastLoading} />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "pb-0.5",
        active
          ? "border-b-2 border-black font-medium text-neutral-900"
          : "text-neutral-500 hover:text-neutral-900"
      )}
    >
      {children}
    </button>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-neutral-200 px-4 py-8 text-center text-xs text-neutral-500">
      {children}
    </div>
  );
}

function CurrentTab({ feed }: { feed: FeedEntry[] }) {
  if (feed.length === 0) {
    return <EmptyState>No picks yet — be the first</EmptyState>;
  }
  // Winners first, then newest reservations.
  const sorted = feed.slice().sort((a, b) => {
    if (a.is_winner !== b.is_winner) return a.is_winner ? -1 : 1;
    const ta = a.reserved_at ? Date.parse(a.reserved_at) : 0;
    const tb = b.reserved_at ? Date.parse(b.reserved_at) : 0;
    return tb - ta;
  });
  return (
    <ul className="max-h-80 space-y-1 overflow-y-auto">
      {sorted.map((e) => (
        <FeedRow key={e.number_id} entry={e} />
      ))}
    </ul>
  );
}

function PastTab({ past, loading }: { past: PastRound[]; loading: boolean }) {
  if (loading && past.length === 0) {
    return <EmptyState>Loading…</EmptyState>;
  }
  if (past.length === 0) {
    return <EmptyState>No completed rounds yet</EmptyState>;
  }
  return (
    <div className="max-h-96 space-y-4 overflow-y-auto">
      {past.map((r) => (
        <PastRoundGroup key={r.id} round={r} />
      ))}
    </div>
  );
}

function PastRoundGroup({ round }: { round: PastRound }) {
  const winnersSet = new Set(round.winning_numbers ?? []);
  const sorted = round.picks.slice().sort((a, b) => {
    const aw = winnersSet.has(a.n) || a.is_winner;
    const bw = winnersSet.has(b.n) || b.is_winner;
    if (aw !== bw) return aw ? -1 : 1;
    return a.n - b.n;
  });
  const winnerCount = sorted.filter((p) => winnersSet.has(p.n) || p.is_winner).length;
  return (
    <div className="rounded-md border border-neutral-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2">
        <div className="text-sm font-semibold">Round #{round.id}</div>
        <div className="flex items-center gap-3 text-xs text-neutral-500">
          <span>{winnerCount} winners</span>
        </div>
      </div>
      {round.winning_numbers && round.winning_numbers.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-100 px-3 py-2">
          <span className="mr-1 text-xs text-neutral-500">Winning numbers</span>
          {round.winning_numbers.map((n) => (
            <span
              key={n}
              className="flex h-6 w-6 items-center justify-center rounded bg-green-600 text-xs font-semibold text-white"
            >
              {n}
            </span>
          ))}
        </div>
      )}
      {sorted.length > 0 ? (
        <ul className="space-y-1 p-2">
          {sorted.map((e) => {
            const isWinner = winnersSet.has(e.n) || e.is_winner;
            return <FeedRow key={e.number_id} entry={{ ...e, is_winner: isWinner }} />;
          })}
        </ul>
      ) : (
        <div className="px-3 py-3 text-center text-xs text-neutral-400">No picks this round</div>
      )}
    </div>
  );
}

function FeedRow({ entry }: { entry: FeedEntry }) {
  const winner = entry.is_winner;
  return (
    <li className="flex flex-wrap items-center gap-2.5 rounded-md border border-neutral-100 px-2.5 py-2 text-sm">
      <span
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-semibold",
          winner ? "bg-green-600 text-white" : "border border-neutral-200 text-neutral-700"
        )}
      >
        {entry.n}
      </span>

      {entry.sender_wallet ? (
        <a
          href={solscanAddr(entry.sender_wallet, CLUSTER)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-xs text-neutral-500 underline underline-offset-2 hover:text-neutral-900"
          title={entry.sender_wallet}
        >
          {shortAddr(entry.sender_wallet)}
        </a>
      ) : (
        <span className="font-mono text-xs text-neutral-400">unknown</span>
      )}

      <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
        {!winner && <span className="text-neutral-400">Holder</span>}
        {winner && entry.payout_signature && (
          <a
            href={solscanTx(entry.payout_signature, CLUSTER)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-green-700 underline underline-offset-2 hover:text-green-800"
            title="Payout tx on Solscan"
          >
            Won +{PAYOUT_SOL} SOL ↗
          </a>
        )}
        {winner && !entry.payout_signature && (
          <span className="font-medium text-green-700">Winner</span>
        )}
      </div>
    </li>
  );
}
