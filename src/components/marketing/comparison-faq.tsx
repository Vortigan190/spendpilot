import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SectionHeading } from "./sections";

type Cell = true | false | string;

const COLUMNS = ["SpendPilot", "Spreadsheet", "Ramp / Brex", "Zylo / Vertice"];
const ROWS: { label: string; cells: Cell[] }[] = [
  { label: "Price", cells: ["$9-29/mo", "Free", "$12-15/user", "$2,500+/mo"] },
  { label: "Setup time", cells: ["2 min", "Hours", "Days", "Weeks"] },
  { label: "Finds subscriptions for you", cells: [true, false, "Card only", true] },
  { label: "Team ownership", cells: [true, "Manual", true, true] },
  { label: "Works with your current card", cells: [true, true, false, true] },
  { label: "Health score", cells: [true, false, false, true] },
  { label: "Cancel links", cells: [true, false, false, false] },
  { label: "Made for teams of 5-50", cells: [true, "Barely", "Overkill", "Way overkill"] },
];

function CellValue({ value }: { value: Cell }) {
  if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label="Yes" />;
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label="No" />;
  return <span>{value}</span>;
}

export function Comparison() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-8">
      <SectionHeading eyebrow="Compared" title="SpendPilot vs the alternatives" />
      <div className="mt-10 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-4 text-left font-medium text-muted-foreground">
                <span className="sr-only">Feature</span>
              </th>
              {COLUMNS.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={i === 0 ? "bg-accent p-4 text-center font-semibold text-accent-foreground" : "p-4 text-center font-medium"}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="p-4 text-left font-normal text-muted-foreground">
                  {r.label}
                </th>
                {r.cells.map((cell, i) => (
                  <td key={i} className={i === 0 ? "num bg-accent/50 p-4 text-center font-medium" : "num p-4 text-center"}>
                    <CellValue value={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Is my email data safe?",
    a: "SpendPilot only looks for receipts and payment confirmations. It keeps the subscription details it extracts and discards the rest; no email content is stored. Access tokens are encrypted at rest with AES-256.",
  },
  {
    q: "Do I need to switch my corporate card?",
    a: "No. SpendPilot works with any payment method, because it finds subscriptions from email receipts, not card transactions.",
  },
  {
    q: "What if the scanner misses a subscription?",
    a: "Add it by hand in a few seconds. The scanner catches most of them; you fill in the rest.",
  },
  {
    q: "Is there a free plan?",
    a: "No. Plans start at $9 a month for one person and $19 for a whole team, flat. Cancel any time from Billing: your plan stays on until the end of the period you paid for.",
  },
  {
    q: "How is this different from a spreadsheet?",
    a: "A spreadsheet doesn't scan your email, warn you before renewals or spot duplicates, and it's out of date the day you stop updating it. SpendPilot keeps itself current.",
  },
  {
    q: "What about Ramp or Brex?",
    a: "Those are corporate card programs that also track spend, so you have to move your company's payments onto them. SpendPilot sits on top of whatever you already use.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-y bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-24 md:px-8 lg:grid-cols-[1fr_1.6fr]">
        <SectionHeading eyebrow="FAQ" title="Questions teams ask before connecting their inbox" />
        <div className="divide-y border-y">
          {FAQ.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium outline-none focus-visible:text-primary [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="num text-lg text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-foreground px-6 py-16 text-center text-background sm:px-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_50%_120%,color-mix(in_oklab,var(--primary)_55%,transparent),transparent)]"
        />
        <h2 className="relative text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-5xl">
          Stop overpaying for SaaS you don&apos;t use
        </h2>
        <p className="relative mt-4 text-lg opacity-75">2 minutes to connect. 0 excuses left.</p>
        <Link href="/sign-up" className={buttonVariants({ size: "lg", className: "relative mt-8 h-11 px-5 text-base" })}>
          Get started <ArrowRight />
        </Link>
      </div>
    </section>
  );
}
