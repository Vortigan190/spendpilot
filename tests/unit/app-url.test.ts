import { describe, expect, it } from "vitest";
import { resolveAppUrl } from "@/server/lib/app-url";

describe("resolveAppUrl", () => {
  it("uses an explicit address first, without a trailing slash", () => {
    expect(resolveAppUrl({ NEXT_PUBLIC_APP_URL: "https://spendpilot.app/", VERCEL_ENV: "production" })).toBe(
      "https://spendpilot.app",
    );
  });

  it("uses the production domain on Vercel production", () => {
    expect(
      resolveAppUrl({
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "spendpilot.vercel.app",
        VERCEL_URL: "spendpilot-abc123.vercel.app",
      }),
    ).toBe("https://spendpilot.vercel.app");
  });

  it("points a preview back at its own branch URL", () => {
    expect(
      resolveAppUrl({
        VERCEL_ENV: "preview",
        VERCEL_PROJECT_PRODUCTION_URL: "spendpilot.vercel.app",
        VERCEL_BRANCH_URL: "spendpilot-git-feature-vort.vercel.app",
        VERCEL_URL: "spendpilot-abc123.vercel.app",
      }),
    ).toBe("https://spendpilot-git-feature-vort.vercel.app");
  });

  it("falls back to localhost outside Vercel", () => {
    expect(resolveAppUrl({})).toBe("http://localhost:3000");
    expect(resolveAppUrl({ NEXT_PUBLIC_APP_URL: "  " })).toBe("http://localhost:3000");
  });
});
