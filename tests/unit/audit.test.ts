import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { actionKey, areaOf, AUDIT_AREAS, entityHref, toCsv } from "@/lib/audit";
import { auditWhere, entryValues, metaOf, storedName } from "@/server/audit/entry";

const ROOT = join(__dirname, "..", "..");
const messages = {
  en: JSON.parse(readFileSync(join(ROOT, "messages", "en.json"), "utf8")),
  it: JSON.parse(readFileSync(join(ROOT, "messages", "it.json"), "utf8")),
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return d.name === "generated" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(d.name) ? [path] : [];
  });
}

/** Every action the code records, read from the source like the grep that built the messages. */
function recordedActions(): string[] {
  const found = new Set<string>();
  const literal = /"((?:expense|supplier|budget|department|contract|quote|invoice|subscription|scanner|member|statement|organization|billing|alert|slack|apiKey|calendarFeed|request|project)\.[a-zA-Z_.]+)"/g;
  for (const file of sourceFiles(join(ROOT, "src"))) {
    const code = readFileSync(file, "utf8");
    if (!code.includes("audit(") && !code.includes("auditLog.create")) continue;
    for (const m of code.matchAll(literal)) found.add(m[1]);
  }
  // Built from templates: `${kind}.file_attached` and `subscription.bulk.${type}`.
  for (const a of ["contract.file_attached", "quote.file_attached"]) found.add(a);
  for (const type of ["archive", "categorize", "assignOwner", "markReviewed"]) found.add(`subscription.bulk.${type}`);
  return [...found].sort();
}

describe("activity log sentences", () => {
  const actions = recordedActions();

  it("finds the recorded actions", () => {
    expect(actions.length).toBeGreaterThan(50);
    expect(actions).toContain("expense.import_undone");
    expect(actions).toContain("member.account_deleted");
  });

  it.each(["en", "it"] as const)("every recorded action reads as a sentence in %s", (locale) => {
    const t = createTranslator({
      locale,
      messages: messages[locale],
      namespace: "audit",
      timeZone: "Europe/Rome",
      onError: (e) => {
        throw e;
      },
    });
    const params = { name: "Slack", count: 2, amount: "€10.00", role: "Admin", from: "A", to: "B", date: "30 Nov" };
    for (const action of actions) {
      const key = `act.${actionKey(action)}`;
      expect(t.has(key), `${locale}: ${key}`).toBe(true);
      const text = t.markup(key, { ...params, e: (chunks: string) => chunks });
      expect(text, key).not.toMatch(/[{}<>]/);
    }
  });

  it("has the same sentences in both languages", () => {
    expect(Object.keys(messages.it.audit.act).sort()).toEqual(Object.keys(messages.en.audit.act).sort());
    expect(Object.keys(messages.it.audit).sort()).toEqual(Object.keys(messages.en.audit).sort());
  });

  it("names every area in both languages", () => {
    for (const area of AUDIT_AREAS) {
      expect(messages.en.audit[`area_${area}`]).toBeTruthy();
      expect(messages.it.audit[`area_${area}`]).toBeTruthy();
    }
  });

  it("puts every recorded action in an area", () => {
    for (const action of actions) expect(areaOf(action), action).not.toBeNull();
  });

  it("says how many other quotes were rejected, and nothing when none were", () => {
    const t = createTranslator({ locale: "it", messages: messages.it, namespace: "audit", timeZone: "Europe/Rome" });
    const say = (count: number) => t.markup("act.quote_approved", { name: "Rossi", count, e: (c: string) => c });
    expect(say(0)).toBe("ha approvato il preventivo Rossi");
    expect(say(1)).toBe("ha approvato il preventivo Rossi e rifiutato l'altro");
    expect(say(3)).toBe("ha approvato il preventivo Rossi e rifiutato gli altri 3");
  });
});

describe("areas and links", () => {
  it("groups actions by what they are about", () => {
    expect(areaOf("expense.import_undone")).toBe("expenses");
    expect(areaOf("statement.imported")).toBe("scanner");
    expect(areaOf("billing.plan_changed")).toBe("account");
    expect(areaOf("member.invited")).toBe("team");
    expect(areaOf("nothing.here")).toBeNull();
  });

  it("links each entry to the page that shows the thing", () => {
    expect(entityHref("subscription.reviewed", "subscription", "s1")).toBe("/subscriptions/s1");
    expect(entityHref("member.role_changed", "member", "m1")).toBe("/team/m1");
    expect(entityHref("quote.approved", "quote", "q1")).toBe("/contracts?tab=quotes");
    expect(entityHref("statement.imported", "organization", "o1")).toBe("/scanner");
    expect(entityHref("billing.plan_changed", "organization", "o1")).toBe("/settings/billing");
    expect(entityHref("organization.created", "organization", "o1")).toBeNull();
    expect(entityHref("alert.dismissed", "alert", "a1")).toBeNull();
  });
});

describe("filters", () => {
  it("keeps every query inside the workspace", () => {
    expect(auditWhere("org1", {})).toEqual({ organizationId: "org1" });
  });

  it("'system' means nobody acted, not someone who has left", () => {
    expect(auditWhere("org1", { actor: "system" })).toMatchObject({ memberId: null, actorName: null });
    expect(auditWhere("org1", { actor: "m1" })).toMatchObject({ memberId: "m1" });
  });

  it("filters an area by the start of the action", () => {
    expect(auditWhere("org1", { area: "scanner" }).OR).toEqual([{ action: { startsWith: "scanner." } }, { action: { startsWith: "statement." } }]);
  });

  it("takes either end of a date range alone", () => {
    const from = new Date("2026-11-01T00:00:00Z");
    expect(auditWhere("org1", { from }).createdAt).toEqual({ gte: from });
    expect(auditWhere("org1", { to: from }).createdAt).toEqual({ lte: from });
  });
});

describe("what an entry says", () => {
  it("reads amounts stored as text, like prices from the database", () => {
    expect(entryValues("subscription.price_changed", { from: "10.50", to: 12, currency: "EUR" })).toEqual({ from: "10.50", to: "12", currency: "EUR" });
    expect(entryValues("expense.created", { amount: 45, currency: "EUR" })).toEqual({ amount: 45, currency: "EUR" });
    expect(entryValues("expense.created", { amount: "abc" })).toEqual({ amount: undefined, currency: undefined });
  });

  it("counts other rejected quotes as zero when the entry doesn't say", () => {
    expect(entryValues("quote.approved", { title: "X" })).toEqual({ count: 0 });
  });

  it("uses the name the thing had at the time", () => {
    expect(storedName("department.renamed", { from: "Sales", to: "Vendite" })).toBe("Vendite");
    expect(storedName("expense.created", { description: "Pranzo", amount: 4 })).toBe("Pranzo");
    expect(storedName("member.removed", { email: "a@b.it" })).toBe("a@b.it");
    expect(storedName("subscription.reviewed", {})).toBeUndefined();
  });

  it("treats odd stored details as none", () => {
    expect(metaOf(null)).toEqual({});
    expect(metaOf([1, 2])).toEqual({});
    expect(metaOf("x")).toEqual({});
  });
});

describe("CSV export", () => {
  it("quotes cells that need it", () => {
    expect(toCsv([["a", 'say "hi"', "x,y", "line\nbreak"]])).toBe('a,"say ""hi""","x,y","line\nbreak"');
  });

  it("quotes on the delimiter it uses", () => {
    expect(toCsv([["x;y", "x,y"]], ";")).toBe('"x;y";x,y');
  });

  it("keeps names that look like formulas as text", () => {
    expect(toCsv([["=HYPERLINK(1)", "+1", "@x", "-2"]])).toBe("'=HYPERLINK(1),'+1,'@x,'-2");
    expect(toCsv([[-2, 3.5, null]])).toBe("-2,3.5,");
  });
});
