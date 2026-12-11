import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site-url";

/**
 * 編集画面（`/roadmaps/…`）はここで塞がない。塞ぐとクローラーがページを
 * 読めず、ページ側の noindex にも気付けない（外からリンクされると
 * 中身なしで索引に載ることがある）。noindex は `roadmaps/[id]/page.tsx`。
 */
export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
