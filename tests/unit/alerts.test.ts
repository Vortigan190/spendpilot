import { describe, expect, it } from "vitest";
import { buildWeeklyDigest, groupForRecipients, type Recipient } from "@/server/alerts/digest";
import { nextRenewalAfter, planAlerts, type AlertSub } from "@/server/alerts/plan";
import { computeHealth } from "@/server/services/health-scorer";
import { NOW, daysFromNow, item } from "./fixtures";

// Answered the usage check recently: the neutral state, so renewal-focused
// tests stay about renewals. The usage tests clear it on purpose.
const sub = (over: Partial<AlertSub> = {}): AlertSub => ({ ...item(over), currency: "USD", usageCheckedAt: daysFromNow(-5), ...over });
const kinds = (subs: AlertSub[]) => planAlerts(subs, NOW).map((a) => a.type);

describe("planAlerts: quarterly usage check", () => {
  const old = { createdAt: daysFromNow(-200), ownerId: "m1", usageCheckedAt: null };

  it("asks the owner of a long-standing tool once a quarter", () => {
    const plan = planAlerts([sub({ id: "sub_u", ...old })], NOW);
    expect(plan.map((a) => a.type)).toEqual(["USAGE_CHECK"]);
    expect(plan[0].severity).toBe("INFO");
    expect(plan[0].email).toBe(false);
    expect(plan[0].dedupeKey).toMatch(/^usagecheck:sub_u:\d{4}-Q[1-4]$/);
  });

  it("stays quiet for new tools, unowned ones, and fresh answers", () => {
    expect(kinds([sub({ createdAt: daysFromNow(-30), ownerId: "m1", usageCheckedAt: null })])).toEqual([]);
    // Unowned tools get the no-owner alert instead: nobody could answer anyway.
    expect(kinds([sub({ ...old, ownerId: null })])).toEqual(["NO_OWNER_ASSIGNED"]);
    expect(kinds([sub({ ...old, usageCheckedAt: daysFromNow(-10) })])).toEqual([]);
  });

  it("asks about a handful at a time, dearest first", () => {
    const many = Array.from({ length: 10 }, (_, i) => sub({ id: `sub_m${i}`, amount: i + 1, ...old }));
    const asked = planAlerts(many, NOW).filter((a) => a.type === "USAGE_CHECK");
    expect(asked).toHaveLength(6);
    // The six most expensive, not the first six.
    expect(asked.map((a) => a.subscriptionId)).toEqual(["sub_m9", "sub_m8", "sub_m7", "sub_m6", "sub_m5", "sub_m4"]);
  });

  it("asks again once the last answer is a quarter old", () => {
    expect(kinds([sub({ ...old, usageCheckedAt: daysFromNow(-100) })])).toEqual(["USAGE_CHECK"]);
  });
});

describe("planAlerts: cancellation deadline", () => {
  it("warns on the cancellation deadline, not the renewal, when a notice term is set", () => {
    // Renews in 70 days with 60 days' notice: the deadline is in 10 days.
    const s1 = sub({ id: "sub_n", nextRenewalDate: daysFromNow(70), noticeDays: 60 });
    const plan = planAlerts([s1], NOW);
    expect(plan.map((a) => a.type)).toEqual(["CANCEL_DEADLINE"]);
    expect(plan[0].severity).toBe("WARNING");
    expect(plan[0].email).toBe(true);
    expect(plan[0].dedupeKey).toMatch(/^canceldeadline:sub_n:\d{4}-\d{2}-\d{2}$/);
  });

  it("turns critical in the last three days before the deadline", () => {
    const [a] = planAlerts([sub({ nextRenewalDate: daysFromNow(62), noticeDays: 60 })], NOW);
    expect(a.type).toBe("CANCEL_DEADLINE");
    expect(a.severity).toBe("CRITICAL");
  });

  it("stays quiet while the deadline is far, and once it has passed", () => {
    expect(kinds([sub({ nextRenewalDate: daysFromNow(90), noticeDays: 60 })])).toEqual([]);
    // Deadline 10 days ago: too late to cancel, so only the ordinary renewal alerts remain.
    expect(kinds([sub({ nextRenewalDate: daysFromNow(50), noticeDays: 60 })])).toEqual([]);
  });

  it("does nothing without a notice term", () => {
    expect(kinds([sub({ nextRenewalDate: daysFromNow(10), noticeDays: 0 })])).toEqual([]);
    expect(kinds([sub({ nextRenewalDate: daysFromNow(10) })])).toEqual([]);
  });

  it("can fire alongside the renewal alert when the two windows overlap", () => {
    expect(kinds([sub({ nextRenewalDate: daysFromNow(7), noticeDays: 3 })])).toEqual(["RENEWAL_7_DAYS", "CANCEL_DEADLINE"]);
  });
});

describe("planAlerts: renewals", () => {
  it("warns 7 days ahead, then again the day before", () => {
    expect(kinds([sub({ nextRenewalDate: daysFromNow(7) })])).toEqual(["RENEWAL_7_DAYS"]);
    expect(kinds([sub({ nextRenewalDate: daysFromNow(4) })])).toEqual(["RENEWAL_7_DAYS"]);
    expect(kinds([sub({ nextRenewalDate: daysFromNow(1) })])).toEqual(["RENEWAL_1_DAY"]);
    expect(kinds([sub({ nextRenewalDate: daysFromNow(12) })])).toEqual([]);
  });

  it("keys renewal alerts by subscription and date, so each cycle alerts once", () => {
    const s = sub({ id: "sub_x", nextRenewalDate: daysFromNow(5) });
    const [a] = planAlerts([s], NOW);
    const [b] = planAlerts([s], new Date(NOW.getTime() + 86_400_000));
    expect(a.dedupeKey).toBe(b.dedupeKey);
    expect(a.dedupeKey).toMatch(/^renewal7:sub_x:\d{4}-\d{2}-\d{2}$/);
  });

  it("is critical the day before only when nobody reviewed it", () => {
    const [open] = planAlerts([sub({ nextRenewalDate: daysFromNow(1) })], NOW);
    const [done] = planAlerts([sub({ nextRenewalDate: daysFromNow(1), reviewedAt: daysFromNow(-3) })], NOW);
    expect(open.severity).toBe("CRITICAL");
    expect(done.severity).toBe("INFO");
  });

  it("ignores cancelled and pending subscriptions", () => {
    expect(kinds([sub({ status: "CANCELLED", nextRenewalDate: daysFromNow(2) })])).toEqual([]);
    expect(kinds([sub({ status: "PENDING_REVIEW", nextRenewalDate: daysFromNow(2) })])).toEqual([]);
  });

  it("only emails renewals", () => {
    const plan = planAlerts(
      [sub({ name: "Slack", ownerId: null, nextRenewalDate: daysFromNow(3) }), sub({ name: "Discord" })],
      NOW,
    );
    expect(plan.filter((a) => a.email).map((a) => a.type)).toEqual(["RENEWAL_7_DAYS"]);
  });
});

describe("planAlerts: stack issues", () => {
  it("flags duplicate tools once per group", () => {
    const plan = planAlerts([sub({ name: "Notion" }), sub({ name: "Confluence" })], NOW);
    const dup = plan.filter((a) => a.type === "DUPLICATE_DETECTED");
    expect(dup).toHaveLength(1);
    expect(dup[0].title).toBe("2 docs & wiki tools: Notion and Confluence");
  });

  it("flags each subscription without an owner", () => {
    expect(kinds([sub({ ownerId: null }), sub({ ownerId: null }), sub()])).toEqual([
      "NO_OWNER_ASSIGNED",
      "NO_OWNER_ASSIGNED",
    ]);
  });

  it("flags a month-over-month spike above 20%", () => {
    const plan = planAlerts([sub({ amount: 10 }), sub({ amount: 50, createdAt: new Date(2026, 10, 2) })], NOW);
    expect(plan.find((a) => a.type === "SPEND_SPIKE")?.dedupeKey).toBe("spike:2026-11");
  });
});

describe("nextRenewalAfter", () => {
  // NOW is 15 Nov 2026.
  it("rolls a past date forward by whole cycles until it's today or later", () => {
    expect(nextRenewalAfter(new Date(2026, 8, 20), "MONTHLY", NOW)).toEqual(new Date(2026, 10, 20));
    expect(nextRenewalAfter(new Date(2025, 10, 1), "ANNUAL", NOW)).toEqual(new Date(2027, 10, 1));
    expect(nextRenewalAfter(new Date(2026, 7, 1), "QUARTERLY", NOW)).toEqual(new Date(2027, 1, 1));
  });

  it("clamps to short months without drifting off the original day", () => {
    expect(nextRenewalAfter(new Date(2026, 9, 31), "MONTHLY", NOW)).toEqual(new Date(2026, 10, 30));
    // Aug 31 → Sep 30 → Oct 31 → Nov 30 → Dec 31, not Dec 30
    expect(nextRenewalAfter(new Date(2026, 7, 31), "MONTHLY", new Date(2026, 11, 1))).toEqual(new Date(2026, 11, 31));
  });

  it("leaves future dates alone", () => {
    expect(nextRenewalAfter(new Date(2026, 11, 1), "MONTHLY", NOW)).toEqual(new Date(2026, 11, 1));
  });

  it("has no answer for one-time or custom cycles", () => {
    expect(nextRenewalAfter(new Date(2026, 0, 1), "ONE_TIME", NOW)).toBeNull();
    expect(nextRenewalAfter(new Date(2026, 0, 1), "CUSTOM", NOW)).toBeNull();
  });
});

describe("groupForRecipients", () => {
  const people: Recipient[] = [
    { id: "owner", email: "o@x.test", name: "O", role: "OWNER" },
    { id: "sam", email: "s@x.test", name: "S", role: "EDITOR" },
    { id: "tay", email: "t@x.test", name: "T", role: "VIEWER" },
  ];

  it("sends admins everything and others only what they own", () => {
    const alerts = [
      { id: "a1", subscriptionOwnerId: "sam" },
      { id: "a2", subscriptionOwnerId: null },
    ];
    const groups = groupForRecipients(alerts, people);
    expect(groups.map((g) => [g.recipient.id, g.alerts.map((a) => a.id)])).toEqual([
      ["owner", ["a1", "a2"]],
      ["sam", ["a1"]],
    ]);
  });
});

describe("buildWeeklyDigest", () => {
  it("summarizes spend, the week's renewals and the top issues", () => {
    const subs = [
      sub({ name: "Slack", amount: 125, nextRenewalDate: daysFromNow(3) }),
      sub({ name: "Figma", amount: 15, nextRenewalDate: daysFromNow(20) }),
      sub({ name: "Buffer", status: "PENDING_REVIEW" }),
    ];
    const health = computeHealth(subs, NOW);
    // The digest takes issue lines already written in the reader's language.
    const d = buildWeeklyDigest(subs, { score: health.score, grade: health.grade, issues: ["2 tools do the same job"] }, NOW);
    expect(d.monthly).toBe(140);
    expect(d.renewals.map((r) => r.name)).toEqual(["Slack"]);
    expect(d.renewalsTotal).toBe(125);
    expect(d.pendingReview).toBe(1);
    expect(d.health.issues).toEqual(["2 tools do the same job"]);
  });
});
