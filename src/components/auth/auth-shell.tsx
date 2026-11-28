import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { Logo } from "@/components/layout/logo";

const POINTS = ["aside1", "aside2", "aside3"] as const;

/**
 * Frame for sign-in and sign-up, with Clerk's forms or the demo ones. On wide
 * screens the form sits next to an ink panel that says what SpendPilot is; on
 * a phone only the logo and the form remain.
 */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth");
  return (
    <main className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="bg-night relative hidden overflow-hidden border-r-[3px] border-line p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="gridlines pointer-events-none absolute inset-0" />
        <Link href="/" className="relative self-start rounded-md outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white">
          <Logo tone="ink" />
        </Link>
        <div className="relative max-w-lg">
          <p className="display text-6xl xl:text-7xl">{t("asideTitle")}</p>
          <ul className="mt-9 space-y-3.5 text-[1.0625rem] text-ink-muted">
            {POINTS.map((key) => (
              <li key={key} className="flex gap-3">
                <Check className="mt-1 size-4 shrink-0 text-sun" strokeWidth={3} aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="dots flex min-w-0 flex-col items-center justify-center gap-8 px-4 py-12 sm:py-16">
        <Link href="/" className="rounded-md outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring lg:hidden">
          <Logo />
        </Link>
        {children}
      </div>
    </main>
  );
}
