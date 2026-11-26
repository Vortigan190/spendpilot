// VAT numbers ("partita IVA"). Italian numbers get the full check-digit test;
// other EU-style numbers only a shape check, since each country has its own
// rule. Shared by the form (instant feedback) and the server (the real check).

export type VatResult =
  | { ok: true; value: string; country: string }
  | { ok: false; reason: "format" | "checksum" };

/** Italian partita IVA: 11 digits, the last one a Luhn-style check digit. */
export function italianCheckDigit(first10: string): number {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let n = Number(first10[i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Cleans up what someone typed ("IT 012.345.678-97", "01234567897") and checks it.
 * Without a country prefix the number is read as `defaultCountry`'s. The value
 * comes back with its prefix: "IT01234567897".
 */
export function normalizeVat(input: string, defaultCountry = "IT"): VatResult {
  const clean = input.toUpperCase().replace(/[\s.\-/]/g, "");
  if (!clean) return { ok: false, reason: "format" };
  const prefixed = /^[A-Z]{2}/.test(clean);
  const country = prefixed ? clean.slice(0, 2) : defaultCountry.toUpperCase();
  const body = prefixed ? clean.slice(2) : clean;

  if (country === "IT") {
    if (!/^\d{11}$/.test(body)) return { ok: false, reason: "format" };
    if (italianCheckDigit(body.slice(0, 10)) !== Number(body[10])) return { ok: false, reason: "checksum" };
    return { ok: true, value: `IT${body}`, country };
  }
  if (!/^[A-Z0-9]{2,13}$/.test(body)) return { ok: false, reason: "format" };
  return { ok: true, value: `${country}${body}`, country };
}

/** "IT01234567897" → "IT 01234567897", easier to read and copy. */
export const formatVat = (value: string) => (/^[A-Z]{2}/.test(value) ? `${value.slice(0, 2)} ${value.slice(2)}` : value);
