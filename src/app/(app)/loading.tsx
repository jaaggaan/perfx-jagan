/** Shown instantly while a page loads, so navigation never feels stuck. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        <div className="h-3 w-28 rounded-full bg-stone-200" />
        <div className="h-8 w-72 rounded-lg bg-stone-200" />
        <div className="h-4 w-96 max-w-full rounded-full bg-stone-100" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="glass h-64 rounded-2xl lg:col-span-2" />
        <div className="glass h-64 rounded-2xl" />
      </div>
    </div>
  );
}
