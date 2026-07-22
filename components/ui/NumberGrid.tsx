"use client";
import { useRealtime, type PublicNumber } from "../providers/RealtimeProvider";
import { cn } from "../../lib/utils";

function classFor(num: PublicNumber, mine: boolean, isWinner: boolean): string {
  if (isWinner) return "bg-green-600 text-white border-green-600";
  if (mine && num.status === "reserved") return "bg-black text-white border-black";
  if (num.status === "reserved") return "bg-neutral-200 text-neutral-400 border-neutral-200";
  return "bg-white text-neutral-800 border-neutral-300";
}

// Display-only board. Numbers are assigned by the system (blind pick), so the
// grid is a live status view, not a picker.
export function NumberGrid() {
  const { numbers, myNumbers, round } = useRealtime();
  const winners = new Set(round?.winning_numbers ?? []);

  // Always render 100 slots so the grid layout is visible. If the DB hasn't
  // returned rows yet (no round, or fetch in flight) fall back to a placeholder
  // for that slot — preserves the visual without faking state.
  const byN = new Map(numbers.map((num) => [num.n, num]));
  const slots = Array.from({ length: 100 }, (_, i) => byN.get(i + 1) ?? null);

  return (
    <div className="grid grid-cols-10 gap-1.5">
      {slots.map((num, i) => {
        const n = i + 1;
        if (!num) {
          return (
            <div
              key={n}
              className="flex aspect-square items-center justify-center rounded border border-neutral-200 bg-neutral-100 text-sm text-neutral-300"
              title="Waiting for the next round to start…"
            >
              {n}
            </div>
          );
        }
        const mine = myNumbers.has(num.n);
        const isWinner = winners.has(num.n);
        return (
          <div
            key={num.n}
            className={cn(
              "flex aspect-square items-center justify-center rounded border text-sm font-medium",
              classFor(num, mine, isWinner)
            )}
          >
            {num.n}
          </div>
        );
      })}
    </div>
  );
}
