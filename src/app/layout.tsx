import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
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

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });
// Display serif for titles and headline figures; the optical-size axis keeps it crisp from 20px to 72px.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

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
      className={`${inter.variable} ${jetbrains.variable} ${newsreader.variable} h-full antialiased`}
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
      // Clerk's own boxes in the site's blue and corner radius.
      appearance={{ variables: { colorPrimary: "#3046b4", borderRadius: "0.5rem" } }}
    >
      {page}
    </ClerkProvider>
  ) : (
    page
  );
}
