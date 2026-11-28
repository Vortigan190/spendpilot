import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { enUS, itIT } from "@clerk/localizations";
import { Analytics } from "@vercel/analytics/next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { env } from "@/server/lib/env";
import "./globals.css";

const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
// Every figure and small label.
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500", "600"] });
// Display face for titles: the width axis lets them be set condensed (font-stretch: 75%).
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz", "wdth"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing");
  const description = t("metaDescription");
  const title = t("metaOgTitle");
  return {
    metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
    title: { default: t("metaTitle"), template: "%s · SpendPilot" },
    description,
    applicationName: "SpendPilot",
    openGraph: { type: "website", siteName: "SpendPilot", title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Italian or English, from the cookie (src/i18n/request.ts).
  const locale = await getLocale();
  const page = (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${plexSans.variable} ${plexMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
            <TooltipProvider>{children}</TooltipProvider>
            <Toaster position="bottom-right" richColors />
          </ThemeProvider>
        </NextIntlClientProvider>
        {/* Cookieless page analytics; only reports when deployed on Vercel. */}
        <Analytics />
      </body>
    </html>
  );
  // Clerk wraps the app only in Clerk mode: in demo mode there are no keys for it.
  // Its sign-in and sign-up boxes speak the site's language, not Clerk's default English.
  return process.env.AUTH_MODE === "clerk" ? (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
      localization={locale === "it" ? itIT : enUS}
      // Clerk's own boxes in the site's colours: ink buttons, round corners.
      appearance={{ variables: { colorPrimary: "#14091f", borderRadius: "0.875rem" } }}
    >
      {page}
    </ClerkProvider>
  ) : (
    page
  );
}
