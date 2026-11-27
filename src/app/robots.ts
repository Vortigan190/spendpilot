import type { MetadataRoute } from "next";
import { env } from "@/server/lib/env";

const APP_ROUTES = [
  "/dashboard",
  "/subscriptions",
  "/expenses",
  "/suppliers",
  "/contracts",
  "/budgets",
  "/forecast",
  "/calendar",
  "/renewals",
  "/requests",
  "/assistant",
  "/invoices",
  "/reports",
  "/scanner",
  "/team",
  "/health",
  "/alerts",
  "/settings",
  "/onboarding",
  "/choose-plan",
  "/invite/",
  "/api/",
];

export default function robots(): MetadataRoute.Robots {
  const base = env.NEXT_PUBLIC_APP_URL;
  return {
    rules: { userAgent: "*", allow: "/", disallow: APP_ROUTES },
    sitemap: `${base}/sitemap.xml`,
  };
}
