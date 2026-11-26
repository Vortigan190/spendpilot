/**
 * The currency to show a total in: the one most of the rows use. Mixed
 * currencies are never converted, so a mixed total is only an indication.
 * Euro when there is nothing to go on.
 */
export function dominantCurrency(items: { currency?: string | null }[], fallback = "EUR"): string {
  const counts = new Map<string, number>();
  for (const i of items) {
    const c = i.currency?.toUpperCase();
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let best = fallback;
  let bestCount = 0;
  for (const [currency, count] of counts) {
    if (count > bestCount) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
}
