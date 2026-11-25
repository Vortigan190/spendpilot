import { describe, expect, it } from "vitest";
import { computeHealth, gradeFor, isComplete } from "@/server/services/health-scorer";
import { NOW, daysFromNow, item } from "./fixtures";

const dim = (report: ReturnType<typeof computeHealth>, key: string) =>
  report.dimensions.find((d) => d.key === key)!.score;

describe("computeHealth", () => {
  it("gives a clean, stable, fully owned stack 100 / A+", () => {
    const report = computeHealth([item({ name: "GitHub" }), item({ name: "Figma" })], NOW);
    expect(report.score).toBe(100);
    expect(report.grade).toBe("A+");
    expect(report.issues).toEqual([]);
  });

  it("scores ownership by coverage", () => {
    const owned = Array.from({ length: 9 }, () => item());
    const report = computeHealth([...owned, item({ ownerId: null })], NOW);
    expect(dim(report, "ownership")).toBe(15); // 90% owned
    expect(report.issues.some((i) => i.kind === "NO_OWNER")).toBe(true);
  });

  it("zeroes renewal awareness when an unreviewed renewal is within 7 days", () => {
    const report = computeHealth([item({ nextRenewalDate: daysFromNow(3) })], NOW);
    expect(dim(report, "renewals")).toBe(0);
    expect(report.issues.find((i) => i.kind === "RENEWAL_UNREVIEWED")?.severity).toBe("critical");
  });

  it("restores renewal points once the renewal is reviewed", () => {
    const report = computeHealth(
      [item({ nextRenewalDate: daysFromNow(3), reviewedAt: daysFromNow(-1) })],
      NOW,
    );
    expect(dim(report, "renewals")).toBe(25);
  });

  it("gives partial duplicate credit when duplicates were reviewed", () => {
    const open = computeHealth([item({ name: "Slack" }), item({ name: "Discord" })], NOW);
    expect(dim(open, "duplicates")).toBe(0);
    const reviewed = computeHealth(
      [
        item({ name: "Slack", reviewedAt: daysFromNow(-2) }),
        item({ name: "Discord", reviewedAt: daysFromNow(-2) }),
      ],
      NOW,
    );
    expect(dim(reviewed, "duplicates")).toBe(10);
  });

  it("penalizes a >20% spike with no new subscriptions", () => {
    const cancelledThisMonth = item({
      amount: 10,
      status: "CANCELLED",
      cancelledAt: new Date(2026, 10, 5),
    });
    // Spend fell: full points.
    expect(dim(computeHealth([item({ amount: 10 }), cancelledThisMonth], NOW), "trend")).toBe(15);
    // Spend jumped because something new was added: 5.
    const added = item({ amount: 100, createdAt: new Date(2026, 10, 3) });
    expect(dim(computeHealth([item({ amount: 10 }), added], NOW), "trend")).toBe(5);
  });

  it("scores data completeness", () => {
    const report = computeHealth(
      [item(), item({ categoryId: null }), item({ nextRenewalDate: null })],
      NOW,
    );
    expect(dim(report, "completeness")).toBe(0); // 33% complete
  });
});

describe("isComplete", () => {
  it("does not require a renewal date for one-time or usage-based charges", () => {
    expect(isComplete(item({ billingCycle: "USAGE_BASED", nextRenewalDate: null }))).toBe(true);
  });
});

describe("gradeFor", () => {
  it("maps score bands to grades", () => {
    expect(gradeFor(95).grade).toBe("A+");
    expect(gradeFor(85).grade).toBe("A");
    expect(gradeFor(74).grade).toBe("B");
    expect(gradeFor(61).grade).toBe("C");
    expect(gradeFor(40).grade).toBe("D");
  });
});
