import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SubscriptionCards } from "@/components/subscriptions/subscription-table";
import { formatDate, formatMoney, initials } from "@/lib/formatters";
import { api } from "@/trpc/server";

export const metadata: Metadata = { title: "Tools" };

export default async function MemberToolsPage({ params }: PageProps<"/team/[memberId]">) {
  const { memberId } = await params;
  const caller = await api();
  const data = await caller.team.memberTools({ memberId }).catch(() => null);
  if (!data) notFound();
  const { member, isMe, subscriptions, monthly } = data;
  const who = member.name ?? member.email;

  return (
    <div className="space-y-6">
      <Link href="/team" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Team
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 font-medium text-primary">
          {initials(who)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold">{isMe ? "Your tools" : `${who}'s tools`}</h1>
          <p className="text-sm text-muted-foreground">
            {member.role.charAt(0) + member.role.slice(1).toLowerCase()} · {member.email} · joined {formatDate(member.createdAt, true)}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-2xl font-semibold">{formatMoney(monthly)}</p>
          <p className="text-xs text-muted-foreground">a month across {subscriptions.length} tools</p>
        </div>
      </div>

      {subscriptions.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center text-sm text-muted-foreground">
          {isMe ? "You don't own any tools yet." : `${who} doesn't own any tools yet.`} Owners are set on each subscription.
        </div>
      ) : (
        <SubscriptionCards rows={subscriptions} />
      )}
    </div>
  );
}
