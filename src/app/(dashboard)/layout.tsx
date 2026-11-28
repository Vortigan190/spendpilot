import { CommandPalette } from "@/components/layout/command-palette";
import { Header } from "@/components/layout/header";
import { MobileNav, Sidebar } from "@/components/layout/sidebar";
import { hasFeature, needsPlan } from "@/lib/plans";
import { syncAlerts } from "@/server/alerts/sync";
import { canManageSpend } from "@/server/auth/permissions";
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
  const { plan } = member.organization;
  // No free plan: a workspace without one (new, or its subscription ended) chooses first.
  if (needsPlan(plan)) redirect("/choose-plan");
  const alertsOn = hasFeature(plan, "renewalAlerts");
  // Keeps the bell honest between cron runs (throttled, safe to repeat).
  if (alertsOn) await syncAlerts(member.organizationId);
  // Requests wait on whoever can decide them; everyone else sees no count.
  const decides = hasFeature(plan, "requests") && canManageSpend(member.role);
  const [openAlerts, pendingRequests] = await Promise.all([
    alertsOn
      ? db.alert.count({
          where: {
            organizationId: member.organizationId,
            status: { in: ["PENDING", "SENT"] },
            type: { not: "WEEKLY_DIGEST" },
          },
        })
      : 0,
    decides ? db.purchaseRequest.count({ where: { organizationId: member.organizationId, status: "PENDING" } }) : 0,
  ]);
  const counts = { alerts: openAlerts, requests: pendingRequests };

  return (
    <TRPCReactProvider>
      <div className="flex min-h-dvh">
        <Sidebar demo={demoMode()} orgName={member.organization.name} plan={plan} counts={counts} />
        <div className="dots flex min-w-0 flex-1 flex-col">
          <Header
            orgName={member.organization.name}
            plan={plan}
            user={{ id: member.id, name: member.name, email: member.email, role: member.role }}
            openAlerts={openAlerts}
            clerk={clerkEnabled()}
          />
          <main className="mx-auto w-full max-w-[82rem] flex-1 px-4 pt-6 pb-28 md:px-8 md:pt-9 md:pb-16">
            {children}
          </main>
        </div>
        <MobileNav counts={counts} />
        <CommandPalette />
      </div>
    </TRPCReactProvider>
  );
}
