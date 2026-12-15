import SignalOrb from "@/components/perfx/SignalOrb";

/** Shown instantly while a page loads: the PerfX signal orb, so waiting feels like the product working. */
export default function Loading() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4" aria-busy="true" aria-label="Loading">
      <SignalOrb state="thinking" size={256} />
      <p className="animate-pulse text-sm text-muted">Gathering your audience…</p>
    </div>
  );
}
