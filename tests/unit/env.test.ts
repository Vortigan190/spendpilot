import { afterEach, describe, expect, it, vi } from "vitest";

// env.ts reads process.env once at import, so each case re-imports it.
async function loadEnv(vars: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  return import("@/server/lib/env");
}

afterEach(() => vi.unstubAllEnvs());

describe("assertDemoAuthAllowed", () => {
  it("allows demo sign-in in development", async () => {
    const { assertDemoAuthAllowed } = await loadEnv({ NODE_ENV: "development", AUTH_MODE: "demo" });
    expect(() => assertDemoAuthAllowed()).not.toThrow();
  });

  it("refuses demo sign-in in production unless explicitly allowed", async () => {
    const off = await loadEnv({ NODE_ENV: "production", AUTH_MODE: "demo", AUTH_SECRET: "x", ALLOW_DEMO_IN_PRODUCTION: "false" });
    expect(() => off.assertDemoAuthAllowed()).toThrow(/off in production/);
    const on = await loadEnv({ NODE_ENV: "production", AUTH_MODE: "demo", AUTH_SECRET: "x", ALLOW_DEMO_IN_PRODUCTION: "true" });
    expect(() => on.assertDemoAuthAllowed()).not.toThrow();
  });

  it("is never available once real auth is on", async () => {
    const { assertDemoAuthAllowed } = await loadEnv({ NODE_ENV: "development", AUTH_MODE: "clerk" });
    expect(() => assertDemoAuthAllowed()).toThrow(/disabled/);
  });
});

describe("authSecret", () => {
  it("requires a real secret in production", async () => {
    const { authSecret } = await loadEnv({ NODE_ENV: "production", AUTH_MODE: "demo", AUTH_SECRET: "" });
    expect(() => authSecret()).toThrow(/AUTH_SECRET/);
  });
});
