import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { COMPANY, legalPagesVisible } from "@/lib/company";

/**
 * Privacy, Terms and Contact, for the foot of the public pages. Renders
 * nothing while the legal pages are hidden, so the live site never links to a
 * page that isn't there. `className` is the footer's own link style.
 */
export async function LegalLinks({ className }: { className?: string }) {
  if (!legalPagesVisible()) return null;
  const t = await getTranslations("legal");
  const email = COMPANY.email.trim();
  return (
    <>
      <Link href="/privacy" className={className}>
        {t("privacy")}
      </Link>
      <Link href="/terms" className={className}>
        {t("terms")}
      </Link>
      {email && (
        <a href={`mailto:${email}`} className={className}>
          {t("contact")}
        </a>
      )}
    </>
  );
}
