"use client";
// In-room chat (bottom-left, like the reference). Focusing the input pauses
// movement via the onFocusChange callback so WASD doesn't move the avatar
// while typing.
import { useEffect, useRef, useState } from "react";
import type { ChatMsg } from "./useMultiplayer";
import { sfx } from "../../lib/game/sfx";
import { TOKEN_TICKER } from "../../lib/lotto/constants";

interface Props {
  chat: ChatMsg[];
  sendChat: (msg: string) => void;
  onFocusChange: (focused: boolean) => void;
}

export function ChatBox({ chat, sendChat, onFocusChange }: Props) {
  const [draft, setDraft] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat]);

  // Global Enter focuses the chat input (classic MMO behavior).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && document.activeElement !== inputRef.current) {
        const tag = (document.activeElement?.tagName ?? "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function submit() {
    const msg = draft.trim();
    if (msg) {
      sfx.click();
      sendChat(msg);
    }
    setDraft("");
    inputRef.current?.blur();
  }

  return (
    <div className="pixel-panel pointer-events-auto w-64 sm:w-72">
      <div
        ref={logRef}
        className="pixel-scroll h-28 space-y-1 overflow-y-auto px-2.5 py-2 text-[11px] leading-snug"
      >
        {chat.length === 0 ? (
          <p className="text-emerald-200/40">
            {`You entered the $${TOKEN_TICKER} space hall. Walk to the terminal to bet, watch the big screen for the draw.`}
          </p>
        ) : (
          chat.map((m, i) => (
            <p key={`${m.from}-${m.ts}-${i}`} className="break-words text-emerald-100/90">
              <span className="neon-text">{m.name}:</span> {m.msg}
            </p>
          ))
        )}
      </div>
      <input
        ref={inputRef}
        value={draft}
        maxLength={160}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") submit();
          if (e.key === "Escape") inputRef.current?.blur();
        }}
        placeholder="Tap to chat…"
        className="w-full border-t-2 border-emerald-900/70 bg-black/60 px-2.5 py-1.5 text-[11px] text-emerald-100 outline-none placeholder:text-emerald-800 focus:border-emerald-500"
      />
    </div>
  );
}
