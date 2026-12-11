import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { Landing } from "@/components/landing/Landing";
import { HomeEntry } from "@/components/roadmap/HomeEntry";
import { RETURNING_COOKIE } from "@/lib/returning";
import { listPublicRoadmaps, loadOwnSummaries, loadSharedRoadmap } from "@/lib/roadmaps/store";

/**
 * 検索結果に出る文言。**何のアプリかを、検索で打たれる語で書く。**
 * 「参考書 順番」「参考書 ロードマップ 作成」「英検 参考書 ルート」あたり。
 */
export const metadata: Metadata = {
  title: { absolute: "参考書ロードマップ｜参考書をやる順番に並べて共有できる" },
  description:
    "英検・大学受験・資格の参考書を、やる順番に棚へ並べて残せるアプリ。メモを付けてリンクで共有でき、人のロードマップをコピーして使えます。ログイン不要・無料。",
  alternates: { canonical: "/" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const code = typeof params.code === "string" ? params.code : null;

  /**
   * ★ **認可コードが入口に落ちてきたら、交換する画面へ渡す。**
   *
   * Supabase は `redirectTo` が**許可リスト（Redirect URLs）に無いと、
   * 黙って Site URL に差し替える。** そうなるとコードは `/auth/callback`
   * ではなく `/` に届き、誰も交換しないまま捨てられる——
   * 「ログインしたのにログインのままだ」という形で現れる。
   *
   * 本来の直し方は許可リストに入れること（localhost を入れ忘れると、
   * 手元でログインしたのに本番へ飛ばされる）。ここはその取りこぼしを
   * 拾うための受け皿で、**設定の代わりにはならない。**
   */
  if (code) {
    const query = new URLSearchParams({ code, next: "/" });
    redirect(`/auth/callback?${query.toString()}`);
  }

  const [serverSummaries, cookieStore] = await Promise.all([loadOwnSummaries(), cookies()]);

  /**
   * ★ **使ったことがある人は、今までどおり最後のロードマップへ送る。**
   * 紹介を出すのは初めて来た人（と検索エンジン）だけ。
   * サーバーは IndexedDB を読めないので、Cookie を目印にする（`lib/returning.ts`）。
   */
  if (serverSummaries.length > 0 || cookieStore.has(RETURNING_COOKIE)) {
    return <HomeEntry serverSummaries={serverSummaries} />;
  }

  const publics = await listPublicRoadmaps({ limit: 9, minBooks: 3 });
  const example = publics[0] ? await loadSharedRoadmap(publics[0].shareSlug) : null;

  return (
    <HomeEntry
      serverSummaries={serverSummaries}
      landing={<Landing example={example} others={publics.slice(1)} />}
    />
  );
}
