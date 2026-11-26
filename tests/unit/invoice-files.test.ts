import { describe, expect, it } from "vitest";
import { matchSubscription, safeFileName, sniffInvoiceType } from "@/server/invoices/files";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("sniffInvoiceType", () => {
  it("recognizes PDF and images from their first bytes", () => {
    expect(sniffInvoiceType(ascii("%PDF-1.7\n…"))).toBe("application/pdf");
    expect(sniffInvoiceType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(sniffInvoiceType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffInvoiceType(ascii("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("image/webp");
  });

  it("refuses anything that could run in a browser, whatever its name", () => {
    expect(sniffInvoiceType(ascii("<!doctype html><script>alert(1)</script>"))).toBeNull();
    expect(sniffInvoiceType(ascii("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffInvoiceType(ascii("MZ\u0090\u0000"))).toBeNull(); // .exe
    expect(sniffInvoiceType(new Uint8Array())).toBeNull();
  });
});

describe("safeFileName", () => {
  it("drops folders and odd characters and uses the real extension", () => {
    expect(safeFileName("../../etc/passwd", "application/pdf")).toBe("passwd.pdf");
    expect(safeFileName("C:\\Users\\me\\Fattura Ottobre (1).PDF", "application/pdf")).toBe("Fattura-Ottobre-1.pdf");
    expect(safeFileName("receipt.pdf.exe", "image/png")).toBe("receipt.pdf.png");
    expect(safeFileName("", "image/jpeg")).toBe("invoice.jpg");
  });

  it("keeps names short", () => {
    expect(safeFileName(`${"a".repeat(300)}.pdf`, "application/pdf")).toHaveLength(84);
  });
});

describe("matchSubscription", () => {
  const subs = [
    { id: "slack", name: "Slack", vendor: "Slack Technologies" },
    { id: "gws", name: "Google Workspace", vendor: "Google" },
    { id: "gcloud", name: "Google Cloud", vendor: "Google" },
    { id: "figma", name: "Figma", vendor: null },
  ];

  it("links an invoice to the subscription its vendor names", () => {
    expect(matchSubscription("Slack Technologies, LLC", subs)?.id).toBe("slack");
    expect(matchSubscription("FIGMA, INC.", subs)?.id).toBe("figma");
    expect(matchSubscription("Google Workspace", subs)?.id).toBe("gws");
  });

  it("links nothing when it's ambiguous or unknown", () => {
    expect(matchSubscription("Google LLC", subs)).toBeNull(); // two Google subscriptions
    expect(matchSubscription("Notion Labs", subs)).toBeNull();
    expect(matchSubscription("", subs)).toBeNull();
    expect(matchSubscription(null, subs)).toBeNull();
  });
});
