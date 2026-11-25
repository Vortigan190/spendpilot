import type { MetadataRoute } from "next";

/** Public, indexable pages only. The app itself is behind sign-in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/sign-up`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
