"use client";
// The betting terminal UI: opened by walking up to the kiosk in the room.
// The player picks the EXACT number they want on a live 10x10 board, pastes
// their holding wallet ($LOTTO token-gate) and confirms.
import { useEffect, useRef, useState } from "react";
import { useRealtime } from "../providers/RealtimeProvider";
import { MIN_TOKEN_HOLDING_UI, PAYOUT_SOL, TOKEN_TICKER } from "../../lib/lotto/constants";
import { sfx } from "../../lib/game/sfx";

interface Props {
  onClose: () => void;
}

type Step = "pick" | "reserved" | "error";

interface ReserveResponse {
  ok?: boolean;
  error?: string;
  n?: number;
  ui_amount?: number;
  required?: number;
}

const WALLET_KEY = "lotto:wallet";

function fmtAmount(x: number | undefined): string {
  if (typeof x !== "number" || !Number.isFinite(x)) return "0";
  return x.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function errorMessage(json: ReserveResponse): string {
  switch (json.error) {
    case "insufficient_holding": {
      const need =
        typeof json.required === "number" && Number.isFinite(json.required)
          ? json.required
          : MIN_TOKEN_HOLDING_UI;
      return `This wallet only holds ${fmtAmount(json.ui_amount)} $${TOKEN_TICKER}. You need at least ${need.toLocaleString()} to bet.`;
    }
    case "number_taken":
      return "Someone grabbed that number a moment before you. Pick another one.";
    case "wallet_already_picked":
      return "This wallet already has a number this round. One bet per wallet per round.";
    case "round_closing":
      return "Too late — this round is about to draw. Catch the next one.";
    case "round_not_active":
      return "The round isn't taking bets right now. Watch the big screen.";
    case "bad_holding_wallet":
      return "That doesn't look like a valid Solana address.";
    case "holding_check_failed":
      return "Couldn't read your token balance from Solana. Try again in a moment.";
    case "turnstile_failed":
      return "Bot check failed. Refresh and try again.";
    default:
      return json.error ?? "Something went wrong. Try again.";
  }
}

export function PickNumberModal({ onClose }: Props) {
  const { round, numbers, myNumbers, rememberMine } = useRealtime();
  const [selected, setSelected] = useState<number | null>(null);
  const [wallet, setWallet] = useState("");
  const [step, setStep] = useState<Step>("pick");
  const [error, setError] = useState<string | null>(null);
  const [reservedN, setReservedN] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(WALLET_KEY);
      if (saved) setWallet(saved);
    } catch {
      // ignore
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const byN = new Map(numbers.map((num) => [num.n, num]));
  const bettable =
    !!round && round.status === "active" && new Date(round.ends_at).getTime() - Date.now() > 30_000;

  async function submit() {
    if (!round || selected == null || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      localStorage.setItem(WALLET_KEY, wallet.trim());
    } catch {
      // ignore
    }
    try {
      const res = await fetch("/api/reserve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          round_id: round.id,
          n: selected,
          holding_wallet: wallet.trim(),
          turnstile_token: "",
        }),
      });
      const json = (await res.json()) as ReserveResponse;
      if (!res.ok || !json.ok || json.n == null) {
        sfx.denied();
        setError(errorMessage(json));
        setStep("error");
        submittedRef.current = false;
        return;
      }
      sfx.bet();
      setReservedN(json.n);
      rememberMine(round.id, json.n);
      setStep("reserved");
    } catch (e) {
      sfx.denied();
      setError(e instanceof Error ? e.message : String(e));
      setStep("error");
      submittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="pixel-panel w-full max-w-xl p-5 text-emerald-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-pixel neon-text text-sm">BETTING TERMINAL</h2>
          <button
            onClick={() => {
              sfx.click();
              onClose();
            }}
            className="font-pixel text-xs text-emerald-500/70 hover:text-emerald-200"
            aria-label="Close"
          >
            [X]
          </button>
        </div>

        {step === "pick" && (
          <>
            <p className="mb-3 text-xs leading-relaxed text-emerald-200/70">
              Pick your number. Hold at least{" "}
              <b className="text-emerald-100">
                {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER}
              </b>{" "}
              to bet — free, no deposit. 5 winning numbers are drawn fairly every round on the big
              screen. Each winning pick pays <b className="text-emerald-100">{PAYOUT_SOL} SOL</b>.
            </p>

            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 100 }, (_, i) => {
                const n = i + 1;
                const num = byN.get(n);
                const taken = num?.status === "reserved";
                const mine = myNumbers.has(n);
                const isSelected = selected === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={taken || !bettable}
                    onClick={() => {
                      sfx.click();
                      setSelected(n);
                    }}
                    className={
                      "flex aspect-square items-center justify-center border text-[11px] tabular-nums transition-colors " +
                      (mine
                        ? "border-emerald-300 bg-emerald-400 font-bold text-black"
                        : taken
                        ? "cursor-not-allowed border-red-900/60 bg-red-950/60 text-red-500/70"
                        : isSelected
                        ? "border-emerald-300 bg-emerald-500/40 font-bold text-white"
                        : "border-emerald-900/70 bg-black/40 text-emerald-200/80 hover:border-emerald-400 hover:bg-emerald-500/20")
                    }
                  >
                    {n}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-emerald-200/60">
              <span>■ open</span>
              <span className="text-red-400/80">■ taken</span>
              <span className="neon-text">■ yours</span>
            </div>

            <label className="font-pixel mt-4 mb-1.5 block text-[10px] text-emerald-200/60">
              HOLDING WALLET (SOLANA)
            </label>
            <input
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              className="mb-3 w-full border-2 border-emerald-900/70 bg-black/60 px-3 py-2 font-mono text-xs text-emerald-100 outline-none placeholder:text-emerald-800 focus:border-emerald-400"
              placeholder="Your Solana address…"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
            />
            <button
              onClick={submit}
              disabled={selected == null || wallet.trim().length < 30 || !bettable || submitting}
              className="font-pixel w-full border-2 border-emerald-400 bg-emerald-500/20 py-3 text-xs text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-30"
            >
              {submitting
                ? "CHECKING…"
                : selected == null
                ? "SELECT A NUMBER"
                : `BET ON #${selected}`}
            </button>
            {!bettable && (
              <p className="soft-blink mt-3 text-center text-[10px] text-emerald-200/60">
                {round?.status === "active"
                  ? "Round is closing — watch the draw on the big screen"
                  : "Waiting for the next round…"}
              </p>
            )}
          </>
        )}

        {step === "reserved" && (
          <div className="py-6 text-center">
            <p className="font-pixel neon-text pop-in mb-3 text-lg">#{reservedN} IS YOURS</p>
            <p className="mx-auto mb-6 max-w-sm text-xs leading-relaxed text-emerald-200/70">
              Locked to your wallet for this round. If the big screen draws it, {PAYOUT_SOL} SOL
              lands in your wallet automatically. Good luck, trader.
            </p>
            <button
              onClick={() => {
                sfx.click();
                onClose();
              }}
              className="font-pixel w-full border-2 border-emerald-400 bg-emerald-500/20 py-3 text-xs text-emerald-100 hover:bg-emerald-500/40"
            >
              BACK TO THE FLOOR
            </button>
          </div>
        )}

        {step === "error" && (
          <div className="py-2">
            <p className="mb-5 border-2 border-red-900/70 bg-red-950/40 px-3 py-2.5 text-xs leading-relaxed text-red-200">
              {error}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  sfx.click();
                  setError(null);
                  setStep("pick");
                }}
                className="font-pixel flex-1 border-2 border-emerald-400 bg-emerald-500/20 py-2.5 text-xs text-emerald-100 hover:bg-emerald-500/40"
              >
                TRY AGAIN
              </button>
              <button
                onClick={() => {
                  sfx.click();
                  onClose();
                }}
                className="font-pixel flex-1 border-2 border-emerald-900/70 py-2.5 text-xs text-emerald-200/70 hover:bg-emerald-900/30"
              >
                CLOSE
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
