import { PeopleGlobe } from "@/components/site/people-globe";

/** Shown instantly while a page loads: the audience globe, so waiting feels like the product working. */
export default function Loading() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4" aria-busy="true" aria-label="Loading">
      <PeopleGlobe className="h-64 w-64" dots={420} people={10} speed={1.6} cards={false} />
      <p className="animate-pulse text-sm text-muted">Gathering your audience…</p>
    </div>
  );
}
