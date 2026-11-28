import { describe, expect, it } from "vitest";
import { collectCandidates, looksLikeReceipt, MAX_MESSAGES_READ, messagesUrl, toRawEmail, type GraphMessage, type GraphPage } from "@/server/scanner/outlook-parse";

const message = (over: Partial<GraphMessage> = {}): GraphMessage => ({
  id: "m1",
  subject: "Your receipt from Figma",
  receivedDateTime: "2026-11-20T09:30:00Z",
  bodyPreview: "Thanks for your payment",
  body: { contentType: "text", content: "Total: 45.00 EUR. Next renewal on 20 December." },
  from: { emailAddress: { name: "Figma", address: "billing@figma.com" } },
  ...over,
});

describe("outlook mail", () => {
  it("keeps receipts in English and in Italian, and lets the rest go", () => {
    expect(looksLikeReceipt(message())).toBe(true);
    expect(looksLikeReceipt(message({ subject: "Fattura n. 12 di novembre", bodyPreview: "", body: null }))).toBe(true);
    expect(looksLikeReceipt(message({ subject: "Rinnovo del tuo abbonamento", bodyPreview: "", body: null }))).toBe(true);
    expect(looksLikeReceipt(message({ subject: "Pranzo giovedì?", bodyPreview: "Ci vediamo alle 13", body: { contentType: "text", content: "A dopo" } }))).toBe(false);
    // A word that only contains one of the keywords is not a match.
    expect(looksLikeReceipt(message({ subject: "Prepayments team offsite", bodyPreview: "", body: null }))).toBe(false);
  });

  it("finds the keyword in the body when subject and preview say nothing", () => {
    expect(looksLikeReceipt(message({ subject: "Figma", bodyPreview: "Hello", body: { contentType: "text", content: "Amount charged for your subscription: 45 EUR" } }))).toBe(true);
  });

  it("turns a Graph message into the email the detector reads", () => {
    expect(toRawEmail(message())).toEqual({
      id: "m1",
      from: "Figma <billing@figma.com>",
      subject: "Your receipt from Figma",
      date: new Date("2026-11-20T09:30:00Z"),
      body: "Total: 45.00 EUR. Next renewal on 20 December.",
    });
    expect(toRawEmail(message({ from: { emailAddress: { address: "noreply@aws.com" } }, subject: null })).from).toBe("noreply@aws.com");
    expect(toRawEmail(message({ from: null })).from).toBe("");
  });

  it("strips the tags when Graph sends HTML anyway", () => {
    const html = "<html><style>p{color:red}</style><p>Totale: 12,00 &amp; IVA</p><div>Grazie</div></html>";
    expect(toRawEmail(message({ body: { contentType: "html", content: html } })).body).toBe("Totale: 12,00 & IVA\nGrazie");
  });

  it("asks for mail since the given day, newest first", () => {
    const url = new URL(messagesUrl(new Date("2026-08-30T00:00:00Z")));
    expect(url.origin + url.pathname).toBe("https://graph.microsoft.com/v1.0/me/messages");
    expect(url.searchParams.get("$filter")).toBe("receivedDateTime ge 2026-08-30T00:00:00.000Z");
    expect(url.searchParams.get("$orderby")).toBe("receivedDateTime desc");
  });

  it("walks the pages and stops as soon as it has enough receipts", async () => {
    const pages: Record<string, GraphPage> = {
      first: { value: [message({ id: "a" }), message({ id: "b", subject: "Lunch?", bodyPreview: "", body: null })], "@odata.nextLink": "second" },
      second: { value: [message({ id: "c" }), message({ id: "d" })], "@odata.nextLink": "third" },
      third: { value: [message({ id: "e" })] },
    };
    const asked: string[] = [];
    const fetchPage = async (url: string) => {
      asked.push(url);
      return pages[asked.length === 1 ? "first" : url];
    };
    const found = await collectCandidates(fetchPage, new Date("2026-08-30T00:00:00Z"), 2);
    expect(found.map((m) => m.id)).toEqual(["a", "c"]);
    expect(asked).toHaveLength(2);
  });

  it("gives up after a fixed number of messages when none is a receipt", async () => {
    let calls = 0;
    const noise: GraphPage = { value: Array.from({ length: 50 }, (_, i) => message({ id: `n${i}`, subject: "Hello", bodyPreview: "", body: null })), "@odata.nextLink": "next" };
    const found = await collectCandidates(
      async () => {
        calls += 1;
        return noise;
      },
      new Date("2026-08-30T00:00:00Z"),
      10,
    );
    expect(found).toEqual([]);
    expect(calls).toBe(MAX_MESSAGES_READ / 50);
  });
});
