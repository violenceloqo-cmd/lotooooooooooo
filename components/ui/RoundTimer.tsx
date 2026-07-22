"use client";
import { useEffect, useState } from "react";
import { useRealtime } from "../providers/RealtimeProvider";

function fmt(ms: number) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function RoundTimer() {
  const { round } = useRealtime();
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 500);
    return () => clearInterval(id);
  }, []);

  const remaining = round ? new Date(round.ends_at).getTime() - Date.now() : 0;
  const timeUp = !!round && round.status === "active" && remaining <= 0;

  const label = !round
    ? "Waiting…"
    : round.status === "active"
    ? remaining > 0
      ? fmt(remaining)
      : "Time's up"
    : round.status === "completed"
    ? "Round over"
    : "Get ready…";

  const sublabel = !round
    ? "Next round"
    : round.status === "completed"
    ? "Winners below"
    : timeUp
    ? "Drawing winners"
    : "Time left";

  return (
    <div className="flex items-center justify-between rounded-lg border border-neutral-200 px-4 py-4">
      <span className="text-xs text-neutral-500">{sublabel}</span>
      <span className="text-3xl font-semibold tabular-nums tracking-tight">{label}</span>
    </div>
  );
}
