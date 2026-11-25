// Default categories seeded on organization creation (spec §2.2) and a small
// vendor catalog used for logos, websites and auto-categorization (Appendix B).

export const DEFAULT_CATEGORIES = [
  { name: "Dev Tools", color: "#6366f1", icon: "code" },
  { name: "Marketing", color: "#ec4899", icon: "megaphone" },
  { name: "Communication", color: "#0ea5e9", icon: "message-circle" },
  { name: "Design", color: "#f97316", icon: "palette" },
  { name: "HR/People", color: "#14b8a6", icon: "users" },
  { name: "Finance/Accounting", color: "#10b981", icon: "landmark" },
  { name: "Sales/CRM", color: "#8b5cf6", icon: "handshake" },
  { name: "Project Management", color: "#f59e0b", icon: "kanban" },
  { name: "Security", color: "#ef4444", icon: "shield" },
  { name: "Analytics", color: "#06b6d4", icon: "chart-line" },
  { name: "Cloud/Infrastructure", color: "#64748b", icon: "cloud" },
  { name: "Other", color: "#94a3b8", icon: "box" },
] as const;

export type DefaultCategoryName = (typeof DEFAULT_CATEGORIES)[number]["name"];

interface Vendor {
  domain: string;
  category: DefaultCategoryName;
  cancellationUrl?: string;
}

export const VENDORS: Record<string, Vendor> = {
  github: { domain: "github.com", category: "Dev Tools", cancellationUrl: "https://github.com/settings/billing" },
  gitlab: { domain: "gitlab.com", category: "Dev Tools" },
  jira: { domain: "atlassian.com", category: "Project Management" },
  linear: { domain: "linear.app", category: "Project Management" },
  vercel: { domain: "vercel.com", category: "Cloud/Infrastructure" },
  netlify: { domain: "netlify.com", category: "Cloud/Infrastructure" },
  aws: { domain: "aws.amazon.com", category: "Cloud/Infrastructure" },
  "digitalocean": { domain: "digitalocean.com", category: "Cloud/Infrastructure" },
  supabase: { domain: "supabase.com", category: "Cloud/Infrastructure" },
  datadog: { domain: "datadoghq.com", category: "Dev Tools" },
  sentry: { domain: "sentry.io", category: "Dev Tools" },
  postman: { domain: "postman.com", category: "Dev Tools" },
  slack: { domain: "slack.com", category: "Communication", cancellationUrl: "https://slack.com/help/articles/203953146" },
  "microsoft teams": { domain: "microsoft.com", category: "Communication" },
  zoom: { domain: "zoom.us", category: "Communication", cancellationUrl: "https://zoom.us/billing" },
  "google meet": { domain: "meet.google.com", category: "Communication" },
  loom: { domain: "loom.com", category: "Communication" },
  intercom: { domain: "intercom.com", category: "Communication" },
  calendly: { domain: "calendly.com", category: "Communication" },
  figma: { domain: "figma.com", category: "Design", cancellationUrl: "https://www.figma.com/settings" },
  canva: { domain: "canva.com", category: "Design" },
  "adobe creative cloud": { domain: "adobe.com", category: "Design", cancellationUrl: "https://account.adobe.com/plans" },
  miro: { domain: "miro.com", category: "Design" },
  hubspot: { domain: "hubspot.com", category: "Sales/CRM" },
  mailchimp: { domain: "mailchimp.com", category: "Marketing" },
  semrush: { domain: "semrush.com", category: "Marketing" },
  ahrefs: { domain: "ahrefs.com", category: "Marketing" },
  buffer: { domain: "buffer.com", category: "Marketing" },
  hotjar: { domain: "hotjar.com", category: "Analytics" },
  notion: { domain: "notion.so", category: "Project Management", cancellationUrl: "https://www.notion.so/my-account" },
  confluence: { domain: "atlassian.com", category: "Project Management" },
  asana: { domain: "asana.com", category: "Project Management" },
  monday: { domain: "monday.com", category: "Project Management" },
  clickup: { domain: "clickup.com", category: "Project Management" },
  gusto: { domain: "gusto.com", category: "HR/People" },
  deel: { domain: "deel.com", category: "HR/People" },
  lattice: { domain: "lattice.com", category: "HR/People" },
  quickbooks: { domain: "quickbooks.intuit.com", category: "Finance/Accounting" },
  xero: { domain: "xero.com", category: "Finance/Accounting" },
  expensify: { domain: "expensify.com", category: "Finance/Accounting" },
  pipedrive: { domain: "pipedrive.com", category: "Sales/CRM" },
  apollo: { domain: "apollo.io", category: "Sales/CRM" },
  "1password": { domain: "1password.com", category: "Security" },
  lastpass: { domain: "lastpass.com", category: "Security" },
  cloudflare: { domain: "cloudflare.com", category: "Security" },
  vanta: { domain: "vanta.com", category: "Security" },
  "google analytics": { domain: "analytics.google.com", category: "Analytics" },
  posthog: { domain: "posthog.com", category: "Analytics" },
  mixpanel: { domain: "mixpanel.com", category: "Analytics" },
  "google workspace": { domain: "workspace.google.com", category: "Communication" },
  "microsoft 365": { domain: "microsoft.com", category: "Communication" },
  dropbox: { domain: "dropbox.com", category: "Other" },
  chatgpt: { domain: "openai.com", category: "Other" },
};

export function lookupVendor(name: string): Vendor | undefined {
  return VENDORS[name.trim().toLowerCase()];
}

/** Public favicon service: only the vendor's domain is sent, never user data. */
export function logoUrlFor(domain: string | null | undefined): string | null {
  if (!domain) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

export function domainFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
