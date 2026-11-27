import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

// Optimistic gate only. The real check (member lookup, roles) happens in
// requireMember() and in every tRPC procedure.

const APP_PATHS = [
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
  "/scanner",
  "/team",
  "/health",
  "/alerts",
  "/invoices",
  "/reports",
  "/settings",
  "/onboarding",
  "/choose-plan",
];

const isAppRoute = createRouteMatcher(APP_PATHS.map((p) => `${p}(.*)`));

// CLERK: runs on every request (auth() needs it, API routes included) and
// sends signed-out visitors of app pages to OUR sign-in page (without these
// URLs Clerk falls back to its hosted Account Portal).
const withClerk = clerkMiddleware(
  async (auth, req) => {
    if (isAppRoute(req)) await auth.protect();
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

// DEMO: no cookie on an app page → sign-in.
function demo(request: NextRequest) {
  if (isAppRoute(request) && !request.cookies.has("sp_session")) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export function proxy(request: NextRequest, event: NextFetchEvent) {
  return process.env.AUTH_MODE === "clerk" ? withClerk(request, event) : demo(request);
}

export const config = {
  matcher: [
    // Everything except Next internals and static files…
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // …and always API routes.
    "/(api|trpc)(.*)",
  ],
};
