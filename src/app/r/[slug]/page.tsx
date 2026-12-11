import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SharedStage } from "@/components/roadmap/SharedStage";
import { RakutenCredit } from "@/components/sheets/RakutenCredit";
import { CopyRoadmapButton } from "@/components/roadmap/CopyRoadmapButton";
import { StartBlankButton } from "@/components/roadmap/StartBlankButton";
import { FlagIcon } from "@/components/ui/icons";
import { loadSharedRoadmap, type LoadedRoadmap } from "@/lib/roadmaps/store";
import { getSiteUrl } from "@/lib/site-url";
import { allItems } from "@/types/roadmap";
import { displayTitle } from "@/lib/roadmaps/title";

type Props = { params: Promise<{ slug: string }> };

/**
 * 共有ページ。読み取り専用で、SSRで配信して検索エンジン経由の流入も狙う。
 *
 * 公開URL1つ1つが「特定の参考書ルートについてのページ」になる。これが本命の
 * 検索対策なので、クライアント側の描画に依存させない（CLAUDE.md 12章）。
 * dnd-kit はこのページに載らない。参考書を押したときのシートだけは載せる
 * ——メモを読む道が無いと、他人のロードマップを見る意味が薄いため。
 */
/** 検索結果の説明文はおよそこの長さで切られる */
const DESCRIPTION_MAX = 150;

/**
 * ★ **検索に出る文言には、目標と書名を入れる。**
 *
 * 以前は「英語｜参考書ロードマップ」「参考書12冊のロードマップ。」だけで、
 * 何のロードマップなのかが検索結果から読めなかった。タイトルは分野名に
 * なりやすい（6章「goal を title と別に持つ」）ので、目標を足す。
 * 説明文には棚と書名を順番どおりに並べる——**書名で検索した人に当たる。**
 */
function describe(loaded: LoadedRoadmap): { title: string; description: string } {
  const { roadmap, books } = loaded;
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const count = allItems(roadmap).length;
  const name = displayTitle(roadmap.title);
  const goal = roadmap.goal.trim();

  const title = goal ? `${name}｜${goal}（参考書${count}冊）` : `${name}（参考書${count}冊）`;

  const lead = `${goal ? `${goal}までに` : ""}使う参考書${count}冊を、やる順に並べたロードマップ。`;
  const body = roadmap.stages
    .map((stage) => {
      const titles = stage.items.map((i) => bookMap.get(i.bookId)?.title).filter(Boolean);
      if (titles.length === 0) return null;
      return stage.name ? `${stage.name}: ${titles.join("、")}` : titles.join("、");
    })
    .filter(Boolean)
    .join(" → ");
  const full = lead + body;
  const description = full.length > DESCRIPTION_MAX ? `${full.slice(0, DESCRIPTION_MAX - 1)}…` : full;

  return { title, description };
}

/**
 * 構造化データ。**順番のある本のリスト**として渡す（schema.org の ItemList）。
 * 検索エンジンが「本を順に並べたページ」だと読み取れる。
 */
function jsonLd(loaded: LoadedRoadmap, url: string, description: string) {
  const { roadmap, books } = loaded;
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const items = allItems(roadmap)
    .map((i) => bookMap.get(i.bookId))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: displayTitle(roadmap.title),
    description,
    url,
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    numberOfItems: items.length,
    itemListElement: items.map((b, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Book",
        name: b.title,
        ...(b.author ? { author: { "@type": "Person", name: b.author } } : {}),
        ...(b.isbn ? { isbn: b.isbn } : {}),
      },
    })),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await loadSharedRoadmap(slug);
  if (!loaded) return { title: "見つかりませんでした" };
  const { title, description } = describe(loaded);
  const url = `/r/${loaded.roadmap.shareSlug}`;

  return {
    title,
    description,
    openGraph: { title, description, type: "article", url },
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: url },
  };
}

export default async function SharedRoadmapPage({ params }: Props) {
  const { slug } = await params;
  const loaded = await loadSharedRoadmap(slug);
  if (!loaded) notFound();

  const { roadmap, books } = loaded;
  const bookMap = Object.fromEntries(books.map((b) => [b.id, b]));
  const count = allItems(roadmap).length;

  const ld = jsonLd(
    loaded,
    `${getSiteUrl()}/r/${roadmap.shareSlug}`,
    describe(loaded).description,
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <script
        type="application/ld+json"
        // `<` を逃がす。書名や目標に `</script>` が入っていても抜け出させない
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />
      <header className="flex items-center gap-1.5 border-b border-rule px-4 pb-2.5 pt-3">
        {/* 他人のページなので、どこのサービスかが分かるようにする */}
        {/*
          **明朝はやめた。** ここだけ書体が違うと、下に続く棚や見出し
          （角ゴ）と揃わず、同じ画面に見えない。名乗る役目は変わらないので
          大きさと字間で出す（CLAUDE.md 8章 規則3）。
        */}
        {/*
          ★ **押すと入口へ。** 使っている人は最後のロードマップへ、
          初めての人は紹介へ送られる（`app/page.tsx`）。共有リンクから来た本人が
          自分の画面へ戻る道がここしか無かった。
        */}
        <Link
          href="/"
          className="text-[0.92rem] font-bold tracking-[0.08em] text-ink-title hover:opacity-75"
        >
          参考書ロードマップ
        </Link>
        <span className="flex-1" />
        <span className="rounded-full border border-rule px-2.5 py-[0.14em] text-[0.7rem] text-ink-faint">
          閲覧のみ
        </span>
      </header>

      <div className="px-4 pb-1 pt-4">
        <h1 className="mb-2.5 text-[1.45rem] font-semibold leading-[1.35] tracking-[-0.005em] text-ink-title text-balance md:text-[1.75rem]">
          {displayTitle(roadmap.title)}
        </h1>

        {/* 匿名でも共有はできる。名前が出るのはログインしている場合だけ（CLAUDE.md 13章） */}
        {roadmap.authorName && (
          <div className="-mt-0.5 mb-2.5 flex items-center gap-2 text-[0.78rem] text-ink-soft">
            <span
              aria-hidden="true"
              className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-accent-soft text-[0.72rem] font-bold text-accent-strong"
            >
              {roadmap.authorName.slice(0, 1)}
            </span>
            <span>{roadmap.authorName} さんのロードマップ</span>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          {/* タグは今は出さない。テーブルと型は残してあるので、使うときに戻す */}
          <span className="flex-1" />
          <span className="flex-none font-mono text-[0.66rem] text-ink-faint">
            参考書 {count} 冊
          </span>
        </div>
      </div>

      <div className="pb-6 pt-4">
        {/*
          **棚と棚のあいだに余白を置かない。** 読む側は一度に何冊あるかを見たいので、
          縦に入る冊数を優先する。区切りは棚の見出しが付けるので余白は要らないし、
          空けると紐がそこで途切れて1本の経路に見えなくなる（CLAUDE.md 8章）。
        */}
        {roadmap.stages.map((stage, index) => (
          <SharedStage
            key={stage.id}
            stage={stage}
            index={index}
            books={bookMap}
            priority={index === 0}
          />
        ))}

        {/* GOAL */}
        <section className="relative pl-[46px]">
          <span className="absolute left-[15px] top-0 flex h-8 w-[22px] justify-center">
            <span
              aria-hidden="true"
              className="absolute top-0 h-2.5 w-[3px] rounded-sm bg-thread opacity-70"
            />
            <span className="relative z-[2] mt-0.5 grid h-6 w-6 place-items-center self-start rounded-full bg-thread text-white shadow-[0_0_0_4px_var(--raised)]">
              <FlagIcon size={12} />
            </span>
          </span>
          <div className="pt-0.5">
            <span className="block font-mono text-[0.68rem] tracking-[0.16em] text-ink-faint">
              GOAL
            </span>
            {/* 書いてあるときだけ出す。無いロードマップに空行を作らない */}
            {roadmap.goal && (
              <p className="mt-0.5 text-[1.02rem] font-bold leading-[1.45] text-thread md:text-[1.15rem]">
                {roadmap.goal}
              </p>
            )}
          </div>
        </section>
      </div>

      {/*
        ★ **箱に入れない。** 以前は灰色の箱に、中央揃えの説明・幅いっぱいのボタン・
        下線のリンク・「ログイン不要」を縦に積んでいた。フォームの見本のようで、
        棚と紐の画面から浮いていた（「初心者みたい」と言われた）。

        見出し・一行の説明・ボタンを並べるだけにする。**中央に置く**——読み終えた
        ところに来る締めなので、左端だと棚の続きの1行に見えて終わりが分からない。
        区切りは細い線1本。ボタンは幅いっぱいにしない——中身ぶんで足りるし、
        幅いっぱいの塊は圧が強い。
      */}
      <section className="mx-4 mb-8 mt-2 border-t border-rule pt-6 text-center">
        <h2 className="text-[0.95rem] font-bold text-ink-title">このロードマップを使う</h2>
        <p className="mt-1 text-[0.8rem] leading-relaxed text-ink-faint">
          コピーすると、自分用に並べ替えたりメモを足したりできます。ログイン不要。
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <CopyRoadmapButton slug={roadmap.shareSlug} />
          <StartBlankButton className="text-[0.82rem] text-ink-soft underline underline-offset-[3px] hover:text-ink disabled:opacity-70" />
        </div>
      </section>

      {/*
        ★ **コピー元は下に置く。**

        主役はこのロードマップで、出典は添え書き。見出しのすぐ下に置くと、
        名前の次に目へ入って**何のロードマップかより先に出自が目立つ。**
        「元を見る」で着いた先が行き止まりにならないこと（＝遡れること）が
        目的なので、読み終えたところにあれば足りる。

        朱の帯も敷かない。朱は経路と進捗の色で、出典に使うと役割が混ざる（規則2）。
        元が消えた／非公開に戻ったときはリンクだけ消え、文言は残る（6章）。
      */}
      {roadmap.copiedFrom && (
        <p className="mb-4 flex flex-wrap items-baseline justify-center gap-x-2 px-4 text-center text-[0.73rem] text-ink-faint">
          <span>
            {roadmap.copiedFrom.authorName
              ? `${roadmap.copiedFrom.authorName}さんの「${roadmap.copiedFrom.title}」をもとにしています`
              : `「${roadmap.copiedFrom.title}」をもとにしています`}
          </span>
          {roadmap.copiedFrom.shareSlug && (
            <a
              href={`/r/${roadmap.copiedFrom.shareSlug}`}
              className="flex-none text-ink-soft underline underline-offset-2 hover:text-ink"
            >
              元を見る
            </a>
          )}
        </p>
      )}

      <footer className="mt-auto flex justify-center border-t border-rule px-4 py-3">
        <RakutenCredit />
      </footer>
    </div>
  );
}
