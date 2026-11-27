import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SubscriptionCards } from "@/components/subscriptions/subscription-table";
import { getFormat } from "@/i18n/server";
import { dominantCurrency } from "@/lib/currency";
import { initials } from "@/lib/formatters";
import { api } from "@/trpc/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("team"))("toolsTitle") };
}

export default async function MemberToolsPage({ params }: PageProps<"/team/[memberId]">) {
  const { memberId } = await params;
  const caller = await api();
  const data = await caller.team.memberTools({ memberId }).catch(() => null);
  if (!data) notFound();
  const { member, isMe, subscriptions, monthly } = data;
  const who = member.name ?? member.email;
  const [t, tr, f] = await Promise.all([getTranslations("team"), getTranslations("role"), getFormat()]);

  return (
    <div className="space-y-6">
      <Link href="/team" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("title")}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 font-medium text-primary">
          {initials(who)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{isMe ? t("yourTools") : t("theirTools", { name: who })}</h1>
          <p className="text-sm text-muted-foreground">
            {t("memberLine", { role: tr(member.role), email: member.email, date: f.day(member.createdAt, true) })}
          </p>
        </div>
        <div className="text-right">
          <p className="figure text-[1.7rem] font-medium">{f.money(monthly, dominantCurrency(subscriptions))}</p>
          <p className="text-xs text-muted-foreground">{t("aMonthAcross", { count: subscriptions.length })}</p>
        </div>
      </div>

      {subscriptions.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center text-sm text-muted-foreground">
          {isMe ? t("noToolsMe") : t("noToolsThem", { name: who })}
        </div>
      ) : (
        <SubscriptionCards rows={subscriptions} />
      )}
    </div>
  );
}
