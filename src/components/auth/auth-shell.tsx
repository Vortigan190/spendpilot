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
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-ink-foreground lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="guilloche-field pointer-events-none absolute inset-0 text-brass/[0.09]" />
        <div aria-hidden className="guilloche-rosette pointer-events-none absolute -right-48 -bottom-48 size-[40rem] text-brass/25" />
        <Link href="/" className="relative self-start rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brass">
          <Logo tone="ink" className="text-lg" />
        </Link>
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-[1.1] font-medium tracking-[-0.015em] text-balance xl:text-5xl">{t("asideTitle")}</p>
          <ul className="mt-8 space-y-3 text-sm text-ink-muted">
            {POINTS.map((key) => (
              <li key={key} className="flex gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-brass" aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col items-center justify-center gap-8 px-4 py-12 sm:py-16">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden">
          <Logo className="text-lg" />
        </Link>
        {children}
      </div>
    </main>
  );
}
