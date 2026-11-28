import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { privacyNotice, termsOfService } from "@/content/legal";
import { getFormat } from "@/i18n/server";
import { COMPANY, companyReady, legalPagesVisible, missingCompanyFields } from "@/lib/company";
import { SiteFooter, SiteHeader } from "./site-header";

/**
 * The privacy notice or the terms, as a plain reading page. While the company
 * details are incomplete it is a draft: it says so at the top, and on the live
 * site it does not exist at all.
 */
export async function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  if (!legalPagesVisible()) notFound();
  const locale = (await getLocale()) === "en" ? "en" : "it";
  const [t, f] = await Promise.all([getTranslations("legal"), getFormat()]);
  const doc = kind === "privacy" ? privacyNotice(locale, COMPANY) : termsOfService(locale, COMPANY);
  const ready = companyReady();
  const revised = ready ? f.day(new Date(`${COMPANY.revised}T12:00:00Z`), true) : t("notRevised");
  const other = kind === "privacy" ? { href: "/terms", text: t("seeTerms") } : { href: "/privacy", text: t("seePrivacy") };
  return (
    <div className="force-light flex flex-1 flex-col bg-card text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <article className="mx-auto w-full max-w-[50rem] px-5 py-14 md:px-10 md:py-20">
          {!ready && (
            <div role="note" className="panel mb-10 bg-sun p-4 text-sm text-ink">
              <p className="font-semibold">{t("draftTitle")}</p>
              <p className="mt-1">{t("draftBody", { fields: missingCompanyFields().join(", ") })}</p>
            </div>
          )}
          <p className="eyebrow text-muted-foreground">{t("updated", { date: revised })}</p>
          <h1 className="mt-3 text-[clamp(2.25rem,5vw,3.5rem)]">{doc.title}</h1>
          <p className="mt-5 text-lg leading-[1.6] text-pretty">{doc.intro}</p>

          {doc.sections.map((s) => (
            <section key={s.heading} className="mt-10 border-t pt-6">
              <h2 className="display text-2xl">{s.heading}</h2>
              {s.paragraphs.map((p) => (
                <p key={p} className="mt-3 leading-[1.65] text-pretty">
                  {p}
                </p>
              ))}
              {s.list && (
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-[1.6]">
                  {s.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <p className="mt-12 border-t pt-6">
            <Link href={other.href} className="font-medium underline underline-offset-4 hover:no-underline">
              {other.text}
            </Link>
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
