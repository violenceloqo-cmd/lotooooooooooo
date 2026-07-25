"use client";
// Top-level game flow: skin select → space hall. Profile (name + skin) is
// remembered in localStorage; the player id is fresh per tab session.
import { useEffect, useMemo, useState } from "react";
import type { SkinId } from "../../lib/game/skins";
import { SKINS } from "../../lib/game/skins";
import { SkinSelect } from "./SkinSelect";
import { GameRoom } from "./GameRoom";

const PROFILE_KEY = "lotto:profile";

interface Profile {
  name: string;
  skin: SkinId;
}

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Profile;
      if (p.name && SKINS.some((s) => s.id === p.skin)) return p;
    }
  } catch {
    // ignore
  }
  return { name: `TRADER${100 + Math.floor(Math.random() * 900)}`, skin: "punk" };
}

export function Game() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [joined, setJoined] = useState(false);
  const playerId = useMemo(() => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `p-${Math.random().toString(36).slice(2)}`;
  }, []);

  // localStorage is browser-only; hydrate after mount.
  useEffect(() => {
    setProfile(loadProfile());
  }, []);

  if (!profile) return <div className="min-h-screen bg-black" />;

  if (!joined) {
    return (
      <SkinSelect
        initialName={profile.name}
        initialSkin={profile.skin}
        onJoin={(name, skin) => {
          const p = { name, skin };
          setProfile(p);
          try {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
          } catch {
            // ignore
          }
          setJoined(true);
        }}
      />
    );
  }

  return <GameRoom playerId={playerId} name={profile.name} skin={profile.skin} />;
}
