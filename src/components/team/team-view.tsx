"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Mail, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatMoney, initials } from "@/lib/formatters";
import { canChangeRole, canRemove } from "@/server/team/rules";
import { useTRPC } from "@/trpc/client";
import { ROLES, type Role } from "@/types";
import { CopyLinkButton, InvitePanel } from "./invite-panel";

const ROLE_LABEL: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", EDITOR: "Editor", VIEWER: "Viewer" };

export function TeamView() {
  const trpc = useTRPC();
  const router = useRouter();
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
        toast.success(r.transferred ? "Ownership transferred. You're an admin now." : "Role updated");
        refresh();
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.team.removeMember.mutationOptions({
      onSuccess: (r) => {
        toast.success(r.unownedTools ? `Removed. ${r.unownedTools} of their tools now have no owner.` : "Removed");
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
        toast.success(r.delivered ? `New invite sent to ${r.email}` : `New link for ${r.email} (not emailed: email isn't set up yet)`);
        queryClient.invalidateQueries(trpc.team.pathFilter());
      },
      onError,
    }),
  );
  const revoke = useMutation(
    trpc.team.revokeInvite.mutationOptions({
      onSuccess: () => {
        toast.success("Invite cancelled. The link no longer works.");
        queryClient.invalidateQueries(trpc.team.pathFilter());
      },
      onError,
    }),
  );

  if (overview.isPending) return <Skeleton className="h-72 w-full rounded-xl" />;
  if (!overview.data) return <p className="text-sm text-danger">Couldn&apos;t load the team. Reload the page.</p>;
  const t = overview.data;
  const me = t.members.find((m) => m.id === t.me.id)!;
  const isAdmin = me.role === "OWNER" || me.role === "ADMIN";
  const seatsLeft = t.seats.limit - t.seats.used;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Team</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Who owns which tools, and who can change what.{" "}
            <span className="num">
              {t.seats.used} of {Number.isFinite(t.seats.limit) ? t.seats.limit : "∞"}
            </span>{" "}
            seats used.
          </p>
        </div>
        {isAdmin && !inviting && (
          <Button onClick={() => setInviting(true)} disabled={seatsLeft <= 0} title={seatsLeft <= 0 ? "No seats left on this plan" : undefined}>
            <UserPlus /> Invite people
          </Button>
        )}
      </div>

      {isAdmin && seatsLeft <= 0 && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          Every seat on your plan is taken.{" "}
          <Link href="/settings/billing" className="font-medium underline">
            Upgrade for more
          </Link>{" "}
          or cancel a pending invite.
        </p>
      )}

      {inviting && <InvitePanel myRole={me.role} onDone={() => setInviting(false)} />}

      {/* Members */}
      <section aria-labelledby="members-h" className="space-y-2">
        <h2 id="members-h" className="text-sm font-semibold">
          Members <span className="font-normal text-muted-foreground">({t.members.length})</span>
        </h2>
        <ul className="divide-y rounded-xl border bg-card">
          {t.members.map((m) => {
            const isMe = m.id === me.id;
            const roleOptions = ROLES.filter((r) => r === m.role || canChangeRole(me, m, r).ok);
            const removable = canRemove(me, m).ok;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                  {initials(m.name ?? m.email)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {m.name ?? m.email}
                    {isMe && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                    {m.role === "OWNER" && <Crown className="size-3.5 text-amber-500" aria-label="Owner" />}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                </div>

                <Link href={`/team/${m.id}`} className="w-36 text-right text-sm hover:text-primary">
                  <span className="num font-medium">{m.toolCount}</span> tool{m.toolCount === 1 ? "" : "s"}
                  <span className="block text-xs text-muted-foreground">
                    <span className="num">{formatMoney(m.monthly)}</span>/mo
                  </span>
                </Link>

                <div className="w-32">
                  {isAdmin && roleOptions.length > 1 ? (
                    <NativeSelect
                      aria-label={`Role for ${m.name ?? m.email}`}
                      value={m.role}
                      disabled={updateRole.isPending}
                      onChange={(e) => {
                        const role = e.target.value as Role;
                        if (role === "OWNER" && !window.confirm(`Make ${m.name ?? m.email} the owner? You'll become an admin, and only they will manage billing.`)) {
                          e.target.value = m.role;
                          return;
                        }
                        updateRole.mutate({ memberId: m.id, role });
                      }}
                    >
                      {roleOptions.map((r) => (
                        <option key={r} value={r}>
                          {r === "OWNER" && r !== m.role ? "Make owner" : ROLE_LABEL[r]}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{ROLE_LABEL[m.role]}</span>
                  )}
                </div>

                <div className="w-28 text-right">
                  {isAdmin && removable &&
                    (confirmRemove === m.id ? (
                      <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ memberId: m.id })}>
                        Confirm remove
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(m.id)} aria-label={`Remove ${m.name ?? m.email}`}>
                        Remove
                      </Button>
                    ))}
                </div>
              </li>
            );
          })}
          {t.unowned.count > 0 && (
            <li className="flex items-center gap-3 bg-muted/30 px-4 py-3 text-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">?</span>
              <span className="flex-1 text-muted-foreground">Nobody yet</span>
              <Link href="/subscriptions" className="w-36 text-right hover:text-primary">
                <span className="num font-medium">{t.unowned.count}</span> tools
                <span className="block text-xs text-muted-foreground">
                  <span className="num">{formatMoney(t.unowned.monthly)}</span>/mo
                </span>
              </Link>
              <span className="hidden w-32 sm:block" />
              <span className="hidden w-28 sm:block" />
            </li>
          )}
        </ul>
      </section>

      {/* Pending invites (admins only) */}
      {isAdmin && t.invites.length > 0 && (
        <section aria-labelledby="invites-h" className="space-y-2">
          <h2 id="invites-h" className="text-sm font-semibold">
            Pending invites <span className="font-normal text-muted-foreground">({t.invites.length})</span>
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {t.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <Mail className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {ROLE_LABEL[i.role]} · invited by {i.invitedBy?.name ?? "someone"} · expires {formatDate(i.expiresAt)}
                  </p>
                </div>
                {freshLink?.email === i.email && <CopyLinkButton url={freshLink.url} />}
                <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate({ id: i.id })}>
                  Resend
                </Button>
                <Button size="sm" variant="ghost" disabled={revoke.isPending} onClick={() => revoke.mutate({ id: i.id })} aria-label={`Cancel invite for ${i.email}`}>
                  <X /> Cancel
                </Button>
              </li>
            ))}
          </ul>
          {!t.emailConfigured && (
            <p className="text-xs text-muted-foreground">Email isn&apos;t set up yet, so invites aren&apos;t emailed. Resend gives you a new link to share.</p>
          )}
        </section>
      )}
    </div>
  );
}
