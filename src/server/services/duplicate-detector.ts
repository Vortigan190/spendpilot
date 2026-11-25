// Finds tools that do the same job (spec §2.5, "Duplicate detection").
// Matching is by function, not by category: Teams sits in both chat and video.

export interface FunctionGroup {
  key: string;
  label: string;
  tools: string[];
}

export const FUNCTION_GROUPS: FunctionGroup[] = [
  { key: "chat", label: "Team chat", tools: ["Slack", "Microsoft Teams", "Discord"] },
  {
    key: "video",
    label: "Video conferencing",
    tools: ["Zoom", "Google Meet", "Microsoft Teams", "Webex"],
  },
  { key: "wiki", label: "Docs & wiki", tools: ["Notion", "Confluence", "Coda"] },
  {
    key: "pm",
    label: "Project & issue tracking",
    tools: [
      "Asana",
      "Monday",
      "Jira",
      "ClickUp",
      "Trello",
      "Linear",
      "Shortcut",
      "Basecamp",
      "Wrike",
    ],
  },
  { key: "design", label: "Interface design", tools: ["Figma", "Sketch"] },
  { key: "git", label: "Code hosting", tools: ["GitHub", "GitLab", "Bitbucket"] },
  {
    key: "email",
    label: "Email sending",
    tools: ["Mailchimp", "SendGrid", "Resend", "ConvertKit", "Beehiiv"],
  },
  { key: "cloud", label: "Cloud infrastructure (partial overlap)", tools: ["AWS", "GCP", "Azure"] },
  {
    key: "storage",
    label: "File storage",
    tools: ["Dropbox", "Google Drive", "OneDrive", "Box"],
  },
  { key: "passwords", label: "Password manager", tools: ["1Password", "LastPass", "Bitwarden"] },
  { key: "async-video", label: "Async video", tools: ["Loom", "Vidyard"] },
];

const ALIASES: Record<string, string> = {
  "monday.com": "monday",
  "amazon web services": "aws",
  "google cloud": "gcp",
  "google cloud platform": "gcp",
  "microsoft azure": "azure",
  teams: "microsoft teams",
  "dropbox business": "dropbox",
  "zoom workplace": "zoom",
};

export function normalizeToolName(name: string): string {
  const n = name
    .toLowerCase()
    .replace(/\b(pro|business|team|teams plan|enterprise|plus|premium|standard)\b$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[n] ?? n;
}

export interface DuplicateGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/**
 * Groups subscriptions that overlap in function. Each returned group has at
 * least two distinct tools; identical item sets found via two groups are
 * reported once.
 */
export function findDuplicates<T extends { id: string; name: string }>(
  items: T[],
): DuplicateGroup<T>[] {
  const seen = new Set<string>();
  const result: DuplicateGroup<T>[] = [];

  for (const group of FUNCTION_GROUPS) {
    const wanted = new Set(group.tools.map((t) => normalizeToolName(t)));
    const matches = items.filter((i) => wanted.has(normalizeToolName(i.name)));
    const distinctTools = new Set(matches.map((m) => normalizeToolName(m.name)));
    if (distinctTools.size < 2) continue;

    const signature = matches
      .map((m) => m.id)
      .sort()
      .join("|");
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push({ key: group.key, label: group.label, items: matches });
  }
  return result;
}
