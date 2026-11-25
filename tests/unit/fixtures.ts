import type { SpendItem } from "@/types";

export const NOW = new Date(2026, 10, 15, 12, 0, 0); // 15 Nov 2026

let seq = 0;
export function item(overrides: Partial<SpendItem> = {}): SpendItem {
  seq += 1;
  return {
    id: `sub_${seq}`,
    name: `Tool ${seq}`,
    amount: 10,
    billingCycle: "MONTHLY",
    status: "ACTIVE",
    createdAt: new Date(2026, 0, 1),
    cancelledAt: null,
    archivedAt: null,
    nextRenewalDate: new Date(2027, 0, 1),
    reviewedAt: null,
    ownerId: "member_1",
    categoryId: "cat_1",
    ...overrides,
  };
}

export const daysFromNow = (d: number) => new Date(NOW.getTime() + d * 86_400_000);
