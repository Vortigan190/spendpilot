import { describe, expect, it } from "vitest";
import { decrypt, devKey, encrypt } from "@/server/lib/encryption";
import { filterKnown, groupDetections } from "@/server/scanner/group";
import type { Detection } from "@/server/scanner/types";

const det = (over: Partial<Detection>): Detection => ({
  serviceName: "Zapier",
  amount: 10,
  currency: "USD",
  billingCycle: "MONTHLY",
  nextRenewal: null,
  accountEmail: null,
  cancellationUrl: null,
  confidence: 0.6,
  emailId: "e",
  emailDate: new Date(2026, 9, 1),
  ...over,
});

describe("groupDetections", () => {
  it("keeps the latest email per service and the best confidence", () => {
    const grouped = groupDetections([
      det({ amount: 29.99, emailDate: new Date(2026, 9, 1), confidence: 0.9 }),
      det({ amount: 49.99, emailDate: new Date(2026, 10, 1), confidence: 0.7 }),
      det({ serviceName: "Typeform", amount: 708 }),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped.find((g) => g.serviceName === "Zapier")).toMatchObject({ amount: 49.99, confidence: 0.9 });
  });

  it("treats plan suffixes as the same service", () => {
    expect(groupDetections([det({ serviceName: "Slack" }), det({ serviceName: "Slack Pro" })])).toHaveLength(1);
  });
});

describe("filterKnown", () => {
  it("drops services already tracked or rejected", () => {
    const left = filterKnown([det({ serviceName: "Slack" }), det({ serviceName: "Webflow" })], ["slack", "Notion"]);
    expect(left.map((d) => d.serviceName)).toEqual(["Webflow"]);
  });
});

describe("token encryption", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encrypt("ya29.secret-token", devKey());
    const b = encrypt("ya29.secret-token", devKey());
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret");
    expect(decrypt(a, devKey())).toBe("ya29.secret-token");
  });

  it("rejects tampered ciphertext", () => {
    const parts = encrypt("token", devKey()).split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decrypt(parts.join("."), devKey())).toThrow();
  });
});
