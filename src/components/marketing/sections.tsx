import { Bell, HeartPulse, Inbox, LayoutDashboard, Scissors, Users } from "lucide-react";

export function SectionHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="num text-xs tracking-[0.16em] text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">{title}</h2>
      {intro && <p className="mt-4 text-lg text-pretty text-muted-foreground">{intro}</p>}
    </div>
  );
}

const STATS = [
  { value: "44", label: "SaaS tools used by the average team of 20" },
  { value: "29%", label: "of software spend goes to subscriptions nobody uses" },
  { value: "73%", label: "of small businesses hit the tool trap after 15 employees" },
];

export function Problem() {
  return (
    <section className="border-y bg-card">
      <div className="mx-auto max-w-6xl px-4 py-20 md:px-8">
        <SectionHeading
          eyebrow="The problem"
          title="Your SaaS spending is a black hole"
          intro="Nobody tracks it because nobody owns it. Tools get bought on whoever's card was closest, trials convert silently, and by the time you notice you're paying for three project management tools and two video apps."
        />
        <dl className="mt-12 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
          {STATS.map((s) => (
            <div key={s.label} className="bg-card p-6">
              <dt className="sr-only">{s.label}</dt>
              <dd className="num text-4xl font-semibold tracking-tight">{s.value}</dd>
              <dd className="mt-2 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: "Connect your email",
    time: "2 minutes",
    body: "SpendPilot reads receipts and payment confirmations to find every subscription you pay for. Email content is never stored.",
  },
  {
    title: "See the full picture",
    time: "Instant",
    body: "Every tool in one list with its cost, renewal date and owner, and the monthly total at the top.",
  },
  {
    title: "Cut the waste",
    time: "Ongoing",
    body: "The health score flags duplicates, unowned tools and renewals nobody looked at. Each one comes with its cancel link.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 md:px-8">
      <SectionHeading eyebrow="How it works" title="From inbox to total in three steps" />
      <ol className="mt-12 grid gap-8 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative border-t-2 border-foreground pt-6">
            <div className="flex items-baseline justify-between">
              <span className="num text-sm font-medium">Step {i + 1}</span>
              <span className="num text-xs text-muted-foreground">{s.time}</span>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-tight">{s.title}</h3>
            <p className="mt-2 text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FEATURES = [
  { icon: Inbox, title: "Email scanner", body: "Finds the subscriptions you forgot about, straight from Gmail or Outlook receipts." },
  { icon: LayoutDashboard, title: "Spend dashboard", body: "Monthly and yearly total, six-month trend and the split by category." },
  { icon: Bell, title: "Renewal alerts", body: "An email 7 days and 1 day before each renewal. One digest a day at most." },
  { icon: Users, title: "Team ownership", body: "Who bought it, who uses it, and who can cancel it." },
  { icon: HeartPulse, title: "Health score", body: "Duplicates, unowned tools and price jumps, scored from 0 to 100." },
  { icon: Scissors, title: "Cancel links", body: "The direct cancellation page for every tool, saved next to it." },
];

export function Features() {
  return (
    <section className="border-y bg-card">
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-8">
        <SectionHeading eyebrow="What you get" title="Everything a 20-person team needs, nothing a procurement team does" />
        <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <span className="inline-flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
