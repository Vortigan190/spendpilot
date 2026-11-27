import { describe, expect, it } from "vitest";
import type { MonthlyReport } from "@/server/reports/monthly";
import { alertsMessage, digestMessage, escape, isWebhookUrl, MAX_ALERTS, reportMessage, testMessage, welcomeMessage, type SlackPayload } from "@/server/slack/messages";

const APP = "https://app.spendpilot.test";
/** Every piece of text in a payload, to check nothing was left unformatted. */
const allText = (p: SlackPayload) =>
  [p.text, ...p.blocks.flatMap((b) => (b.type === "section" ? [b.text.text] : b.type === "context" ? b.elements.map((e) => e.text) : []))].join("\n");

describe("webhook URLs", () => {
  it("accepts only Slack's own webhook addresses", () => {
    expect(isWebhookUrl("https://hooks.slack.com/services/T0123ABC/B0456DEF/abcdEFGH1234ijkl5678mnop")).toBe(true);
    expect(isWebhookUrl("http://hooks.slack.com/services/T0123ABC/B0456DEF/abcd")).toBe(false);
    expect(isWebhookUrl("https://hooks.slack.com.evil.test/services/T1/B1/x")).toBe(false);
    expect(isWebhookUrl("https://evil.test/?u=https://hooks.slack.com/services/T1/B1/x")).toBe(false);
    expect(isWebhookUrl("https://hooks.slack.com/services/T1/B1/x/../../admin")).toBe(false);
  });

  it("takes a local receiver only when asked to (development)", () => {
    expect(isWebhookUrl("http://127.0.0.1:4599/slack")).toBe(false);
    expect(isWebhookUrl("http://127.0.0.1:4599/slack", true)).toBe(true);
    expect(isWebhookUrl("http://10.0.0.5:4599/slack", true)).toBe(false);
  });
});

describe("messages", () => {
  it("can't be used to ping the channel or forge links", () => {
    expect(escape("<!channel> & <https://x.test|click>")).toBe("&lt;!channel&gt; &amp; &lt;https://x.test|click&gt;");
    const p = alertsMessage("it", {
      org: "Acme <!here>",
      appUrl: APP,
      alerts: [{ title: "<!channel> rinnova", message: "a < b", severity: "WARNING" }],
    });
    expect(allText(p)).not.toMatch(/<!(channel|here)>/);
  });

  it("spells out at most ten alerts, the most serious first, and counts the rest", () => {
    const alerts = Array.from({ length: 13 }, (_, i) => ({ title: `A${i}`, message: "x", severity: i === 12 ? ("CRITICAL" as const) : ("INFO" as const) }));
    const p = alertsMessage("en", { org: "Acme", appUrl: APP, alerts });
    const sections = p.blocks.filter((b) => b.type === "section");
    expect(sections).toHaveLength(1 + MAX_ALERTS);
    expect(allText(p)).toContain(":red_circle: *A12*");
    expect(p.text).toBe("13 new alerts for Acme");
    expect(allText(p)).toContain("…and 3 more");
    expect(allText(p)).toContain(`<${APP}/alerts|Open the alerts>`);
  });

  it("writes every message in both languages, with nothing left unfilled", () => {
    const report = {
      period: "2026-10",
      orgName: "Acme",
      currency: "EUR",
      total: 6101.55,
      previous: 5030,
      change: 0.213,
      trend: [
        { month: "2026-09", subscriptions: 1000, expenses: 4030 },
        { month: "2026-10", subscriptions: 2471, expenses: 3630.55 },
      ],
    } as MonthlyReport;
    const digest = {
      monthly: 2781,
      renewals: [{ id: "s1", name: "Slack", amount: 125, currency: "EUR", date: new Date("2026-12-03T00:00:00Z") }],
      renewalsTotal: 125,
      pendingReview: 2,
      health: { score: 82, grade: "B", issues: [] },
    };
    for (const locale of ["it", "en"] as const) {
      const payloads = [
        welcomeMessage(locale, { org: "Acme", appUrl: APP, openAlerts: 3 }),
        testMessage(locale, { org: "Acme" }),
        alertsMessage(locale, { org: "Acme", appUrl: APP, alerts: [{ title: "T", message: "M", severity: "INFO" }] }),
        digestMessage(locale, { org: "Acme", appUrl: APP, digest, currency: "EUR" }),
        reportMessage(locale, { appUrl: APP, report }),
      ];
      for (const p of payloads) {
        expect(p.text.length).toBeGreaterThan(5);
        expect(allText(p)).not.toMatch(/\{[a-z]+\}/i);
      }
    }
  });

  it("puts the month, the total and the change in the report post", () => {
    const report = {
      period: "2026-10",
      orgName: "Acme",
      currency: "EUR",
      total: 6101.55,
      previous: 5030,
      change: 0.213,
      trend: [
        { month: "2026-09", subscriptions: 1000, expenses: 4030 },
        { month: "2026-10", subscriptions: 2471, expenses: 3630.55 },
      ],
    } as MonthlyReport;
    const p = reportMessage("it", { appUrl: APP, report });
    expect(p.text).toBe("Il resoconto di ottobre 2026 è pronto (Acme)");
    expect(allText(p)).toContain("+21%");
    expect(allText(p)).toContain(`<${APP}/reports|Scarica il PDF>`);
  });

  it("links each renewal of the week to its subscription", () => {
    const p = digestMessage("it", {
      org: "Acme",
      appUrl: APP,
      currency: "EUR",
      digest: {
        monthly: 100,
        renewals: [{ id: "s1", name: "Slack", amount: 125, currency: "EUR", date: new Date("2026-12-03T00:00:00Z") }],
        renewalsTotal: 125,
        pendingReview: 0,
        health: { score: 90, grade: "A", issues: [] },
      },
    });
    expect(allText(p)).toContain(`<${APP}/subscriptions/s1|Slack>`);
    expect(allText(p)).not.toContain("rilevatore");
  });
});
