import { afterEach, describe, expect, it, vi } from "vitest";
import { privacyNotice, termsOfService } from "@/content/legal";
import { COMPANY, companyReady, legalPagesVisible, missingCompanyFields, type Company } from "@/lib/company";
import { ultraContactHref } from "@/lib/pricing";

const FULL: Company = {
  legalName: "Rossi Software S.r.l.",
  vatNumber: "IT01234567890",
  address: "Via Roma 1, 20121 Milano (MI)",
  email: "info@example.it",
  privacyEmail: "privacy@example.it",
  pec: "",
  court: "Milano",
  deletionDays: "90",
  revised: "2026-12-01",
};
const EMPTY: Company = { ...FULL, legalName: "", vatNumber: "", address: "", email: "", privacyEmail: "", court: "", deletionDays: "", revised: "" };

describe("company details", () => {
  it("is ready only when every required field is filled", () => {
    expect(companyReady(FULL)).toBe(true);
    expect(missingCompanyFields(FULL)).toEqual([]);
    expect(companyReady({ ...FULL, court: "  " })).toBe(false);
    expect(missingCompanyFields({ ...FULL, court: "", vatNumber: "" })).toEqual(["vatNumber", "court"]);
    // The certified-mail address is optional.
    expect(companyReady({ ...FULL, pec: "" })).toBe(true);
  });

  it("refuses a revision day that is not a date", () => {
    expect(companyReady({ ...FULL, revised: "soon" })).toBe(false);
  });

  it("ships with the details still to be filled in, so the pages start as drafts", () => {
    // When this fails because COMPANY was completed, delete this test: the pages are public from then on.
    expect(companyReady(COMPANY)).toBe(false);
  });
});

describe("legal texts", () => {
  const docs = (["it", "en"] as const).flatMap((locale) => [privacyNotice(locale, FULL), termsOfService(locale, FULL)]);
  const text = (doc: (typeof docs)[number]) => [doc.title, doc.intro, ...doc.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])])].join("\n");

  it("leaves no placeholder once the details are complete", () => {
    for (const doc of docs) expect(text(doc)).not.toMatch(/\[[^\]]+\]/);
  });

  it("marks every missing detail in a draft", () => {
    const draft = text(privacyNotice("it", EMPTY)) + text(termsOfService("it", EMPTY));
    for (const mark of ["[ragione sociale]", "[partita IVA]", "[sede legale]", "[email per la privacy]", "[foro competente]", "[numero di giorni]"]) {
      expect(draft).toContain(mark);
    }
  });

  it("says the same things in both languages, section for section", () => {
    expect(privacyNotice("it", FULL).sections).toHaveLength(privacyNotice("en", FULL).sections.length);
    expect(termsOfService("it", FULL).sections).toHaveLength(termsOfService("en", FULL).sections.length);
    for (const doc of docs) expect(text(doc)).toContain("Rossi Software S.r.l.");
  });

  it("names the certified-mail address only when there is one", () => {
    expect(text(privacyNotice("it", FULL))).not.toContain("posta certificata");
    expect(text(privacyNotice("it", { ...FULL, pec: "rossi@pec.it" }))).toContain("rossi@pec.it");
  });
});

describe("Ultra contact", () => {
  it("falls back to the company address when no sales address is set", () => {
    delete process.env.NEXT_PUBLIC_SALES_EMAIL;
    expect(ultraContactHref({ email: "" })).toBeNull();
    expect(ultraContactHref({ email: "info@example.it" })).toBe("mailto:info@example.it?subject=SpendPilot%20Ultra");
    process.env.NEXT_PUBLIC_SALES_EMAIL = "sales@example.it";
    expect(ultraContactHref({ email: "info@example.it" })).toBe("mailto:sales@example.it?subject=SpendPilot%20Ultra");
    delete process.env.NEXT_PUBLIC_SALES_EMAIL;
  });
});

describe("legal pages on the live site", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("are hidden in production until the details are complete, and shown as drafts while developing", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(legalPagesVisible(EMPTY)).toBe(false);
    expect(legalPagesVisible(FULL)).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    expect(legalPagesVisible(EMPTY)).toBe(true);
  });
});
