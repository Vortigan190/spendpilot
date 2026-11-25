import { describe, expect, it } from "vitest";
import { scrubUrl } from "@/lib/sentry-options";
import { slugify, uniqueSlug } from "@/server/onboarding/slug";

describe("slugify", () => {
  it("makes a url-safe slug from a company name", () => {
    expect(slugify("Acme Corp, Inc.")).toBe("acme-corp-inc");
    expect(slugify("  Café Ünïcode  ")).toBe("cafe-unicode");
    expect(slugify("!!!")).toBe("team");
  });

  it("caps the length without a trailing dash", () => {
    const s = slugify("a".repeat(39) + " bcd");
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("uniqueSlug", () => {
  it("adds a number when the slug is taken", () => {
    expect(uniqueSlug("acme", new Set())).toBe("acme");
    expect(uniqueSlug("acme", new Set(["acme", "acme-2"]))).toBe("acme-3");
  });
});

describe("scrubUrl", () => {
  it("removes invite tokens before errors are reported", () => {
    expect(scrubUrl("https://app.test/invite/abc123SECRET?x=1")).toBe("https://app.test/invite/[token]?x=1");
    expect(scrubUrl("https://app.test/dashboard")).toBe("https://app.test/dashboard");
    expect(scrubUrl(undefined)).toBeUndefined();
  });
});
