import "server-only";
import { parseEcbRates, type FxRates } from "@/lib/fx";

// The ECB publishes its euro reference rates once a working day, around
// 16:00 CET. Fetched at most twice a day and shared by every request; when
// the ECB can't be reached, totals simply leave other currencies out (and
// say so) rather than use a made-up rate. No workspace data is sent.

const URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const HALF_DAY = 12 * 60 * 60;

let last: FxRates | null = null;

export async function getRates(): Promise<FxRates | null> {
  try {
    const res = await fetch(URL, { next: { revalidate: HALF_DAY }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return last;
    const rates = parseEcbRates(await res.text());
    if (rates) last = rates;
    return rates ?? last;
  } catch {
    // The last good rates of this server instance are better than none.
    return last;
  }
}
