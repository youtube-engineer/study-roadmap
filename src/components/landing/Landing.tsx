import Link from "next/link";

import { SharedStage } from "@/components/roadmap/SharedStage";
import { StartBlankButton } from "@/components/roadmap/StartBlankButton";
import { RakutenCredit } from "@/components/sheets/RakutenCredit";
import { FlagIcon } from "@/components/ui/icons";
import type { LoadedRoadmap, PublicRoadmapEntry } from "@/lib/roadmaps/store";
import { displayTitle } from "@/lib/roadmaps/title";
import { allItems } from "@/types/roadmap";

/** 例として棚を何段まで見せるか。全部出すと縦に長くなって作るボタンが遠のく */
const EXAMPLE_STAGES = 2;

/**
 * ★ **初めて来た人と検索エンジンに見せる入口（`/`）。**
 *
 * 以前の `/` は最後のロードマップへ送るだけの空の画面で、**検索エンジンから
 * 見ると文字が1つも無かった。** 「参考書ロードマップ」で引いても出なかったのはこれ。
 *
 * 作りは共有ページと同じにする（見出しの帯・棚・紐・GOAL）。
 * **宣伝用の別のデザインを作らない。** 機能を並べたカードやアイコンの列は
 * どのサービスにも見える。このアプリの顔は棚と紐なので、
 * 公開されている本物のロードマップをそのまま見せる（OGP と同じ考え。7章）。
 *
 * 文言は短く（8章「画面の文言は短く」）。ただし何のアプリかが文字で
 * 分かる分だけは書く——検索エンジンが読むのは文字だけ。
 */
export function Landing({
  example,
  others,
}: {
  example: LoadedRoadmap | null;
  others: PublicRoadmapEntry[];
}) {
  const bookMap = example ? Object.fromEntries(example.books.map((b) => [b.id, b])) : {};
  const shownStages = example ? example.roadmap.stages.slice(0, EXAMPLE_STAGES) : [];
  const hiddenCount = example
    ? allItems(example.roadmap).length -
      shownStages.reduce((n, s) => n + s.items.length, 0)
    : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-rule px-4 pb-2.5 pt-3">
        {/* タブのアイコンと同じもの。名乗る場所なので、入口ではここにも出す */}
        {/* eslint-disable-next-line @next/next/no-img-element -- 小さな SVG。最適化は要らない */}
        <img src="/icon.svg" alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-[5px]" />
        <span className="text-[0.92rem] font-bold tracking-[0.08em] text-ink-title">
          参考書ロードマップ
        </span>
      </header>

      <div className="px-4 pb-2 pt-6">
        <h1 className="text-[1.6rem] font-semibold leading-[1.35] tracking-[-0.005em] text-ink-title md:text-[1.9rem]">
          参考書を、やる順に並べる。
        </h1>
        {/*
          何をする場所かを、やる操作の言葉で書く（検索して、入れて、並べる）。
          「残しておける」「見せられる」のような効能だけだと、何をするのか浮かばない
        */}
        <p className="mt-2.5 text-[0.9rem] leading-[1.85] text-ink-soft">
          参考書を検索して棚に入れ、やる順に並べるだけ。1冊ごとにメモも残せます。
          <br />
          できたロードマップは、リンクで友だちや先生に見せられます。
        </p>

        {/*
          幅いっぱいにしない。パソコンの広い器だと、端から端までの長い帯になって
          ボタンに見えなかった。共有ページの「コピーして使う」と同じく中身ぶんの幅
        */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          <span className="text-[0.75rem] text-ink-faint">ログイン不要・無料</span>
          <StartBlankButton
            label="ロードマップを作る"
            className="inline-flex items-center rounded-[9px] border border-rule-strong bg-raised px-5 py-2.5 text-[0.92rem] font-medium text-ink-title transition-colors hover:bg-sunk disabled:opacity-70"
          />
        </div>
      </div>

      {example && (
        <section className="pt-6" aria-labelledby="example-title">
          <div className="px-4 pb-3">
            <span className="block font-mono text-[0.68rem] tracking-[0.16em] text-ink-faint">
              EXAMPLE
            </span>
            <h2 id="example-title" className="mt-0.5 text-[1.1rem] font-bold leading-snug text-ink-title">
              <Link
                href={`/r/${example.roadmap.shareSlug}`}
                className="underline-offset-[3px] hover:underline"
              >
                {displayTitle(example.roadmap.title)}
              </Link>
            </h2>
          </div>

          {shownStages.map((stage, index) => (
            <SharedStage
              key={stage.id}
              stage={stage}
              index={index}
              books={bookMap}
              priority={index === 0}
            />
          ))}

          {/* GOAL。共有ページと同じ形 */}
          <div className="relative pl-[46px]">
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
              {example.roadmap.goal && (
                <p className="mt-0.5 text-[1.02rem] font-bold leading-[1.45] text-thread">
                  {example.roadmap.goal}
                </p>
              )}
              <Link
                href={`/r/${example.roadmap.shareSlug}`}
                className="mt-1.5 inline-block text-[0.8rem] text-ink-soft underline underline-offset-[3px] hover:text-ink"
              >
                {hiddenCount > 0 ? `残り${hiddenCount}冊も見る` : "このロードマップを見る"}
              </Link>
            </div>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="px-4 pt-8" aria-labelledby="others-title">
          <h2 id="others-title" className="text-[0.95rem] font-bold text-ink-title">
            公開されているロードマップ
          </h2>
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {others.map((r) => (
              <li key={r.shareSlug}>
                <Link href={`/r/${r.shareSlug}`} className="flex items-baseline gap-3 py-3 hover:bg-sunk">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.92rem] font-bold text-ink-title">
                      {displayTitle(r.title)}
                    </span>
                    {r.goal && (
                      <span className="mt-0.5 block truncate text-[0.78rem] text-thread">{r.goal}</span>
                    )}
                  </span>
                  <span className="flex-none font-mono text-[0.66rem] text-ink-faint">
                    {r.totalCount} 冊
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="px-4 pb-8 pt-8">
        <p className="text-[0.84rem] leading-[1.85] text-ink-soft">
          英検・大学受験・TOEIC・資格試験など、何の参考書でも並べられます。
          人のロードマップはコピーして、自分用に直して使えます。
        </p>
      </section>

      <footer className="mt-auto flex justify-center border-t border-rule px-4 py-3">
        <RakutenCredit />
      </footer>
    </div>
  );
}
