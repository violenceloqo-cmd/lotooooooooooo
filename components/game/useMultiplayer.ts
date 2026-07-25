"use client";
// Multiplayer sync over Supabase Realtime — no dedicated game server.
//
//   * presence  — who is in the room (name, skin, spawn position)
//   * broadcast 'move' — position updates, sent ~8x/s while moving
//   * broadcast 'chat' — chat messages
//
// Remote positions are kept in a ref (not state) so the render loop in
// GameRoom can interpolate them at 60fps without re-rendering React on every
// packet. State only changes when the roster or chat changes.
import { useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { sbBrowser } from "../../lib/supabase/browser";
import type { SkinId } from "../../lib/game/skins";
import { sfx } from "../../lib/game/sfx";

export interface SelfState {
  x: number;
  y: number;
  moving: boolean;
  flip: boolean;
}

export interface RemotePos {
  x: number;
  y: number;
  tx: number;
  ty: number;
  moving: boolean;
  flip: boolean;
}

export interface RosterEntry {
  name: string;
  skin: SkinId;
}

export interface ChatMsg {
  from: string;
  name: string;
  msg: string;
  ts: number;
}

const MOVE_SEND_MS = 120;
const CHAT_LOG_MAX = 60;
const BUBBLE_MS = 5000;

export function useMultiplayer(opts: {
  playerId: string;
  name: string;
  skin: SkinId;
  selfRef: React.MutableRefObject<SelfState>;
}) {
  const { playerId, name, skin, selfRef } = opts;

  const [roster, setRoster] = useState<Record<string, RosterEntry>>({});
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, { msg: string; ts: number }>>({});
  const positionsRef = useRef<Map<string, RemotePos>>(new Map());
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    const supa = sbBrowser();
    const channel = supa.channel("lotto-spacehall", {
      config: {
        presence: { key: playerId },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{
          name: string;
          skin: SkinId;
          x: number;
          y: number;
        }>();
        const next: Record<string, RosterEntry> = {};
        for (const [key, metas] of Object.entries(state)) {
          if (key === playerId) continue;
          const meta = metas[0];
          if (!meta) continue;
          next[key] = { name: meta.name, skin: meta.skin };
          // Seed position for players we haven't seen move yet.
          if (!positionsRef.current.has(key)) {
            positionsRef.current.set(key, {
              x: meta.x,
              y: meta.y,
              tx: meta.x,
              ty: meta.y,
              moving: false,
              flip: false,
            });
          }
        }
        // Drop positions of players who left.
        for (const key of positionsRef.current.keys()) {
          if (!next[key]) positionsRef.current.delete(key);
        }
        setRoster((prev) => {
          const joined = Object.keys(next).some((k) => !prev[k]);
          if (joined) sfx.join();
          return next;
        });
      })
      .on("broadcast", { event: "move" }, ({ payload }) => {
        const p = payload as { id: string; x: number; y: number; m: boolean; f: boolean };
        if (!p || p.id === playerId) return;
        const cur = positionsRef.current.get(p.id);
        if (cur) {
          cur.tx = p.x;
          cur.ty = p.y;
          cur.moving = p.m;
          cur.flip = p.f;
        } else {
          positionsRef.current.set(p.id, {
            x: p.x,
            y: p.y,
            tx: p.x,
            ty: p.y,
            moving: p.m,
            flip: p.f,
          });
        }
      })
      .on("broadcast", { event: "chat" }, ({ payload }) => {
        const p = payload as ChatMsg;
        if (!p || p.from === playerId) return;
        sfx.chat();
        setChat((prev) => [...prev.slice(-CHAT_LOG_MAX + 1), p]);
        setBubbles((prev) => ({ ...prev, [p.from]: { msg: p.msg, ts: p.ts } }));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          const s = selfRef.current;
          void channel.track({ name, skin, x: s.x, y: s.y });
        }
      });

    // Stream our own movement while it changes.
    let lastSent = { x: -1, y: -1, m: false, f: false };
    const moveTimer = setInterval(() => {
      const s = selfRef.current;
      const rx = Math.round(s.x);
      const ry = Math.round(s.y);
      if (
        rx === lastSent.x &&
        ry === lastSent.y &&
        s.moving === lastSent.m &&
        s.flip === lastSent.f
      ) {
        return;
      }
      lastSent = { x: rx, y: ry, m: s.moving, f: s.flip };
      void channel.send({
        type: "broadcast",
        event: "move",
        payload: { id: playerId, x: rx, y: ry, m: s.moving, f: s.flip },
      });
    }, MOVE_SEND_MS);

    // Expire chat bubbles.
    const bubbleTimer = setInterval(() => {
      const now = Date.now();
      setBubbles((prev) => {
        const keys = Object.keys(prev).filter((k) => now - prev[k].ts > BUBBLE_MS);
        if (keys.length === 0) return prev;
        const next = { ...prev };
        for (const k of keys) delete next[k];
        return next;
      });
    }, 1000);

    return () => {
      clearInterval(moveTimer);
      clearInterval(bubbleTimer);
      supa.removeChannel(channel);
      channelRef.current = null;
      positionsRef.current.clear();
    };
    // name/skin are fixed for the lifetime of a session (set at skin select).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId]);

  const sendChat = (msg: string) => {
    const trimmed = msg.trim().slice(0, 160);
    if (!trimmed || !channelRef.current) return;
    const entry: ChatMsg = { from: playerId, name, msg: trimmed, ts: Date.now() };
    setChat((prev) => [...prev.slice(-CHAT_LOG_MAX + 1), entry]);
    setBubbles((prev) => ({ ...prev, [playerId]: { msg: trimmed, ts: entry.ts } }));
    void channelRef.current.send({ type: "broadcast", event: "chat", payload: entry });
  };

  const online = useMemo(() => Object.keys(roster).length + 1, [roster]);

  return { roster, positionsRef, chat, bubbles, online, sendChat };
}
