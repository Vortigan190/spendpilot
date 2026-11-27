// Demo data: one organization ("Acme Corp"), four members (one per role) and a
// realistic, deliberately messy SaaS stack so every dashboard widget and every
// Health Score flag has something to show. Safe to re-run: it wipes Acme first.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type BillingCycle, type SubscriptionStatus } from "../src/generated/prisma/client";
import { DEFAULT_CATEGORIES, lookupVendor, logoUrlFor } from "../src/server/lib/constants";
import { LOCAL_DATABASE_URL } from "../src/server/lib/env";
import { seedDemoExpenses } from "./demo-expenses";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL }),
});

const DAY = 86_400_000;
const now = new Date();
const days = (n: number) => new Date(now.getTime() + n * DAY);
const monthsAgo = (n: number) => new Date(now.getFullYear(), now.getMonth() - n, 5);

type OwnerKey = "alex" | "jordan" | "sam" | "taylor" | null;

interface SeedSub {
  name: string;
  amount: number;
  cycle: BillingCycle;
  renewIn: number | null; // days from now
  owner: OwnerKey;
  since: Date;
  status?: SubscriptionStatus;
  cancelledAt?: Date;
  reviewed?: boolean;
  seats?: [number, number];
  source?: "MANUAL" | "EMAIL_SCAN";
  confidence?: number;
  noCategory?: boolean;
  priceWas?: number; // previous price, for price history
  notes?: string;
}

const STACK: SeedSub[] = [
  { name: "Slack", amount: 125, cycle: "MONTHLY", renewIn: 6, owner: "jordan", since: monthsAgo(14), seats: [15, 12] },
  { name: "Microsoft Teams", amount: 60, cycle: "MONTHLY", renewIn: 19, owner: null, since: monthsAgo(4), notes: "Bought for the Contoso client calls." },
  { name: "Zoom", amount: 149.9, cycle: "ANNUAL", renewIn: 41, owner: "jordan", since: monthsAgo(11) },
  { name: "Google Workspace", amount: 168, cycle: "MONTHLY", renewIn: 9, owner: "alex", since: monthsAgo(24), seats: [14, 14], reviewed: true },
  { name: "Notion", amount: 80, cycle: "MONTHLY", renewIn: 12, owner: "sam", since: monthsAgo(18), priceWas: 64 },
  { name: "Confluence", amount: 57.5, cycle: "MONTHLY", renewIn: 23, owner: null, since: monthsAgo(3) },
  { name: "Linear", amount: 96, cycle: "MONTHLY", renewIn: 15, owner: "sam", since: monthsAgo(9) },
  { name: "Jira", amount: 87.5, cycle: "MONTHLY", renewIn: 27, owner: null, since: monthsAgo(2) },
  { name: "GitHub", amount: 252, cycle: "MONTHLY", renewIn: 3, owner: "sam", since: monthsAgo(30), seats: [12, 9] },
  { name: "Vercel", amount: 120, cycle: "MONTHLY", renewIn: 17, owner: "sam", since: monthsAgo(12) },
  { name: "AWS", amount: 340, cycle: "USAGE_BASED", renewIn: 7, owner: "sam", since: monthsAgo(20), priceWas: 290 },
  { name: "Supabase", amount: 25, cycle: "MONTHLY", renewIn: 21, owner: "sam", since: monthsAgo(6) },
  { name: "Datadog", amount: 186, cycle: "MONTHLY", renewIn: 10, owner: "sam", since: monthsAgo(1) },
  { name: "Sentry", amount: 26, cycle: "MONTHLY", renewIn: 2, owner: "sam", since: monthsAgo(8), reviewed: true },
  { name: "Figma", amount: 15, cycle: "MONTHLY", renewIn: 4, owner: "taylor", since: monthsAgo(16), seats: [3, 2] },
  { name: "Adobe Creative Cloud", amount: 1079.88, cycle: "ANNUAL", renewIn: 64, owner: "taylor", since: monthsAgo(10) },
  { name: "Canva", amount: 119.99, cycle: "ANNUAL", renewIn: 133, owner: null, since: monthsAgo(7) },
  { name: "Miro", amount: 40, cycle: "MONTHLY", renewIn: 26, owner: "taylor", since: monthsAgo(5) },
  { name: "HubSpot", amount: 450, cycle: "MONTHLY", renewIn: 14, owner: "alex", since: monthsAgo(13), priceWas: 400 },
  { name: "Mailchimp", amount: 75, cycle: "MONTHLY", renewIn: 8, owner: "jordan", since: monthsAgo(15) },
  { name: "Semrush", amount: 139.95, cycle: "MONTHLY", renewIn: 29, owner: "jordan", since: monthsAgo(4) },
  { name: "Hotjar", amount: 39, cycle: "MONTHLY", renewIn: null, owner: null, since: monthsAgo(3), noCategory: true },
  { name: "Gusto", amount: 154, cycle: "MONTHLY", renewIn: 11, owner: "alex", since: monthsAgo(22), reviewed: true },
  { name: "QuickBooks", amount: 90, cycle: "MONTHLY", renewIn: 18, owner: "alex", since: monthsAgo(26) },
  { name: "1Password", amount: 95.88, cycle: "ANNUAL", renewIn: 88, owner: "alex", since: monthsAgo(9) },
  { name: "LastPass", amount: 48, cycle: "ANNUAL", renewIn: 1, owner: null, since: monthsAgo(19), notes: "Old vault, everyone moved to 1Password?" },
  { name: "Loom", amount: 15, cycle: "MONTHLY", renewIn: 13, owner: "jordan", since: monthsAgo(1) },
  { name: "Calendly", amount: 16, cycle: "MONTHLY", renewIn: 22, owner: "alex", since: monthsAgo(6) },
  { name: "ChatGPT", amount: 60, cycle: "MONTHLY", renewIn: 5, owner: "jordan", since: days(-9), status: "TRIAL" },
  { name: "Dropbox", amount: 54, cycle: "MONTHLY", renewIn: null, owner: "taylor", since: monthsAgo(28), status: "CANCELLED", cancelledAt: monthsAgo(2) },
  { name: "Asana", amount: 65.97, cycle: "MONTHLY", renewIn: null, owner: "sam", since: monthsAgo(25), status: "CANCELLED", cancelledAt: monthsAgo(4) },
  // Found by the email scanner, waiting for someone to confirm.
  { name: "Buffer", amount: 18, cycle: "MONTHLY", renewIn: 16, owner: null, since: days(-3), status: "PENDING_REVIEW", source: "EMAIL_SCAN", confidence: 0.93 },
  { name: "Ahrefs", amount: 129, cycle: "MONTHLY", renewIn: 20, owner: null, since: days(-3), status: "PENDING_REVIEW", source: "EMAIL_SCAN", confidence: 0.71 },
];

async function main() {
  await db.organization.deleteMany({ where: { slug: "acme" } });

  const org = await db.organization.create({
    data: { name: "Acme Corp", slug: "acme", plan: "STARTER", createdAt: monthsAgo(30), onboardedAt: monthsAgo(30) },
  });

  const people = {
    alex: { name: "Alex Rivera", email: "alex@acme.test", role: "OWNER" as const },
    jordan: { name: "Jordan Lee", email: "jordan@acme.test", role: "ADMIN" as const },
    casey: { name: "Casey Morgan", email: "casey@acme.test", role: "MANAGER" as const },
    sam: { name: "Sam Patel", email: "sam@acme.test", role: "EDITOR" as const },
    taylor: { name: "Taylor Kim", email: "taylor@acme.test", role: "VIEWER" as const },
  };
  const members: Record<string, string> = {};
  for (const [key, p] of Object.entries(people)) {
    const m = await db.member.create({
      data: { ...p, clerkUserId: `demo_${key}`, organizationId: org.id },
    });
    members[key] = m.id;
  }

  const categories: Record<string, string> = {};
  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    const cat = await db.category.create({
      data: { ...c, sortOrder: i, organizationId: org.id },
    });
    categories[c.name] = cat.id;
  }

  for (const s of STACK) {
    const vendor = lookupVendor(s.name);
    const sub = await db.saasSubscription.create({
      data: {
        organizationId: org.id,
        name: s.name,
        website: vendor ? `https://${vendor.domain}` : null,
        logoUrl: logoUrlFor(vendor?.domain),
        amount: s.amount,
        billingCycle: s.cycle,
        nextRenewalDate: s.renewIn === null ? null : days(s.renewIn),
        lastPaymentDate: s.status === "PENDING_REVIEW" ? days(-3) : days(-12),
        categoryId: s.noCategory || !vendor ? null : categories[vendor.category],
        ownerId: s.owner ? members[s.owner] : null,
        status: s.status ?? "ACTIVE",
        cancelledAt: s.cancelledAt ?? null,
        cancellationUrl: vendor?.cancellationUrl ?? null,
        loginUrl: vendor ? `https://${vendor.domain}` : null,
        reviewedAt: s.reviewed ? days(-5) : null,
        seats: s.seats?.[0] ?? null,
        seatsUsed: s.seats?.[1] ?? null,
        source: s.source ?? "MANUAL",
        confidence: s.confidence ?? null,
        notes: s.notes ?? null,
        createdAt: s.since,
      },
    });

    const history = s.priceWas
      ? [
          { amount: s.priceWas, detectedAt: s.since },
          { amount: s.amount, detectedAt: days(-20) },
        ]
      : [{ amount: s.amount, detectedAt: s.since }];
    await db.priceHistory.createMany({
      data: history.map((h) => ({
        subscriptionId: sub.id,
        amount: h.amount,
        currency: "EUR",
        billingCycle: s.cycle,
        detectedAt: h.detectedAt,
        source: s.source === "EMAIL_SCAN" ? "email" : "manual",
      })),
    });
  }

  const expenses = await seedDemoExpenses(db, org.id, null);
  const count = await db.saasSubscription.count({ where: { organizationId: org.id } });
  console.log(`Seeded Acme Corp: ${Object.keys(members).length} members, ${count} subscriptions, ${expenses} expenses.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
