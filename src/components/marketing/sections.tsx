import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { BurnCounter, CutDemo, WasteCalculator } from "./live";
import { SAMPLE_MONTHLY } from "./sample";
import { bigButton, chip, inkButton, popCard, wrap } from "./styles";

/** The big title of a section. */
function Title({ children, className, as: Tag = "h2" }: { children: React.ReactNode; className?: string; as?: "h2" | "h3" }) {
  return <Tag className={cn("display", className)}>{children}</Tag>;
}

/** Night section: what the example company has spent since the page opened. */
export async function Counter() {
  const [t, f] = await Promise.all([getTranslations("landing"), getFormat()]);
  return (
    <section className="bg-night relative text-white">
      <div aria-hidden className="gridlines pointer-events-none absolute inset-0" />
      <div className={cn(wrap, "relative flex flex-col gap-6 py-20 md:py-28")}>
        <p>
          <span className={cn(chip, "border-white bg-white/10 text-sm text-white")}>{t("burnChip", { amount: f.money(SAMPLE_MONTHLY, "EUR") })}</span>
        </p>
        <Title className="max-w-[62.5rem] text-[clamp(2.25rem,5.4vw,5.25rem)]">{t("burnTitle")}</Title>
        <BurnCounter />
        <p className="max-w-[38.75rem] text-lg leading-normal text-ink-muted md:text-[1.3125rem]">
          {t("burnBody", { year: f.money(SAMPLE_MONTHLY * 12, "EUR") })}
        </p>
      </div>
    </section>
  );
}

/** Six sample subscriptions to cancel, with the yearly saving beside them. */
export async function CutSection() {
  const t = await getTranslations("landing");
  return (
    <section id="demo" className="dots scroll-mt-4 bg-paper text-ink">
      <div className={cn(wrap, "flex flex-wrap items-center gap-12 py-20 md:py-28")}>
        <CutDemo>
          <p>
            <span className={cn(chip, "bg-rose")}>{t("demoChip")}</span>
          </p>
          <Title className="text-[clamp(3rem,7vw,6.875rem)]">{t("demoTitle")}</Title>
          <p className="max-w-[28.75rem] text-xl leading-normal">{t("demoBody")}</p>
        </CutDemo>
      </div>
    </section>
  );
}

const PAIRS = [
  { n: 1, tone: "text-[#c73a06]" },
  { n: 2, tone: "text-[#c2186a]" },
  { n: 3, tone: "text-[#5b21d6]" },
  { n: 4, tone: "text-[#c73a06]" },
  { n: 5, tone: "text-[#c2186a]" },
] as const;

/** What it was like, struck through, next to what it is like now. */
export async function BeforeAfter() {
  const t = await getTranslations("landing");
  const size = "text-[clamp(1.875rem,4.3vw,4rem)]";
  return (
    <section className="bg-paper text-ink">
      <div className={cn(wrap, "flex flex-col gap-8 pt-6 pb-20 md:pb-28")}>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <p>
            <span className={cn(chip, "bg-sand")}>{t("before")}</span>
          </p>
          <p className="max-md:hidden">
            <span className={cn(chip, "bg-orange")}>{t("after")}</span>
          </p>
        </div>
        <dl className="border-b-[3px] border-ink">
          {PAIRS.map((p) => (
            <div key={p.n} className="grid grid-cols-1 gap-x-6 gap-y-2 border-t-[3px] border-ink py-6 md:grid-cols-2">
              <dt className={cn("display text-[#77706a] line-through", size)}>{t(`b${p.n}`)}</dt>
              <dd className={cn("display", size, p.tone)}>{t(`a${p.n}`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const MOVES = [
  { n: 1, tone: "bg-sun text-ink" },
  { n: 2, tone: "bg-rose text-ink" },
  { n: 3, tone: "bg-violet text-white" },
] as const;

/** Connect, confirm, decide: a real sequence, so the cards are numbered. */
export async function ThreeMoves() {
  const t = await getTranslations("landing");
  return (
    <section className="bg-paper text-ink">
      <div className={cn(wrap, "flex flex-col gap-10 pb-20 md:pb-28")}>
        <Title className="text-[clamp(3rem,8vw,8rem)]">{t("movesTitle")}</Title>
        <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {MOVES.map((m) => (
            <li key={m.n} className={cn(popCard, "flex flex-col gap-3.5 p-7 md:p-8", m.tone)}>
              <span aria-hidden className="display num text-8xl leading-[0.8]">
                {m.n}
              </span>
              <Title as="h3" className="text-[2.375rem]">
                {t(`m${m.n}Title`)}
              </Title>
              <p className="text-[1.0625rem] leading-normal">{t(`m${m.n}Body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const RENEWALS = [
  { name: "ChatGPT", eur: 60, days: 2, soon: true },
  { name: "AWS", eur: 340, days: 4, soon: true },
  { name: "Datadog", eur: 186, days: 7, soon: false },
] as const;
const SUPPLIERS = [
  { name: "AWS", eur: 4080, width: "w-full", fill: "bg-orange" },
  { name: "Datadog", eur: 2232, width: "w-[55%]", fill: "bg-pink" },
  { name: "Adobe", eur: 1080, width: "w-[27%]", fill: "bg-violet" },
] as const;
const BARS = ["h-[62%] bg-ink", "h-[70%] bg-ink", "h-full border-2 border-ink bg-orange", "h-[66%] bg-ink"];

/** The product in six cards of different sizes, each with a small working picture. */
export async function Features() {
  const [t, f] = await Promise.all([getTranslations("landing"), getFormat()]);
  const big = "text-[clamp(2.125rem,4vw,3.75rem)]";
  const small = "text-[clamp(1.875rem,3.2vw,2.875rem)]";
  const sheet = "rounded-[0.875rem] border-2 border-ink bg-white text-ink";
  return (
    <section id="features" className="scroll-mt-4 bg-paper text-ink">
      <div className={cn(wrap, "flex flex-col gap-10 pb-24 md:pb-32")}>
        <Title className="text-[clamp(3rem,8vw,8rem)]">{t("featTitle")}</Title>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-6">
          <article className={cn(popCard, "bg-hero flex flex-col gap-5 p-7 md:col-span-4 md:p-9")}>
            <Title as="h3" className={big}>
              {t("f1Title")}
            </Title>
            <p className="max-w-[32.5rem] text-lg leading-normal font-medium">{t("f1Body")}</p>
            <ul className="num flex flex-col gap-2 text-[0.9375rem]">
              {RENEWALS.map((r) => (
                <li key={r.name} className={cn(sheet, "flex flex-wrap justify-between gap-3 px-4 py-3")}>
                  <span>
                    {r.name} · {t("perMonth", { amount: f.money(r.eur, "EUR", { cents: true }) })}
                  </span>
                  <span className={cn("font-semibold", r.soon && "text-[#c2261a]")}>{t("inDays", { count: r.days })}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className={cn(popCard, "flex flex-col items-start gap-4 bg-ink p-7 text-white md:col-span-2 md:p-9")}>
            <Title as="h3" className={big}>
              {t("f2Title")}
            </Title>
            <div
              aria-hidden
              className="flex size-[10.625rem] items-center justify-center rounded-full bg-[conic-gradient(#ffd23f_0_92%,#3a2b47_92%_100%)]"
            >
              <span className="num flex size-[7.375rem] items-center justify-center rounded-full bg-ink text-4xl font-semibold text-sun">92%</span>
            </div>
            <p className="text-[1.0625rem] leading-snug text-ink-muted">{t("f2Body")}</p>
          </article>

          <article className={cn(popCard, "flex flex-col gap-4 bg-rose p-7 md:col-span-2 md:p-8")}>
            <Title as="h3" className={small}>
              {t("f3Title")}
            </Title>
            <div className={cn(sheet, "num px-4 py-3.5 text-sm leading-[1.8]")}>
              <p className="truncate font-semibold">{t("f3File")}</p>
              <dl>
                {[
                  [t("f3Supplier"), "Datadog"],
                  [t("f3Amount"), f.money(186, "EUR", { cents: true })],
                  [t("f3Date"), f.dayNumeric(new Date(Date.UTC(2026, 10, 3, 12)))],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p className="text-base leading-normal">{t("f3Body")}</p>
          </article>

          <article className={cn(popCard, "flex flex-col gap-4 bg-white p-7 md:col-span-2 md:p-8")}>
            <Title as="h3" className={small}>
              {t("f4Title")}
            </Title>
            <ul className="num flex flex-col gap-2.5 text-sm">
              {SUPPLIERS.map((s) => (
                <li key={s.name}>
                  <div className="flex justify-between gap-3">
                    <span>{s.name}</span>
                    <span>{t("perYear", { amount: f.money(s.eur, "EUR") })}</span>
                  </div>
                  <div aria-hidden className={cn("h-3.5 rounded-full border-2 border-ink", s.width, s.fill)} />
                </li>
              ))}
            </ul>
            <p className="text-base leading-normal">{t("f4Body")}</p>
          </article>

          <article className={cn(popCard, "flex flex-col gap-4 bg-sun p-7 md:col-span-2 md:p-8")}>
            <Title as="h3" className={small}>
              {t("f5Title")}
            </Title>
            <div aria-hidden>
              <div className="flex h-[6.875rem] items-end gap-2.5">
                {BARS.map((b, i) => (
                  <div key={i} className={cn("flex-1 rounded-t-lg", b)} />
                ))}
              </div>
              <div className="num mt-2 flex gap-2.5 text-center text-[0.8125rem]">
                {t("f5Months")
                  .split(",")
                  .map((m) => (
                    <span key={m} className="flex-1">
                      {m}
                    </span>
                  ))}
              </div>
            </div>
            <p className="text-base leading-normal">{t("f5Body")}</p>
          </article>

          <article className={cn(popCard, "bg-night flex flex-wrap items-center gap-8 p-7 text-white md:col-span-6 md:p-9")}>
            <div className="flex flex-[1_1_20rem] flex-col gap-3.5">
              <Title as="h3" className={big}>
                {t("f6Title")}
              </Title>
              <p className="text-lg leading-normal text-ink-muted">{t("f6Body")}</p>
            </div>
            <div className="flex flex-[1_1_23.75rem] flex-col gap-3 text-[1.0625rem] leading-snug text-ink">
              {[
                { key: "chatQ1", mine: true, fill: "bg-white" },
                { key: "chatA1", mine: false, fill: "bg-sun" },
                { key: "chatQ2", mine: true, fill: "bg-white" },
                { key: "chatA2", mine: false, fill: "bg-rose" },
              ].map((m) => (
                <p
                  key={m.key}
                  className={cn(
                    "max-w-[90%] border-2 border-ink px-4 py-3.5",
                    m.fill,
                    m.mine ? "self-end rounded-[1.25rem_1.25rem_0.25rem_1.25rem]" : "self-start rounded-[1.25rem_1.25rem_1.25rem_0.25rem]",
                  )}
                >
                  {t.rich(m.key, { n: (c) => <span className="num font-semibold">{c}</span> })}
                </p>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

const ALERTS = [
  { n: 1, fill: "bg-sun", shadow: "shadow-[6px_6px_0_#ff3d8b]", inset: false },
  { n: 2, fill: "bg-white", shadow: "shadow-[6px_6px_0_#ff5a1f]", inset: true },
  { n: 3, fill: "bg-rose", shadow: "shadow-[6px_6px_0_#7a3cff]", inset: false },
  { n: 4, fill: "bg-white", shadow: "shadow-[6px_6px_0_#ffd23f]", inset: true },
  { n: 5, fill: "bg-lilac", shadow: "shadow-[6px_6px_0_#ff5a1f]", inset: false },
] as const;

/** Night section: the kinds of warning the app raises, as a stack of notes. */
export async function Alerts() {
  const t = await getTranslations("landing");
  return (
    <section className="bg-night relative text-white">
      <div aria-hidden className="gridlines pointer-events-none absolute inset-0" />
      <div className={cn(wrap, "relative flex flex-wrap items-center gap-14 py-20 md:py-28")}>
        <div className="flex min-w-0 flex-[1_1_23.75rem] flex-col gap-5">
          <Title className="text-[clamp(3rem,7vw,6.875rem)]">{t.rich("alertsTitle", { y: (c) => <span className="text-sun">{c}</span> })}</Title>
          <p className="max-w-[28.75rem] text-xl leading-normal text-ink-muted">{t("alertsBody")}</p>
        </div>
        <ul className="flex min-w-0 flex-[1_1_27.5rem] flex-col gap-3.5 text-ink">
          {ALERTS.map((a) => (
            <li key={a.n} className={cn("rounded-[1.25rem] border-[3px] border-ink px-5 py-4", a.fill, a.shadow, a.inset && "md:ml-7")}>
              <p className="eyebrow text-[0.78rem] tracking-[0.1em]">{t(`al${a.n}Kind`)}</p>
              <p className="text-lg leading-snug font-semibold">{t(`al${a.n}`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Sun section: three sliders and the yearly waste they add up to. */
export async function CalcSection() {
  const t = await getTranslations("landing");
  return (
    <section id="calc" className="bg-sunburst relative scroll-mt-4 text-ink">
      <div aria-hidden className="dots pointer-events-none absolute inset-0" />
      <div className={cn(wrap, "relative flex flex-wrap items-center gap-14 py-20 md:py-28")}>
        <WasteCalculator>
          <p className="max-w-[30rem] text-xl leading-normal font-medium">{t("calcBody")}</p>
          <p className="mt-2">
            <Link href="/sign-up" className={cn(bigButton, inkButton)}>
              {t("calcCta")}
            </Link>
          </p>
        </WasteCalculator>
      </div>
    </section>
  );
}

const FAQ_FILLS = ["bg-white", "bg-sun", "bg-rose", "bg-lilac", "bg-mint", "bg-peach"] as const;

/** Questions people ask before signing up, answered without a detour. */
export async function Faq() {
  const [t, f] = await Promise.all([getTranslations("landing"), getFormat()]);
  const amount = f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR");
  return (
    <section id="faq" className="scroll-mt-4 bg-paper text-ink">
      <div className="mx-auto flex w-full max-w-[62.5rem] flex-col gap-7 px-5 pb-24 md:px-10 md:pb-32">
        <Title className="text-[clamp(2.5rem,6vw,5.5rem)]">{t("faqTitle")}</Title>
        <div className="flex flex-col gap-4">
          {FAQ_FILLS.map((fill, i) => (
            <details
              key={fill}
              open={i === 0}
              className={cn("group rounded-[1.375rem] border-[3px] border-ink px-5 py-5 shadow-[6px_6px_0_#14091f] md:px-6", fill)}
            >
              <summary className="display flex cursor-pointer list-none items-start justify-between gap-4 rounded-md text-[clamp(1.5rem,3vw,2.25rem)] outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
                {t(`q${i + 1}`)}
                <span aria-hidden className="num shrink-0 text-2xl leading-none font-semibold transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-[45rem] text-lg leading-[1.55]">{t(`an${i + 1}`, { amount })}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The close: a moving wash of colour, one line, one button. */
export async function FinalCta() {
  const t = await getTranslations("landing");
  return (
    <section className="bg-flow relative border-t-[3px] border-ink text-ink">
      <div aria-hidden className="dots pointer-events-none absolute inset-0" />
      <div className={cn(wrap, "relative flex flex-col items-start gap-9 py-24 md:py-32")}>
        <Title className="text-[clamp(4rem,15vw,15rem)]">
          {t.rich("ctaTitle", { w: (c) => <span className="text-white [text-shadow:0.03em_0.03em_0_#14091f]">{c}</span> })}
        </Title>
        <Link href="/sign-up" className={cn(bigButton, inkButton, "min-h-[4.375rem] px-10 text-xl")}>
          {t("startNow")}
        </Link>
      </div>
    </section>
  );
}

/** Heading block of the plain public pages (pricing, security). */
export function SectionHeading({ eyebrow, title, intro, tone = "paper" }: { eyebrow: string; title: string; intro?: string; tone?: "paper" | "ink" }) {
  return (
    <div className="max-w-3xl">
      <p className={cn("eyebrow", tone === "ink" ? "text-sun" : "text-[#c73a06]")}>{eyebrow}</p>
      <h2 className="display mt-3 text-[clamp(2.25rem,5vw,4.5rem)]">{title}</h2>
      {intro && <p className={cn("mt-4 text-lg text-pretty", tone === "ink" ? "text-ink-muted" : "text-[#4a4350]")}>{intro}</p>}
    </div>
  );
}
