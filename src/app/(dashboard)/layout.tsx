import { Header } from "@/components/layout/header";
import { MobileNav, Sidebar } from "@/components/layout/sidebar";
import { hasFeature, needsPlan } from "@/lib/plans";
import { syncAlerts } from "@/server/alerts/sync";
import { requireMember } from "@/server/auth/session";
import { db } from "@/server/lib/db";
import { clerkEnabled, demoMode } from "@/server/lib/env";
import { TRPCReactProvider } from "@/trpc/client";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

// Private app pages: keep them out of search results even if a link leaks.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const member = await requireMember();
  // No free plan: a workspace without one (new, or its subscription ended) chooses first.
  if (needsPlan(member.organization.plan)) redirect("/choose-plan");
  const alertsOn = hasFeature(member.organization.plan, "renewalAlerts");
  // Keeps the bell honest between cron runs (throttled, safe to repeat).
  if (alertsOn) await syncAlerts(member.organizationId);
  const openAlerts = alertsOn
    ? await db.alert.count({
        where: {
          organizationId: member.organizationId,
          status: { in: ["PENDING", "SENT"] },
          type: { not: "WEEKLY_DIGEST" },
        },
      })
    : 0;

  return (
    <TRPCReactProvider>
      <div className="flex min-h-dvh">
        <Sidebar demo={demoMode()} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            orgName={member.organization.name}
            plan={member.organization.plan}
            user={{ id: member.id, name: member.name, email: member.email, role: member.role }}
            openAlerts={openAlerts}
            clerk={clerkEnabled()}
          />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-10">
            {children}
          </main>
        </div>
        <MobileNav />
      </div>
    </TRPCReactProvider>
  );
}
