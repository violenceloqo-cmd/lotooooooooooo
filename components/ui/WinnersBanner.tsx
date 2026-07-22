"use client";
import { useRealtime } from "../providers/RealtimeProvider";

export function WinnersBanner() {
  const { round } = useRealtime();
  if (!round?.winning_numbers || round.winning_numbers.length === 0) return null;
  return (
    <div className="mt-6 rounded-lg border border-green-600 p-4">
      <div className="text-xs font-medium text-green-700">Round #{round.id} winners</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {round.winning_numbers.map((n) => (
          <span
            key={n}
            className="flex h-10 w-10 items-center justify-center rounded bg-green-600 text-base font-semibold text-white"
          >
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}
