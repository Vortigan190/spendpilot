import { describe, expect, it } from "vitest";
import { alertText, date, group, list, money } from "@/server/alerts/copy";
import { planAlerts } from "@/server/alerts/plan";
import { NOW, daysFromNow, item } from "./fixtures";

const row = (copyKey: string | null, copyParams: unknown) => ({
  title: "English title",
  message: "English message",
  copyKey,
  copyParams,
});

describe("alertText", () => {
  const renewal = row("renewal1", {
    name: "Slack",
    date: date(new Date("2026-11-30T12:00:00Z")),
    price: money(125, "EUR"),
  });

  it("writes the alert in Italian, with Italian amounts and dates", () => {
    const { title, message } = alertText("it", renewal);
    expect(title).toBe("Ultima occasione: Slack si rinnova il giorno 30 nov");
    expect(message).toContain("125,00");
    expect(message).toContain("nessuno l'ha controllato");
  });

  it("writes the same alert in English", () => {
    const { title, message } = alertText("en", renewal);
    expect(title).toBe("Last call: Slack renews on 30 Nov");
    expect(message.startsWith("€125.00 on 30 Nov")).toBe(true);
  });

  it("names lists and duplicate groups in the reader's language", () => {
    const dup = row("duplicate", {
      count: 2,
      group: group("chat"),
      names: list(["Microsoft Teams", "Slack"]),
      monthly: money(185, "EUR", false),
    });
    expect(alertText("it", dup).title).toBe("2 strumenti per la chat del team: Microsoft Teams e Slack");
    expect(alertText("en", dup).title).toBe("2 team chat tools: Microsoft Teams and Slack");
  });

  it("shortens long lists to the first few and a count", () => {
    const found = row("scanFound", { count: 6, names: list(["A", "B", "C", "D", "E", "F"]) });
    expect(alertText("it", found).message).toBe("A, B, C, D e altri 2. Conferma quelli che sono vostri.");
  });

  it("falls back to the stored English text for older rows and unknown keys", () => {
    expect(alertText("it", row(null, null)).title).toBe("English title");
    expect(alertText("it", row("noSuchKey", {})).title).toBe("English title");
  });

  it("every planned alert has a key that exists in both languages", () => {
    const subs = [
      item({ id: "a", name: "Slack", nextRenewalDate: daysFromNow(1), ownerId: null }),
      item({ id: "b", name: "Microsoft Teams", nextRenewalDate: daysFromNow(5) }),
    ].map((s) => ({ ...s, currency: "EUR" }));
    const plan = planAlerts(subs, NOW);
    expect(plan.length).toBeGreaterThan(0);
    for (const p of plan) {
      for (const locale of ["it", "en"] as const) {
        const text = alertText(locale, { title: "x", message: "x", copyKey: p.copy.key, copyParams: p.copy.params });
        expect(text.title).not.toBe("x");
        expect(text.message).not.toBe("x");
      }
    }
  });
});
