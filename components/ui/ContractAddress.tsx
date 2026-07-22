"use client";
import { useEffect, useState } from "react";

const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_LOTTO_TOKEN_MINT ?? "hsc2QF9xbiKXwJh9EmZ9Gg651K9MyVSej58hFtbpump";

function shorten(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export function ContractAddress() {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(CONTRACT_ADDRESS);
      } else {
        const ta = document.createElement("textarea");
        ta.value = CONTRACT_ADDRESS;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
    } catch {
      // ignore
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Copied!" : `Copy contract address: ${CONTRACT_ADDRESS}`}
      aria-label="Copy contract address"
      className="rounded-md border border-neutral-300 px-3 py-1.5 font-mono text-xs text-neutral-600 hover:bg-neutral-100"
    >
      {copied ? "Copied ✓" : `CA ${shorten(CONTRACT_ADDRESS)}`}
    </button>
  );
}
