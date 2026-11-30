"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Crown, Mail, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/i18n/use-format";
import { initials } from "@/lib/formatters";
import { canChangeRole, canRemove } from "@/server/team/rules";
import { useTRPC } from "@/trpc/client";
import { ROLES, type Role } from "@/types";
import { CopyLinkButton, InvitePanel } from "./invite-panel";

export function TeamView() {
  const trpc = useTRPC();
  const router = useRouter();
  const t = useTranslations("team");
  const tr = useTranslations("role");
  const tc = useTranslations("common");
  const f = useFormat();
  const queryClient = useQueryClient();
  const overview = useQuery(trpc.team.overview.queryOptions());
  const [inviting, setInviting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [freshLink, setFreshLink] = useState<{ email: string; url: string } | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries();
    router.refresh();
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const updateRole = useMutation(
    trpc.team.updateRole.mutationOptions({
      onSuccess: (r) => {
        toast.success(r.transferred ? t("ownershipTransferred") : t("roleUpdated"));
        refresh();
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.team.removeMember.mutationOptions({
      onSuccess: (r) => {
        toast.success(
          r.handedOver && r.handedOver.tools + r.handedOver.contracts > 0
            ? t("removedHandedOver", {
                what: [
                  r.handedOver.tools ? t("handedTools", { count: r.handedOver.tools }) : null,
                  r.handedOver.contracts ? t("handedContracts", { count: r.handedOver.contracts }) : null,
                ]
                  .filter(Boolean)
                  .join(t("and")),
                name: r.handedOver.to,
              })
            : r.unownedTools
              ? t("removedUnowned", { count: r.unownedTools })
              : t("removed"),
        );
        setConfirmRemove(null);
        refresh();
      },
      onError,
    }),
  );
  const resend = useMutation(
    trpc.team.resendInvite.mutationOptions({
      onSuccess: (r) => {
        setFreshLink({ email: r.email, url: r.url });
        toast.success(r.delivered ? t("resentEmailed", { email: r.email }) : t("resentLink", { email: r.email }));
        queryClient.invalidateQueries(trpc.team.pathFilter());
      },
      onError,
    }),
  );
  const revoke = useMutation(
    trpc.team.revokeInvite.mutationOptions({
      onSuccess: () => {
        toast.success(t("revoked"));
        queryClient.invalidateQueries(trpc.team.pathFilter());
      },
      onError,
    }),
  );

  if (overview.isPending) return <Skeleton className="h-72 w-full rounded-2xl" />;
  if (!overview.data) return <p className="text-sm text-danger">{t("loadError")}</p>;
  const team = overview.data;
  const me = team.members.find((m) => m.id === team.me.id)!;
  const isAdmin = me.role === "OWNER" || me.role === "ADMIN";
  const seatsLeft = team.seats.limit - team.seats.used;
  const currency = team.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("subtitle")}{" "}
            {t.rich("seatsUsed", {
              used: team.seats.used,
              limit: Number.isFinite(team.seats.limit) ? team.seats.limit : "∞",
              n: (c) => <span className="num">{c}</span>,
            })}
          </p>
        </div>
        {isAdmin && !inviting && (
          <Button
            onClick={() => setInviting(true)}
            disabled={seatsLeft <= 0}
            title={seatsLeft <= 0 ? t("noSeatsTitle") : undefined}
          >
            <UserPlus /> {t("invitePeople")}
          </Button>
        )}
      </div>

      {isAdmin && seatsLeft <= 0 && (
        <p className="rounded-2xl border border-line bg-butter px-4 py-3 text-sm text-ink">
          {t.rich("seatsFull", {
            up: (c) => (
              <Link href="/settings/billing" className="font-medium underline">
                {c}
              </Link>
            ),
          })}
        </p>
      )}

      {inviting && <InvitePanel myRole={me.role} onDone={() => setInviting(false)} />}

      {/* Members */}
      <section aria-labelledby="members-h" className="space-y-2">
        <h2 id="members-h" className="text-sm font-semibold">
          {t("members")} <span className="font-normal text-muted-foreground">({team.members.length})</span>
        </h2>
        <ul className="divide-y panel">
          {team.members.map((m) => {
            const isMe = m.id === me.id;
            const name = m.name ?? m.email;
            const roleOptions = ROLES.filter((r) => r === m.role || canChangeRole(me, m, r).ok);
            const removable = canRemove(me, m).ok;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-lilac text-sm font-semibold text-ink">
                  {initials(name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {name}
                    {isMe && <span className="text-xs font-normal text-muted-foreground">{t("you")}</span>}
                    {m.role === "OWNER" && <Crown className="size-3.5 text-orange" aria-label={t("ownerBadge")} />}
                    {m.isAccountant && <span className="stamp bg-mint text-[10px]">{t("accountantBadge")}</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                </div>

                <Link href={`/team/${m.id}`} className="w-36 text-right text-sm hover:text-link">
                  {t("tools", { count: m.toolCount })}
                  <span className="block text-xs text-muted-foreground">
                    <span className="num">{f.money(m.monthly, currency)}</span>
                    {tc("perMonth")}
                  </span>
                </Link>

                <div className="w-32">
                  {m.isAccountant ? (
                    <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium" title={t("accountantRoleNote")}>
                      {tr(m.role)}
                    </span>
                  ) : isAdmin && roleOptions.length > 1 ? (
                    <NativeSelect
                      aria-label={t("roleFor", { name })}
                      value={m.role}
                      disabled={updateRole.isPending}
                      onChange={(e) => {
                        const role = e.target.value as Role;
                        if (role === "OWNER" && !window.confirm(t("makeOwnerConfirm", { name }))) {
                          e.target.value = m.role;
                          return;
                        }
                        updateRole.mutate({ memberId: m.id, role });
                      }}
                    >
                      {roleOptions.map((r) => (
                        <option key={r} value={r}>
                          {r === "OWNER" && r !== m.role ? t("makeOwner") : tr(r)}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{tr(m.role)}</span>
                  )}
                </div>

                <div className="w-28 text-right">
                  {isAdmin && removable && (
                    <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(m.id)} aria-label={t("removeOne", { name })}>
                      {t("remove")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
          {team.unowned.count > 0 && (
            <li className="flex items-center gap-3 bg-muted/30 px-4 py-3 text-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
                ?
              </span>
              <span className="flex-1 text-muted-foreground">{t("nobodyYet")}</span>
              <Link href="/subscriptions" className="w-36 text-right hover:text-link">
                {t("tools", { count: team.unowned.count })}
                <span className="block text-xs text-muted-foreground">
                  <span className="num">{f.money(team.unowned.monthly, currency)}</span>
                  {tc("perMonth")}
                </span>
              </Link>
              <span className="hidden w-32 sm:block" />
              <span className="hidden w-28 sm:block" />
            </li>
          )}
        </ul>
      </section>

      {/* Pending invites (admins only) */}
      {isAdmin && team.invites.length > 0 && (
        <section aria-labelledby="invites-h" className="space-y-2">
          <h2 id="invites-h" className="text-sm font-semibold">
            {t("pendingInvites")} <span className="font-normal text-muted-foreground">({team.invites.length})</span>
          </h2>
          <ul className="divide-y panel">
            {team.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <Mail className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("inviteLine", {
                      role: tr(i.role),
                      who: i.invitedBy?.name ?? t("someone"),
                      date: f.day(i.expiresAt),
                    })}
                  </p>
                </div>
                {freshLink?.email === i.email && <CopyLinkButton url={freshLink.url} />}
                <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate({ id: i.id })}>
                  {t("resend")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate({ id: i.id })}
                  aria-label={t("cancelInvite", { email: i.email })}
                >
                  <X /> {t("cancel")}
                </Button>
              </li>
            ))}
          </ul>
          {!team.emailConfigured && <p className="text-xs text-muted-foreground">{t("noEmailResend")}</p>}
        </section>
      )}

      {(() => {
        const leaving = team.members.find((m) => m.id === confirmRemove);
        return (
          <Dialog open={!!leaving} onOpenChange={(open) => !open && setConfirmRemove(null)}>
            <DialogContent className="sm:max-w-md">
              {leaving && (
                <RemoveMember
                  key={leaving.id}
                  leaving={leaving}
                  others={team.members.filter((m) => m.id !== leaving.id)}
                  meId={me.id}
                  currency={currency}
                  pending={remove.isPending}
                  onCancel={() => setConfirmRemove(null)}
                  onConfirm={(transferToId) => remove.mutate({ memberId: leaving.id, transferToId })}
                />
              )}
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}

interface TeamMember {
  id: string;
  name: string | null;
  email: string;
  toolCount: number;
  contractCount: number;
  monthly: number;
}

/**
 * Removing someone: say what they look after, and hand it to a colleague in
 * the same step, so nothing is left without an owner by accident.
 */
function RemoveMember({
  leaving,
  others,
  meId,
  currency,
  pending,
  onCancel,
  onConfirm,
}: {
  leaving: TeamMember;
  others: TeamMember[];
  meId: string;
  currency: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: (transferToId: string | null) => void;
}) {
  const t = useTranslations("team");
  const tc = useTranslations("common");
  const f = useFormat();
  const name = leaving.name ?? leaving.email;
  const owns = leaving.toolCount + leaving.contractCount > 0;
  const [heir, setHeir] = useState<string>(owns ? (others.some((o) => o.id === meId) ? meId : (others[0]?.id ?? "")) : "");

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("removeTitle", { name })}</DialogTitle>
        <DialogDescription>{t("removeIntro")}</DialogDescription>
      </DialogHeader>
      {owns ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg border bg-muted/40 px-3 py-2.5">
            {t("removeOwns", { tools: leaving.toolCount, contracts: leaving.contractCount })}
            {leaving.toolCount > 0 && (
              <span className="block text-xs text-muted-foreground">
                <span className="num">{f.money(leaving.monthly, currency)}</span>
                {tc("perMonth")}
              </span>
            )}
          </p>
          <label className="block space-y-1.5">
            <span className="font-medium">{t("handoverTo")}</span>
            <NativeSelect value={heir} onChange={(e) => setHeir(e.target.value)} className="w-full">
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name ?? o.email}
                  {o.id === meId ? ` ${t("you")}` : ""}
                </option>
              ))}
              <option value="">{t("handoverNobody")}</option>
            </NativeSelect>
          </label>
          {!heir && <p className="text-xs text-warning">{t("handoverNobodyNote")}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("removeOwnsNothing")}</p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {tc("cancel")}
        </Button>
        <Button variant="destructive" disabled={pending} onClick={() => onConfirm(heir || null)}>
          {t("confirmRemove")}
        </Button>
      </DialogFooter>
    </>
  );
}
