// The example company used across the landing. Every figure on the page that
// talks about "an example" comes from here, so they always agree.

/** Its monthly subscription bill, in euro. */
export const SAMPLE_MONTHLY = 3072;
/** How many subscriptions make up that bill. */
export const SAMPLE_COUNT = 36;

/** The six subscriptions of the "cut something" demo. `cat` is a message key. */
export const SAMPLE_SUBS = [
  { id: "datadog", name: "Datadog", cat: "catDev", eur: 186 },
  { id: "adobe", name: "Adobe Creative Cloud", cat: "catDesign", eur: 89.99 },
  { id: "asana", name: "Asana", cat: "catPm", eur: 65.97 },
  { id: "chatgpt", name: "ChatGPT", cat: "catTrial", eur: 60 },
  { id: "confluence", name: "Confluence", cat: "catNoOwner", eur: 57.5 },
  { id: "buffer", name: "Buffer", cat: "catMarketing", eur: 18 },
] as const;

/** The waste a company guesses at: subscriptions × average monthly cost × 12 × the share nobody uses. */
export function yearlyWaste(count: number, average: number, unusedPercent: number) {
  return Math.round((count * average * 12 * unusedPercent) / 100);
}

/** What the example company has spent `seconds` after the page opened (a 30-day month). */
export function spentSince(seconds: number, monthly = SAMPLE_MONTHLY) {
  return (seconds * monthly) / (30 * 24 * 3600);
}
