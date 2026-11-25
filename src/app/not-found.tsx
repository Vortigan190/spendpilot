import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <Link href="/" className="mb-10">
        <Logo />
      </Link>
      <p className="num text-sm text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">This page isn&apos;t on the receipt</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        The link may be old, or the subscription was archived. Everything you track is still in your dashboard.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/dashboard" className={buttonVariants()}>
          Go to the dashboard
        </Link>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Homepage
        </Link>
      </div>
    </main>
  );
}
