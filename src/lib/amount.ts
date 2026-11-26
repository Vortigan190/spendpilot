// Reads an amount typed the Italian way or the English way:
// "1.250,50", "1250,50", "1,250.50", "1250.50", "2.500" (= 2500), "12.5".
// Returns null for an empty field and NaN for something that isn't a number.

const GROUPED = (sep: string) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`);

export function parseAmount(input: string): number | null {
  const s = input.trim().replace(/[\s'€$£]/g, "");
  if (!s) return null;
  if (!/^[\d.,]+$/.test(s)) return NaN;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    // Both: whichever comes last is the decimal separator.
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // Comma only: decimal (Italian), unless it groups thousands more than once ("1,234,567").
    normalized = (s.match(/,/g)?.length ?? 0) > 1 && GROUPED(",").test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0) {
    // Dot only: thousands when it groups by three ("2.500", "1.250.000"), decimal otherwise ("12.50").
    normalized = GROUPED(".").test(s) ? s.replace(/\./g, "") : s;
  } else {
    normalized = s;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}
