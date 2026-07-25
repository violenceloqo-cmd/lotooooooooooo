"use client";
import { useEffect, useState } from "react";

const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_LOTTO_TOKEN_MINT ??
  "vjXMsE4gigT9tENcrZdkCpuMHCqxtEUCCCsWft8pump";

function shorten(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-6)}`;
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
      title={copied ? "Copied!" : `${CONTRACT_ADDRESS} — click to copy`}
      aria-label={`Copy token address ${CONTRACT_ADDRESS}`}
      className="pixel-panel group pointer-events-auto px-3 py-2 hover:text-white"
    >
      <span className="font-pixel block text-[8px] text-emerald-200/50 group-hover:text-emerald-200/70">
        TOKEN CA
      </span>
      <span className="font-mono block text-[10px] text-emerald-200/90 group-hover:text-white">
        {copied ? "Copied ✓" : shorten(CONTRACT_ADDRESS)}
      </span>
    </button>
  );
}
