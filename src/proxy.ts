import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no cookie → sign-in. The real check (signature +
// member lookup) happens in requireMember() and in every tRPC procedure.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("sp_session")) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/subscriptions/:path*",
    "/scanner/:path*",
    "/team/:path*",
    "/health/:path*",
    "/alerts/:path*",
    "/invoices/:path*",
    "/reports/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
  ],
};
