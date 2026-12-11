import type { MetadataRoute } from "next";

import { listPublicRoadmaps } from "@/lib/roadmaps/store";
import { getSiteUrl } from "@/lib/site-url";

/**
 * 検索エンジンに渡す一覧。入口と、公開中のロードマップの共有ページ。
 *
 * 共有ページは1つ1つが「特定の参考書の順番についてのページ」で、
 * 検索対策の本命（CLAUDE.md 12章）。リンクを辿るだけでは見つからないので、
 * ここで知らせる。**中身の無いもの（参考書0冊）は載せない。**
 *
 * 件数の上限は1ファイル5万件（仕様）。そこに近づいたら generateSitemaps で分ける。
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const publics = await listPublicRoadmaps({ limit: 50000 });

  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    ...publics.map((r) => ({
      url: `${base}/r/${r.shareSlug}`,
      lastModified: r.createdAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
