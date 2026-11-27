// The four parts of the product, each next to a small picture of it built from
// the app's own pieces (stamps, bars, ledger rows). The figures are a sample.
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { getFormat } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./sections";

type T = Awaited<ReturnType<typeof getTranslations>>;
type F = Awaited<ReturnType<typeof getFormat>>;

const STAMP = {
  ok: "bg-success/10 text-success",
  warn: "bg-warning/15 text-amber-800 dark:text-warning",
  bad: "bg-danger/10 text-danger",
  info: "bg-accent text-accent-foreground",
} as const;

function Sheet({ title, sample, children, className }: { title: string; sample: string; children: React.ReactNode; className?: string }) {
  return (
    <figure className={cn("panel relative overflow-hidden shadow-raised", className)} aria-label={`${title} (${sample})`}>
      <figcaption className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2.5">
        <span className="eyebrow text-[10px]">{title}</span>
        <span className="eyebrow text-[9.5px] text-muted-foreground">{sample}</span>
      </figcaption>
      {children}
    </figure>
  );
}

function Monogram({ name, color }: { name: string; color: string }) {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white" style={{ background: color }}>
      {name.charAt(0)}
    </span>
  );
}

function SubscriptionsMock({ t, f }: { t: T; f: F }) {
  const rows = [
    { name: "Slack", who: "Sam P.", amount: 125, stamp: "mockActive", tone: "ok", color: "#4a154b" },
    { name: "Microsoft Teams", who: "Taylor K.", amount: 60, stamp: "mockDuplicate", tone: "warn", color: "#4b53bc" },
    { name: "ChatGPT Team", who: "Jordan L.", amount: 60, stamp: "mockTrial", tone: "info", color: "#0f1a2e" },
    { name: "LastPass", who: "—", amount: 4, stamp: "mockNoOwner", tone: "bad", color: "#c93a2e" },
  ] as const;
  return (
    <Sheet title={t("mockSubs")} sample={t("mockSample")}>
      <ul className="divide-y text-sm">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-3 px-4 py-3">
            <Monogram name={r.name} color={r.color} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{r.name}</span>
              <span className="block text-xs text-muted-foreground">{r.who}</span>
            </span>
            <span className={cn("stamp max-sm:hidden", STAMP[r.tone])}>{t(r.stamp)}</span>
            <span className="num w-16 text-right font-medium">{f.money(r.amount, "EUR", { cents: true })}</span>
          </li>
        ))}
      </ul>
      <p className="border-t bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground">{t("mockSubsFoot", { amount: f.money(4847, "EUR") })}</p>
    </Sheet>
  );
}

function ExpensesMock({ t, f }: { t: T; f: F }) {
  const rows = [
    { day: "01", what: "mockRent", who: "Immobiliare Verdi", amount: 2400, stamp: "mockPaid", tone: "ok" },
    { day: "09", what: "mockAccountant", who: "Studio Bianchi", amount: 1220, stamp: "mockInvoiced", tone: "info" },
    { day: "14", what: "mockPower", who: "Enel Energia", amount: 318, stamp: "mockOverdue", tone: "bad" },
    { day: "22", what: "mockTrain", who: "Trenitalia", amount: 186, stamp: "mockPaid", tone: "ok" },
  ] as const;
  return (
    <Sheet title={t("mockExpenses")} sample={t("mockSample")}>
      <ul className="divide-y text-sm">
        {rows.map((r) => (
          <li key={r.what} className="flex items-center gap-3 px-4 py-3">
            <span className="figure w-7 shrink-0 text-lg text-muted-foreground">{r.day}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t(r.what)}</span>
              <span className="block truncate text-xs text-muted-foreground">{r.who}</span>
            </span>
            <span className={cn("stamp max-sm:hidden", STAMP[r.tone])}>{t(r.stamp)}</span>
            <span className="num w-20 text-right font-medium">{f.money(r.amount, "EUR", { cents: true })}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function BudgetsMock({ t, f }: { t: T; f: F }) {
  const budgets = [
    { name: t("mockMarketing"), spent: 2460, limit: 3000, tone: "warn", label: t("mockNear"), bar: "bg-warning" },
    { name: t("mockTotal"), spent: 8059, limit: 12000, tone: "ok", label: t("mockOnTrack"), bar: "bg-primary" },
  ] as const;
  // Scheduled + estimated spend for the next six months, as shares of the tallest bar.
  const months = [
    { scheduled: 0.86, estimate: 0 },
    { scheduled: 0.98, estimate: 0 },
    { scheduled: 0.72, estimate: 0.08 },
    { scheduled: 0.6, estimate: 0.08 },
    { scheduled: 0.6, estimate: 0.08 },
    { scheduled: 0.62, estimate: 0.08 },
  ];
  return (
    <Sheet title={t("mockBudgets")} sample={t("mockSample")}>
      <ul className="space-y-4 px-4 py-4 text-sm">
        {budgets.map((b) => (
          <li key={b.name}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="flex items-center gap-2">
                <span className="font-medium">{b.name}</span>
                <span className={cn("stamp", STAMP[b.tone])}>{b.label}</span>
              </span>
              <span className="num text-xs text-muted-foreground">
                {f.money(b.spent, "EUR")} / {f.money(b.limit, "EUR")}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", b.bar)} style={{ width: `${Math.round((b.spent / b.limit) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="eyebrow text-[10px] text-muted-foreground">{t("mockForecast")}</span>
          <span className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-[2px] bg-chart-1" /> {t("mockForecastNote")}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-[2px] bg-forecast/60" /> {t("mockEstimate")}
            </span>
          </span>
        </div>
        <div aria-hidden className="mt-3 flex h-20 items-end gap-2">
          {months.map((m, i) => (
            <div key={i} className="flex h-full flex-1 flex-col justify-end gap-0.5">
              {m.estimate > 0 && <div className="rounded-t-[3px] bg-forecast/60" style={{ height: `${m.estimate * 100}%` }} />}
              <div className={cn("bg-chart-1", m.estimate > 0 ? "" : "rounded-t-[3px]")} style={{ height: `${m.scheduled * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function DeadlinesMock({ t, f }: { t: T; f: F }) {
  const days = [
    { day: "01", name: "AWS", kind: t("mockRenewal"), amount: 340, dot: "bg-chart-1" },
    { day: "05", name: "HubSpot", kind: t("mockNotice"), amount: null, dot: "bg-danger" },
    { day: "12", name: "Adobe Creative Cloud", kind: t("mockRenewal"), amount: 89.99, dot: "bg-chart-1" },
  ];
  return (
    <Sheet title={t("mockCalendar")} sample={t("mockSample")}>
      <ul className="divide-y text-sm">
        {days.map((d) => (
          <li key={d.day} className="flex items-center gap-3 px-4 py-3">
            <span className="figure w-7 shrink-0 text-lg">{d.day}</span>
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", d.dot)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{d.name}</span>
              <span className="block text-xs text-muted-foreground">{d.kind}</span>
            </span>
            {d.amount !== null && <span className="num font-medium">{f.money(d.amount, "EUR", { cents: true })}</span>}
          </li>
        ))}
      </ul>
      <div className="border-t bg-muted/50 px-4 py-3">
        <p className="eyebrow text-[10px] text-muted-foreground">{t("mockRequest")}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            <span className="block font-medium">{t("mockRequestTitle")}</span>
            <span className="block text-xs text-muted-foreground">{t("mockRequestBy", { amount: f.money(45, "EUR") })}</span>
          </p>
          <p aria-hidden className="flex gap-2 text-xs font-medium">
            <span className="rounded-md border bg-card px-2.5 py-1.5">{t("mockReject")}</span>
            <span className="rounded-md bg-primary px-2.5 py-1.5 text-primary-foreground">{t("mockApprove")}</span>
          </p>
        </div>
      </div>
    </Sheet>
  );
}

const PILLARS = ["p1", "p2", "p3", "p4"] as const;

export async function Pillars() {
  const [t, f] = await Promise.all([getTranslations("marketing"), getFormat()]);
  const mock = { p1: SubscriptionsMock, p2: ExpensesMock, p3: BudgetsMock, p4: DeadlinesMock };
  return (
    <section id="product" className="mx-auto max-w-6xl scroll-mt-20 overflow-x-clip px-4 py-20 md:px-8 md:py-24">
      <SectionHeading eyebrow={t("pillarsEyebrow")} title={t("pillarsTitle")} intro={t("pillarsIntro")} />
      <div className="mt-14 space-y-16 md:space-y-24">
        {PILLARS.map((key, i) => {
          const Mock = mock[key];
          return (
            <article key={key} className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-16">
              <div className={cn("min-w-0", i % 2 === 1 && "lg:order-2")}>
                <h3 className="font-display text-2xl leading-tight font-medium tracking-[-0.01em] text-balance sm:text-3xl">{t(`${key}Title`)}</h3>
                <p className="mt-3 text-pretty text-muted-foreground">{t(`${key}Body`)}</p>
                <ul className="mt-5 space-y-2.5 text-sm">
                  {(["a", "b", "c"] as const).map((n) => (
                    <li key={n} className="flex gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      {t(`${key}${n}`)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="relative min-w-0">
                <div aria-hidden className="guilloche-field pointer-events-none absolute -inset-3 rounded-2xl text-primary/[0.09] md:-inset-6" />
                <Mock t={t} f={f} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
