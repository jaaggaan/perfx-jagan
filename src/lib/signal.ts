/**
 * Is there enough reaction in a run to name a winner?
 * 🔴 Draft rule: at least MIN_STOPS people must stop for the best ad. Below that, the gaps
 * between ads are a handful of people and a re-run can flip the order.
 */
export const MIN_STOPS = 10;

export function stopsOf(r: { n: number | null; stop_rate: number | null }) {
  return Math.round(Number(r.n ?? 0) * Number(r.stop_rate ?? 0));
}

export function hasSignal(results: { n: number | null; stop_rate: number | null }[]) {
  return results.some((r) => stopsOf(r) >= MIN_STOPS);
}
