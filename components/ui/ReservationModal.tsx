"use client";
import { useRef, useState } from "react";
import { useRealtime } from "../providers/RealtimeProvider";
import { MIN_TOKEN_HOLDING_UI, TOKEN_TICKER } from "../../lib/lotto/constants";

interface Props {
  onClose: () => void;
}

type Step = "form" | "reserved" | "error";

interface ReserveResponse {
  ok?: boolean;
  error?: string;
  n?: number;
  ui_amount?: number;
  required?: number;
}

function fmtAmount(x: number | undefined): string {
  if (typeof x !== "number" || !Number.isFinite(x)) return "0";
  return x.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function errorMessage(json: ReserveResponse): string {
  switch (json.error) {
    case "insufficient_holding": {
      const need = typeof json.required === "number" && Number.isFinite(json.required)
        ? json.required
        : MIN_TOKEN_HOLDING_UI;
      return `This wallet only holds ${fmtAmount(json.ui_amount)} $${TOKEN_TICKER}. You need at least ${need.toLocaleString()} to enter.`;
    }
    case "wallet_already_picked":
      return "This wallet already reserved a number this round. One pick per wallet per round.";
    case "board_full":
      return "Every number is reserved for this round. Hang tight for the next one.";
    case "round_closing":
      return "Too late — this round is wrapping up. Hang tight for the next one.";
    case "round_not_active":
      return "Round isn't accepting picks right now.";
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

export function ReservationModal({ onClose }: Props) {
  const { round, rememberMine } = useRealtime();
  const [holdingWallet, setHoldingWallet] = useState("");
  const [step, setStep] = useState<Step>("form");
  const [assignedN, setAssignedN] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  async function submit() {
    if (!round || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/reserve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          round_id: round.id,
          holding_wallet: holdingWallet.trim(),
          turnstile_token: "",
        }),
      });
      const json = (await res.json()) as ReserveResponse;
      if (!res.ok || !json.ok || json.n == null) {
        setError(errorMessage(json));
        setStep("error");
        submittedRef.current = false;
        return;
      }
      setAssignedN(json.n);
      rememberMine(round.id, json.n);
      setStep("reserved");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep("error");
      submittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Pick a number blindly</h2>
          <button
            onClick={onClose}
            className="text-xl leading-none text-neutral-400 hover:text-neutral-900"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {step === "form" && (
          <>
            <p className="mb-4 text-sm leading-relaxed text-neutral-600">
              Paste the Solana wallet that holds at least{" "}
              <b className="text-neutral-900">
                {MIN_TOKEN_HOLDING_UI.toLocaleString()} ${TOKEN_TICKER}
              </b>
              . The system will reserve a random number for you — you don&apos;t choose it.
            </p>
            <p className="mb-4 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-600">
              Note: payouts go only to a fixed set of designated wallets. Reserving a number does
              not make you eligible to win.
            </p>
            <label className="mb-1.5 block text-xs font-medium text-neutral-500">
              Holding wallet
            </label>
            <input
              value={holdingWallet}
              onChange={(e) => setHoldingWallet(e.target.value)}
              className="mb-4 w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm outline-none focus:border-black"
              placeholder="Your Solana address…"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
            />
            <button
              onClick={submit}
              disabled={holdingWallet.trim().length < 30 || !round || submitting}
              className="w-full rounded-md bg-black py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-30"
            >
              {submitting ? "Checking…" : "Reserve a random number"}
            </button>
            {!round && (
              <p className="mt-3 text-center text-xs text-neutral-500">
                Waiting for the next round to spin up…
              </p>
            )}
            <p className="mt-3 text-center text-xs text-neutral-400">
              One pick per wallet per round. No fees, no deposit — just hold the bag.
            </p>
          </>
        )}

        {step === "reserved" && (
          <>
            <p className="mb-1 text-center text-lg font-semibold">
              You were assigned #{assignedN}
            </p>
            <p className="mb-5 text-center text-sm leading-relaxed text-neutral-600">
              It&apos;s reserved to your wallet for this round. Note payouts go only to designated
              wallets, so this reservation does not make you eligible to win.
            </p>
            <button
              onClick={onClose}
              className="w-full rounded-md bg-black py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
            >
              Done
            </button>
          </>
        )}

        {step === "error" && (
          <>
            <p className="mb-5 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm leading-relaxed text-neutral-700">
              {error}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setError(null);
                  setStep("form");
                }}
                className="flex-1 rounded-md bg-black py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
              >
                Try again
              </button>
              <button
                onClick={onClose}
                className="flex-1 rounded-md border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
