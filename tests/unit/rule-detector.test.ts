import { describe, expect, it } from "vitest";
import { demoInbox } from "@/server/scanner/demo-inbox";
import {
  detectByRules,
  extractAmount,
  extractCycle,
  identifyService,
  senderDomain,
} from "@/server/scanner/rule-detector";
import type { RawEmail } from "@/server/scanner/types";

const NOW = new Date(2026, 10, 25);
const inbox = demoInbox(NOW);
const byId = (id: string) => inbox.find((e) => e.id === id)!;

const email = (over: Partial<RawEmail>): RawEmail => ({
  id: "x",
  from: "Acme <billing@acme.test>",
  subject: "Your receipt",
  date: NOW,
  body: "",
  ...over,
});

describe("helpers", () => {
  it("reduces the sender to its registrable domain", () => {
    expect(senderDomain("Notion <team@mail.notion.so>")).toBe("notion.so");
  });

  it("prefers the amount on the total line", () => {
    expect(extractAmount("Subtotal $10.00\nTax $2.00\nTotal: $12.00")).toEqual({ amount: 12, currency: "USD" });
    expect(extractAmount("Amount due: 1,250.00 EUR")).toEqual({ amount: 1250, currency: "EUR" });
  });

  it("reads the billing cycle", () => {
    expect(extractCycle("billed yearly")).toBe("ANNUAL");
    expect(extractCycle("$49 per month")).toBe("MONTHLY");
    expect(extractCycle("one-off payment")).toBeNull();
  });

  it("names the product a shared domain refers to", () => {
    const e = email({ from: "Atlassian <noreply@atlassian.com>", body: "Your Confluence Standard invoice" });
    expect(identifyService(e)).toEqual({ name: "Confluence", known: true });
  });
});

describe("detectByRules on the demo inbox", () => {
  it("extracts a full receipt", () => {
    const d = detectByRules(byId("demo-zapier-2"))!;
    expect(d).toMatchObject({
      serviceName: "Zapier",
      amount: 49.99,
      currency: "USD",
      billingCycle: "MONTHLY",
      accountEmail: "alex@acme.test",
      cancellationUrl: "https://zapier.com/app/settings/billing",
    });
    expect(d.nextRenewal).toBeInstanceOf(Date);
    expect(d.confidence).toBeGreaterThan(0.5);
  });

  it("reads annual plans", () => {
    expect(detectByRules(byId("demo-typeform-1"))).toMatchObject({ amount: 708, billingCycle: "ANNUAL" });
  });

  it("gives catalog vendors higher confidence", () => {
    const known = detectByRules(byId("demo-slack-1"))!;
    const unknown = detectByRules(byId("demo-webflow-1"))!;
    expect(known.confidence).toBeGreaterThan(unknown.confidence);
  });

  it("ignores newsletters, shipments and personal mail", () => {
    for (const id of ["demo-newsletter-1", "demo-amazon-1", "demo-personal-1"]) {
      expect(detectByRules(byId(id))).toBeNull();
    }
  });

  it("needs an amount and a billing cycle", () => {
    expect(detectByRules(email({ body: "Thanks for your payment." }))).toBeNull();
    expect(detectByRules(email({ body: "Total: $10.00" }))).toBeNull();
  });
});
