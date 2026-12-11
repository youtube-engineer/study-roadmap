"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { listLocal } from "@/lib/db/local";
import { markReturning } from "@/lib/returning";
import type { RoadmapSummary } from "@/types/roadmap";
import { newId } from "@/lib/uuid";

/**
 * 入口。最後に触ったルートを開く。
 *
 * 一覧を独立したページに置かず、ここから直接ルートへ入る。切り替えは
 * 編集画面のドロワーが担うので、間に一覧を挟むと寄り道が1つ増えるだけになる。
 *
 * どれを開くかは IndexedDB を読まないと決まらないので、サーバーでは
 * 決められない。サーバーが持っているぶんも渡してもらって突き合わせる。
 *
 * ★ **`landing` を渡されたら、1本も無いときはそれを出したままにする。**
 * 初めて来た人と検索エンジンには紹介を見せる（`app/page.tsx`）。
 * 手元にロードマップがあればそちらへ送る——Cookie が消えていても、
 * 使っている人を紹介で足止めしない。
 */
export function HomeEntry({
  serverSummaries,
  landing,
}: {
  serverSummaries: RoadmapSummary[];
  landing?: ReactNode;
}) {
  const router = useRouter();
  const hasLanding = landing != null;

  useEffect(() => {
    let alive = true;

    listLocal().then((local) => {
      if (!alive) return;

      const byId = new Map(serverSummaries.map((s) => [s.id, s]));
      for (const s of local) byId.set(s.id, s);

      const recent = [...byId.values()].sort((a, b) =>
        (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? ""),
      )[0];

      if (!recent && hasLanding) return;

      markReturning();
      router.replace(`/roadmaps/${recent ? recent.id : newId()}`);
    });

    return () => {
      alive = false;
    };
  }, [router, serverSummaries, hasLanding]);

  return landing ?? <div className="min-h-dvh" />;
}
