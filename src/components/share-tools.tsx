"use client";
import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};

/** Opens the browser print dialog; "Save as PDF" there gives a PDF of the page. */
export function PrintButton({ label = "Download PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 print:hidden"
    >
      {label}
    </button>
  );
}

export function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const url = `${origin}${path}`;
  return (
    <div className="flex items-center gap-2">
      <input readOnly value={url} className="input flex-1 text-xs" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
