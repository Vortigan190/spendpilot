"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { History } from "lucide-react";
import { useAuditText, type AuditEntry } from "@/components/settings/use-audit-text";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";

export interface DetailFact {
  label: string;
  value: ReactNode;
}

export interface ApprovalStep {
  label: string;
  /** Who and when, or what is still to happen. */
  detail?: ReactNode;
  state: "done" | "current" | "todo" | "stopped";
}

type Entity = { type: "expense" | "invoice" | "purchaseRequest"; id: string };

/**
 * One record in a side panel, so a list can be gone through without leaving
 * it: its details, the approval steps when it has any, and its history from
 * the activity log. The list stays where it was underneath.
 */
export function DetailSheet({
  open,
  onOpenChange,
  eyebrow,
  title,
  amount,
  status,
  facts,
  body,
  approval,
  actions,
  entity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow: string;
  title: string;
  amount?: ReactNode;
  status?: ReactNode;
  facts: DetailFact[];
  /** Below the facts: a note, a reason, a file preview. */
  body?: ReactNode;
  approval?: ApprovalStep[];
  actions?: ReactNode;
  entity: Entity | null;
}) {
  const t = useTranslations("detailSheet");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b-2 px-5 pt-5 pb-4">
          <p className="eyebrow text-[10.5px] text-muted-foreground">{eyebrow}</p>
          <SheetTitle className="pr-8 font-display text-xl leading-snug font-medium [overflow-wrap:anywhere]">{title}</SheetTitle>
          <SheetDescription className="sr-only">{t("description")}</SheetDescription>
          {(amount || status) && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {amount && <span className="figure text-2xl font-medium">{amount}</span>}
              {status}
            </div>
          )}
          {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
        </SheetHeader>

        <Tabs defaultValue="details" className="gap-0">
          <TabsList variant="line" className="h-10 w-full justify-start gap-4 rounded-none border-b-2 px-5">
            <TabsTrigger value="details" className="flex-none px-0">
              {t("details")}
            </TabsTrigger>
            {approval && (
              <TabsTrigger value="approval" className="flex-none px-0">
                {t("approval")}
              </TabsTrigger>
            )}
            <TabsTrigger value="activity" className="flex-none px-0">
              {t("activity")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="px-5 py-4">
            <dl className="divide-y-2">
              {facts.map((fact) => (
                <div key={fact.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5 text-sm">
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="min-w-0 [overflow-wrap:anywhere]">{fact.value}</dd>
                </div>
              ))}
            </dl>
            {body && <div className="mt-4">{body}</div>}
          </TabsContent>

          {approval && (
            <TabsContent value="approval" className="px-5 py-4">
              <ApprovalTrail steps={approval} />
            </TabsContent>
          )}

          <TabsContent value="activity" className="px-5 py-4">
            {open && entity && <Activity entity={entity} />}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

const DOT: Record<ApprovalStep["state"], string> = {
  done: "border-success bg-success",
  current: "border-warning bg-card ring-4 ring-warning/20",
  todo: "border-border bg-card",
  stopped: "border-danger bg-danger",
};

function ApprovalTrail({ steps }: { steps: ApprovalStep[] }) {
  return (
    <ol className="relative space-y-5">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3">
          {i < steps.length - 1 && <span aria-hidden className="absolute top-4 left-[5px] h-[calc(100%+0.5rem)] w-px bg-border" />}
          <span aria-hidden className={`relative mt-1 size-[11px] shrink-0 rounded-full border-2 ${DOT[s.state]}`} />
          <div className="min-w-0 text-sm">
            <p className={s.state === "todo" ? "text-muted-foreground" : "font-medium"}>{s.label}</p>
            {s.detail && <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Activity({ entity }: { entity: Entity }) {
  const trpc = useTRPC();
  const t = useTranslations("detailSheet");
  const text = useAuditText();
  const f = useFormat();
  const log = useQuery(trpc.audit.forEntity.queryOptions({ entityType: entity.type, entityId: entity.id }));

  if (log.isPending) return <Skeleton className="h-24" />;
  if (log.isError) return <p className="text-sm text-danger">{log.error.message}</p>;
  if (!log.data.available) return <p className="text-sm text-muted-foreground">{t("activityOff")}</p>;
  if (log.data.entries.length === 0) return <p className="text-sm text-muted-foreground">{t("activityNone")}</p>;

  return (
    <ol className="space-y-4">
      {log.data.entries.map((e) => (
        <li key={e.id} className="flex gap-3 text-sm">
          <History className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="text-pretty">
              <span className="font-medium">{text.who(e as AuditEntry)}</span> {text.rich(e as AuditEntry)}
            </p>
            <p className="num mt-0.5 text-xs text-muted-foreground">
              {f.day(e.at, true)} · {f.time(e.at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
