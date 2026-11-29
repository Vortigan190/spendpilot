// Creates SpendPilot's products and prices in Stripe (spec §1.3), once.
// OPTIONAL: the app creates any missing product, price and customer-portal
// settings by itself on the first checkout (src/server/billing/stripe.ts).
// Safe to re-run: prices are found by lookup key and only missing ones are created.
//
//   node scripts/stripe-setup.mjs          (needs STRIPE_SECRET_KEY in .env, test mode)
//   node scripts/stripe-setup.mjs --live   (live mode: only when you mean it)
import "dotenv/config";
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("STRIPE_SECRET_KEY is not set in .env");
  process.exit(1);
}
if (key.startsWith("sk_live") && !process.argv.includes("--live")) {
  console.error("This is a LIVE key. Re-run with --live if you really want to create live products.");
  process.exit(1);
}

const stripe = new Stripe(key);

const PLANS = [
  { name: "SpendPilot Solo", plan: "solo", monthly: 900, annual: 9000, description: "5 subscriptions, 1 user" },
  { name: "SpendPilot Starter", plan: "starter", monthly: 1900, annual: 19000, description: "Unlimited subscriptions, up to 30 users" },
  { name: "SpendPilot Pro", plan: "pro", monthly: 2900, annual: 29000, description: "Unlimited subscriptions, up to 150 users, invoices and reports" },
];

for (const p of PLANS) {
  // The _eur suffix matches LOOKUP_KEYS in src/server/billing/mapping.ts: plans are sold in euro.
  const keys = { month: `spendpilot_${p.plan}_monthly_eur`, year: `spendpilot_${p.plan}_annual_eur` };
  const existing = await stripe.prices.list({ lookup_keys: Object.values(keys), limit: 10, expand: ["data.product"] });
  const found = new Map(existing.data.map((price) => [price.lookup_key, price]));

  let productId = existing.data[0] && (typeof existing.data[0].product === "string" ? existing.data[0].product : existing.data[0].product.id);
  if (!productId) {
    const product = await stripe.products.create({ name: p.name, description: p.description, metadata: { plan: p.plan } });
    productId = product.id;
    console.log(`Created product ${p.name} (${productId})`);
  }

  for (const [interval, lookup_key] of Object.entries(keys)) {
    if (found.has(lookup_key)) {
      console.log(`✓ ${lookup_key} already exists (${found.get(lookup_key).id})`);
      continue;
    }
    const price = await stripe.prices.create({
      product: productId,
      currency: "eur",
      unit_amount: interval === "month" ? p.monthly : p.annual,
      recurring: { interval },
      lookup_key,
      metadata: { plan: p.plan },
    });
    console.log(`Created ${lookup_key}: ${price.id}`);
  }
}

console.log(`
Next:
  1. Customer portal: nothing to do, the app configures it through the API.
  2. Webhook endpoint: <your app URL>/api/webhooks/stripe with the events
     checkout.session.completed and customer.subscription.* ; put its signing
     secret in STRIPE_WEBHOOK_SECRET.
     Locally: stripe listen --forward-to localhost:3000/api/webhooks/stripe`);
