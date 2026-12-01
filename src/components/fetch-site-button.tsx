"use client";
import { useFormStatus } from "react-dom";

/** Submits the brand form with fetch_site=1: saves the profile, then reads products and prices from the website. */
export function FetchSiteButton({ hasProducts }: { hasProducts: boolean }) {
  const { pending, data } = useFormStatus();
  const busy = pending && data?.get("fetch_site") === "1";
  return (
    <button
      name="fetch_site"
      value="1"
      disabled={pending}
      aria-busy={busy}
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-line-strong px-3 text-xs font-semibold text-fg transition hover:bg-stone-100 disabled:opacity-70"
    >
      {busy ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {busy ? "Reading website… (up to 30s)" : hasProducts ? "Refresh from website" : "Fetch from website"}
    </button>
  );
}
