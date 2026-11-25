"use client";

import { useQuery } from "@tanstack/react-query";
import { hasFeature, type Feature } from "@/lib/plans";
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
    canEdit: role === "OWNER" || role === "ADMIN" || role === "EDITOR",
    isLoading: org.isLoading || categories.isLoading || members.isLoading,
  };
}
