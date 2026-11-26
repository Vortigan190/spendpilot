import { describe, expect, it } from "vitest";
import type { StatementRow } from "@/server/statements/csv";
import { cleanMerchant, displayName, findRecurring, splitKnown } from "@/server/statements/recurring";

const row = (date: string, description: string, amount: number): StatementRow => ({
  date: new Date(`${date}T12:00:00Z`),
  description,
  amount,
});

const NOW = new Date("2026-04-15T12:00:00Z");
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

describe("cleanMerchant", () => {
  it("strips what the card network adds around the name", () => {
    expect(cleanMerchant("SQ *FIGMA INC 4155551234 CA")).toBe("FIGMA");
    expect(cleanMerchant("PAYPAL *NOTIONLABS")).toBe("NOTIONLABS");
    expect(cleanMerchant("SLACK.COM  8884567890  CA")).toBe("SLACK");
    expect(cleanMerchant("RECURRING ZOOM.US 888-799-9666")).toBe("ZOOM");
  });

  it("keeps something when there is nothing to strip", () => {
    expect(cleanMerchant("  Linear  ")).toBe("Linear");
    expect(cleanMerchant("12345")).toBe("12345");
  });
});

describe("displayName", () => {
  it("uses the vendor's own spelling when it recognises one", () => {
    expect(displayName("GITHUB")).toBe("GitHub");
    expect(displayName("AWS EMEA")).toBe("AWS");
    expect(displayName("1PASSWORD")).toBe("1Password");
    expect(displayName("ACME WIDGETS")).toBe("Acme Widgets");
  });
});

describe("findRecurring", () => {
  it("finds a monthly charge and says when the next one is due", () => {
    const [c] = findRecurring(
      [
        row("2026-01-05", "SLACK.COM 8884567890", 12.5),
        row("2026-02-05", "SLACK.COM 8884567890", 12.5),
        row("2026-03-05", "SLACK.COM 8884567890", 12.5),
      ],
      NOW,
    );
    expect(c.name).toBe("Slack");
    expect(c.billingCycle).toBe("MONTHLY");
    expect(c.amount).toBe(12.5);
    expect(c.occurrences).toBe(3);
    expect(ymd(c.nextRenewal)).toBe("2026-05-04"); // the next one after today
    expect(c.varying).toBe(false);
    expect(c.confidence).toBeGreaterThan(0.7);
  });

  it("groups the same merchant written differently each month", () => {
    const found = findRecurring(
      [
        row("2026-01-09", "SQ *FIGMA INC 4155551234 CA", 45),
        row("2026-02-09", "FIGMA.COM #A81B", 45),
        row("2026-03-09", "PAYPAL *FIGMA", 45),
      ],
      NOW,
    );
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe("Figma");
  });

  it("calls a bill that moves every month metered, and keeps the latest amount", () => {
    const [c] = findRecurring(
      [row("2026-01-02", "AWS EMEA", 310.2), row("2026-02-02", "AWS EMEA", 288.4), row("2026-03-02", "AWS EMEA", 356.9)],
      NOW,
    );
    expect(c.billingCycle).toBe("USAGE_BASED");
    expect(c.varying).toBe(true);
    expect(c.amount).toBe(356.9);
  });

  it("reads yearly and quarterly rhythms", () => {
    const [yearly] = findRecurring([row("2024-03-01", "LINEAR", 96), row("2025-03-01", "LINEAR", 96)], NOW);
    expect(yearly.billingCycle).toBe("ANNUAL");
    const [quarterly] = findRecurring([row("2025-09-01", "MIRO", 60), row("2025-12-01", "MIRO", 60)], NOW);
    expect(quarterly.billingCycle).toBe("QUARTERLY");
  });

  it("leaves out what isn't a subscription", () => {
    const found = findRecurring(
      [
        row("2026-01-05", "SUPERMARKET", 54.2), // irregular dates and sums
        row("2026-01-11", "SUPERMARKET", 12.9),
        row("2026-02-02", "SUPERMARKET", 98.4),
        row("2026-01-20", "ONE OFF PURCHASE", 220), // only once
        row("2026-01-21", "CARD CHECK", 0.5), // too small
        row("2026-02-21", "CARD CHECK", 0.5),
      ],
      NOW,
    );
    expect(found).toEqual([]);
  });

  it("is less sure about two charges than about five", () => {
    const two = findRecurring([row("2026-01-05", "NOTION", 8), row("2026-02-05", "NOTION", 8)], NOW)[0];
    const five = findRecurring(
      ["2025-11-05", "2025-12-05", "2026-01-05", "2026-02-05", "2026-03-05"].map((d) => row(d, "NOTION", 8)),
      NOW,
    )[0];
    expect(five.confidence).toBeGreaterThan(two.confidence);
  });
});

describe("splitKnown", () => {
  it("separates tools the workspace already tracks", () => {
    const found = findRecurring(
      [
        row("2026-01-05", "SLACK.COM", 12.5),
        row("2026-02-05", "SLACK.COM", 12.5),
        row("2026-01-08", "NOTION LABS", 8),
        row("2026-02-08", "NOTION LABS", 8),
      ],
      NOW,
    );
    const { fresh, known } = splitKnown(found, ["Slack"]);
    expect(known.map((c) => c.name)).toEqual(["Slack"]);
    expect(fresh.map((c) => c.name)).toEqual(["Notion"]); // the vendor, not the statement's wording
  });

  it("matches on the vendor name, even when the statement spells it differently", () => {
    const found = findRecurring(
      [row("2026-01-02", "AWS EMEA 4155551234", 310), row("2026-02-02", "AWS EMEA 4155551234", 305)],
      NOW,
    );
    expect(found[0].key).not.toBe("aws"); // the statement's wording
    expect(splitKnown(found, ["AWS"]).known.map((c) => c.name)).toEqual(["AWS"]);
  });
});
