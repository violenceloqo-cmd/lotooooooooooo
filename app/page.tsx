"use client";
import { RealtimeProvider } from "../components/providers/RealtimeProvider";
import { Game } from "../components/game/Game";

export default function Page() {
  return (
    <RealtimeProvider>
      <Game />
    </RealtimeProvider>
  );
}
