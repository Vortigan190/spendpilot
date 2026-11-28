import type { MetadataRoute } from "next";
import { companyReady } from "@/lib/company";
import { env } from "@/server/lib/env";

/** Public, indexable pages only. The app itself is behind sign-in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.NEXT_PUBLIC_APP_URL;
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/security`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/sign-up`, changeFrequency: "yearly", priority: 0.5 },
    // The legal pages exist only once the company details are filled in.
    ...(companyReady()
      ? [
          { url: `${base}/privacy`, changeFrequency: "yearly" as const, priority: 0.3 },
          { url: `${base}/terms`, changeFrequency: "yearly" as const, priority: 0.3 },
        ]
      : []),
  ];
}
