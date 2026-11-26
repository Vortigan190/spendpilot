// Supplier names: "Enel Energia S.p.A." and "enel energia" are the same
// supplier. Pure, so matching is unit-tested; resolve.ts uses it on save.

/** Company-form endings that don't make a different supplier. */
const LEGAL_FORMS = [
  "s.r.l.s.",
  "s.r.l.",
  "s.p.a.",
  "s.a.s.",
  "s.n.c.",
  "srls",
  "srl",
  "spa",
  "sas",
  "snc",
  "ltd.",
  "ltd",
  "limited",
  "inc.",
  "inc",
  "llc",
  "gmbh",
  "s.a.",
  "sa",
  "bv",
  "b.v.",
  "plc",
];

/** The comparable form of a name: lower case, single spaces, no legal form or trailing punctuation. */
export function nameKey(name: string): string {
  let key = name.toLowerCase().replace(/\s+/g, " ").trim();
  for (let changed = true; changed; ) {
    changed = false;
    for (const form of LEGAL_FORMS) {
      const ending = ` ${form}`;
      if (key.endsWith(ending)) {
        key = key.slice(0, -ending.length).replace(/[\s,.]+$/, "");
        changed = true;
      }
    }
  }
  return key.replace(/[\s,.]+$/, "");
}

/** The existing supplier a typed name means, if any. Exact names win over loose matches. */
export function findByName<T extends { name: string }>(suppliers: T[], typed: string): T | undefined {
  const exact = suppliers.find((s) => s.name.trim().toLowerCase() === typed.trim().toLowerCase());
  if (exact) return exact;
  const key = nameKey(typed);
  return key ? suppliers.find((s) => nameKey(s.name) === key) : undefined;
}

/** Whether one more active supplier fits the plan. */
export const canAddSupplier = (active: number, limit: number) => active < limit;
