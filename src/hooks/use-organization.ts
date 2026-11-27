"use client";

import { useQuery } from "@tanstack/react-query";
import { hasFeature, type Feature } from "@/lib/plans";
import { canEditExpense, canManageMembers, canManageSpend, canEdit as canEditRole } from "@/server/auth/permissions";
import { useTRPC } from "@/trpc/client";

/** Org metadata every subscription screen needs: me, role, plan, categories, members. */
export function useOrganization() {
  const trpc = useTRPC();
  const org = useQuery(trpc.organization.current.queryOptions());
  const categories = useQuery(trpc.organization.categories.queryOptions());
  const members = useQuery(trpc.organization.members.queryOptions());
  const role = org.data?.me.role;
  const plan = org.data?.plan;
  return {
    org: org.data,
    plan,
    /** Unknown while loading: treat as allowed so the UI doesn't flash locks. */
    can: (feature: Feature) => !plan || hasFeature(plan, feature),
    categories: categories.data ?? [],
    members: members.data ?? [],
    canEdit: !!role && canEditRole(role),
    /** Managers and up: every expense, suppliers, budgets. */
    canManage: !!role && canManageSpend(role),
    isAdmin: !!role && canManageMembers(role),
    /** Whether I may change this expense (editors: only the ones they added). */
    canEditExpense: (createdById: string | null) => !!role && !!org.data && canEditExpense(role, org.data.me.id, createdById),
    isLoading: org.isLoading || categories.isLoading || members.isLoading,
  };
}
