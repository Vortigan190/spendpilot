// Sample inbox for DEMO mode (no Google keys). Mixes real-looking receipts
// with emails the scanner must ignore, so the result looks like a real scan:
// some new tools, some already tracked, some noise.
import type { EmailSource, RawEmail } from "./types";

const DAY = 86_400_000;

function fmt(d: Date) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function demoInbox(now: Date = new Date()): RawEmail[] {
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const ahead = (days: number) => fmt(new Date(now.getTime() + days * DAY));

  return [
    {
      id: "demo-webflow-1",
      from: "Webflow <billing@webflow.com>",
      subject: "Your Webflow receipt",
      date: ago(4),
      body: `Thanks for your payment.\n\nSite plan: CMS, billed monthly\nAmount paid: $29.00 USD\nNext billing date: ${ahead(26)}\n\nManage your subscription: https://webflow.com/dashboard/account/billing`,
    },
    {
      id: "demo-zapier-2",
      from: "Zapier <billing@zapier.com>",
      subject: "Payment receipt for Zapier Professional",
      date: ago(9),
      body: `Hi Alex,\n\nYou've been charged $49.99 for Zapier Professional (monthly).\nTotal: $49.99\nAccount: alex@acme.test\nYour plan renews on ${ahead(21)}.\n\nCancel anytime: https://zapier.com/app/settings/billing`,
    },
    {
      id: "demo-zapier-1",
      from: "Zapier <billing@zapier.com>",
      subject: "Payment receipt for Zapier Starter",
      date: ago(39),
      body: `You've been charged $29.99 for Zapier Starter (monthly).\nTotal: $29.99\nCancel anytime: https://zapier.com/app/settings/billing`,
    },
    {
      id: "demo-typeform-1",
      from: "Typeform <noreply@typeform.com>",
      subject: "Your annual subscription has renewed",
      date: ago(17),
      body: `Your Typeform Business subscription has renewed for another year.\n\nTotal charged: $708.00 (billed yearly)\nNext renewal: ${ahead(348)}\nManage plan: https://admin.typeform.com/account/plan`,
    },
    {
      id: "demo-grammarly-1",
      from: "Grammarly Billing <billing@grammarly.com>",
      subject: "Invoice GB-20391",
      date: ago(12),
      body: `Grammarly Business, 5 seats, billed monthly.\n\nAmount due: $75.00\nPaid with card ending 4242.\nView or cancel your subscription: https://account.grammarly.com/subscription`,
    },
    {
      id: "demo-notion-1",
      from: "Notion <team@makenotion.com>",
      subject: "Your Notion receipt",
      date: ago(6),
      body: `Plus plan, 8 members, billed monthly.\nTotal: $80.00\nhttps://www.notion.so/my-account`,
    },
    {
      id: "demo-slack-1",
      from: "Slack <feedback@slack.com>",
      subject: "Your Slack receipt",
      date: ago(8),
      body: `Pro plan, 15 members, monthly.\nTotal: $125.00\nNext payment on ${ahead(22)}`,
    },
    {
      id: "demo-ahrefs-1",
      from: "Ahrefs <billing@ahrefs.com>",
      subject: "Payment confirmation",
      date: ago(3),
      body: `Payment confirmation for Ahrefs Lite.\nAmount charged: $129.00 per month.\nhttps://app.ahrefs.com/account/billing`,
    },
    {
      id: "demo-newsletter-1",
      from: "SaaS Weekly <news@saasweekly.test>",
      subject: "This week's newsletter: subscription pricing is going up",
      date: ago(2),
      body: `In this newsletter: why $20/month plans are disappearing, and how to review your subscription stack.`,
    },
    {
      id: "demo-amazon-1",
      from: "Amazon.com <shipment-tracking@amazon.com>",
      subject: "Your order has shipped",
      date: ago(5),
      body: `Your order of a USB-C hub ($34.99) has shipped. Tracking number: 1Z999.`,
    },
    {
      id: "demo-personal-1",
      from: "Marco <marco.r@gmail.com>",
      subject: "Dinner friday?",
      date: ago(1),
      body: `Are you free on Friday? The usual place.`,
    },
  ];
}

export const demoSource: EmailSource = {
  async listCandidates(since, max) {
    return demoInbox()
      .filter((e) => e.date >= since)
      .slice(0, max);
  },
};
