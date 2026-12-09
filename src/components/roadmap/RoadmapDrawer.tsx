"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { CheckIcon } from "@/components/ui/icons";

import {
  CARRY_FLAG,
  CARRY_RETURN_ID,
  SWITCH_ATTEMPTED,
} from "@/components/auth/LoginButton";
import { Sheet } from "@/components/sheets/Sheet";
import { Toast } from "@/components/ui/Toast";
import {
  deleteLocalRoadmap,
  listLocal,
  loadLocalRoadmap,
  saveLocal,
  type LocalSnapshot,
} from "@/lib/db/local";
import { carryLocalRoadmapsToCurrentUser } from "@/lib/roadmaps/carry";
import { newRoadmap } from "@/lib/roadmaps/create";
import { deleteRoadmapOnServer } from "@/lib/roadmaps/remove";
import { createRoadmapSync } from "@/lib/roadmaps/sync";
import { displayTitle } from "@/lib/roadmaps/title";
import { relativeTime } from "@/lib/relative-time";
import type { RoadmapSummary } from "@/types/roadmap";

/** 最後に触った順。触った時刻が無いもの（他端末で作られたもの）は作成日で代用する */
function touchedAt(s: RoadmapSummary): string {
  return s.updatedAt ?? s.createdAt ?? "";
}

/**
 * 固定したものを先頭に、その後は最後に触った順。
 *
 * **固定は「消したくない＝大事」の印**なので、探しにいく回数も多い。
 * 触った順だけだと、しばらく開かないうちに下へ沈む。
 */
function byRecency(a: RoadmapSummary, b: RoadmapSummary): number {
  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
  return touchedAt(b).localeCompare(touchedAt(a));
}

/** 「5冊 · 2冊終了 · 3日前」。数えるのではなく、状態が一目で読めればいい */
/** 全部に印が付いたか。空のロードマップは終わっていない（8章の棚と同じ導出） */
function isFinished(s: RoadmapSummary): boolean {
  return s.totalCount > 0 && s.doneCount === s.totalCount;
}

/**
 * ★ **`showWhen` が false のあいだは時刻を出さない。**
 *
 * 「たった今 / 1分前」は `Date.now()` で決まるので、**サーバーで描いた時点と
 * ブラウザが組み立て直す時点でずれる。** 1分またいだだけで文字が変わり、
 * hydration の不一致になる（実際に出た）。
 *
 * 冊数と進捗は時刻に依存しないので先に出し、**時刻はマウント後に足す。**
 * 抑制（suppressHydrationWarning）で黙らせると、サーバー側の古い文字が
 * そのまま残るので直らない。
 */
function metaLine(s: RoadmapSummary, showWhen: boolean): string {
  const parts: string[] = [];
  if (s.totalCount === 0) {
    parts.push("まだ空");
  } else {
    parts.push(`${s.totalCount}冊`);
    // 走りきったぶんは見出しの印が言うので、ここでは繰り返さない
    if (!isFinished(s)) {
      if (s.doneCount > 0) parts.push(`${s.doneCount}冊終了`);
    }
  }
  const when = showWhen ? relativeTime(touchedAt(s)) : "";
  if (when) parts.push(when);
  return parts.join(" · ");
}

type Props = {
  /** サーバー（Supabase）にあるぶん。ログイン前や未接続なら空 */
  serverSummaries: RoadmapSummary[];
  /** いま開いているルート。一覧で現在地を示す */
  currentId?: string;
};

/**
 * ルートの一覧。左から出るドロワー。
 *
 * **編集画面から直接開けること**が要点で、一覧ページへ戻ってから開き直す形にしない。
 * ルートを行き来しながら組むので、切り替えに画面遷移を挟ませたくない。
 *
 * 中身はサーバーとローカルを突き合わせて出す。同じ id があればローカルを採る
 * （操作のたびに書いているのでローカルの方が新しい）。ローカルにしか無いもの
 * ——ログインする前に作ったもの——も並ぶ。
 */
export function RoadmapDrawer({ serverSummaries, currentId }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [summaries, setSummaries] = useState<RoadmapSummary[]>(serverSummaries);

  /**
   * 時刻を出してよいか。最初の描画では出さない（上の metaLine の理由）。
   *
   * 効果の中で setState すると連鎖描画になるので `useSyncExternalStore` を使う。
   * サーバー側の値は false、ブラウザ側は true と分けて返せる。
   */
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const [confirming, setConfirming] = useState<RoadmapSummary | null>(null);
  /** 削除の最終確認。ロードマップは中の参考書ごと消えるので一段挟む */
  const [confirmedOnce, setConfirmedOnce] = useState(false);
  const [undoable, setUndoable] = useState<{
    summary: RoadmapSummary;
    /** 手元にも持っていた場合の控え。サーバーにしか無いものは null */
    snapshot: LocalSnapshot | null;
  } | null>(null);
  const pending = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      /**
       * 別アカウントへ切り替えた直後なら、手元のぶんを新しい所有者のもとに
       * 作り直してから一覧を出す（lib/roadmaps/carry.ts）。
       * 先に一覧を出すと、持っていく前の状態が一瞬見えてしまう
       */
      if (sessionStorage.getItem(CARRY_FLAG)) {
        sessionStorage.removeItem(CARRY_FLAG);
        sessionStorage.removeItem(SWITCH_ATTEMPTED);

        const { carried, moved } = await carryLocalRoadmapsToCurrentUser();
        if (carried > 0) router.refresh();

        // 切り替える前に開いていたルートの移動先へ送る。
        // 何も言わずに別のルートが表示されるのを避ける
        const returnId = sessionStorage.getItem(CARRY_RETURN_ID);
        sessionStorage.removeItem(CARRY_RETURN_ID);
        const destination = returnId ? moved.get(returnId) : undefined;
        if (destination) {
          router.replace(`/roadmaps/${destination}`);
          return;
        }
      }

      const local = await listLocal();
      if (!alive) return;

      const byId = new Map(serverSummaries.map((s) => [s.id, s]));
      for (const s of local) byId.set(s.id, s);
      setSummaries([...byId.values()].sort(byRecency));
    })();

    return () => {
      alive = false;
    };
  }, [serverSummaries, router]);

  /** 猶予のあいだに画面を離れたら、その場でサーバーからも消す */
  useEffect(
    () => () => {
      if (pending.current) {
        clearTimeout(pending.current.timer);
        void deleteRoadmapOnServer(pending.current.id);
        pending.current = null;
      }
    },
    [],
  );

  const create = useCallback(async () => {
    const roadmap = newRoadmap();
    await saveLocal({ roadmap, books: [] });
    setOpen(false);
    router.push(`/roadmaps/${roadmap.id}`);
  }, [router]);

  /**
   * 固定の切り替え。**手元を先に書き、サーバーへは裏で送る**（5章）。
   * 一覧の見た目もその場で変える。
   */
  const togglePinned = useCallback(async (summary: RoadmapSummary) => {
    const next = !summary.isPinned;
    setSummaries((prev) =>
      prev.map((s) => (s.id === summary.id ? { ...s, isPinned: next } : s)).sort(byRecency),
    );
    setConfirming((c) => (c && c.id === summary.id ? { ...c, isPinned: next } : c));

    const local = await loadLocalRoadmap(summary.id);
    if (local) await saveLocal({ ...local, roadmap: { ...local.roadmap, isPinned: next } });

    await createRoadmapSync({ id: summary.id, shareSlug: summary.shareSlug }).setPinned(next);
  }, []);

  const remove = useCallback(
    async (summary: RoadmapSummary) => {
      setConfirming(null);
      /**
       * **確認の段も戻すこと。**
       * ここはシートを閉じる経路（`onClose`）を通らないので、戻さないと
       * `confirmedOnce` が true のまま残る。**次に別のロードマップを消そうと
       * したとき、いきなり「本当に消しますか？」から始まる。**
       */
      setConfirmedOnce(false);

      const snapshot = await loadLocalRoadmap(summary.id);
      await deleteLocalRoadmap(summary.id);
      setSummaries((prev) => prev.filter((s) => s.id !== summary.id));
      setUndoable({ summary, snapshot });

      const timer = setTimeout(() => {
        pending.current = null;
        setUndoable(null);
        void deleteRoadmapOnServer(summary.id);
      }, 6000);
      pending.current = { id: summary.id, timer };

      // 開いているものを消したら、残っているどれかへ移す
      if (summary.id === currentId) {
        const next = summaries.find((s) => s.id !== summary.id);
        router.push(next ? `/roadmaps/${next.id}` : "/");
      }
    },
    [currentId, router, summaries],
  );

  const undo = useCallback(async () => {
    if (pending.current) {
      clearTimeout(pending.current.timer);
      pending.current = null;
    }
    if (undoable) {
      // サーバーへの削除はまだ走っていないので、手元に書き戻すだけでよい
      if (undoable.snapshot) await saveLocal(undoable.snapshot);
      const restored = undoable.summary;
      setSummaries((prev) => [...prev, restored].sort(byRecency));
    }
    setUndoable(null);
  }, [undoable]);

  return (
    <>
      <button
        type="button"
        aria-label="ロードマップの一覧"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="-ml-1 grid h-8 w-8 flex-none place-items-center rounded-full text-ink-soft hover:bg-sunk hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path
            d="M4 6h16M4 12h16M4 18h16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>

      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-[90] ${open ? "pointer-events-auto" : "pointer-events-none"}`}
      >
        <div
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-[rgba(12,14,18,0.42)] transition-opacity duration-200 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />

        <div
          role="dialog"
          aria-label="ロードマップの一覧"
          aria-modal={open}
          className={`absolute inset-y-0 left-0 flex w-[min(300px,82%)] flex-col border-r border-rule bg-raised shadow-lift transition-transform duration-[240ms] ease-[cubic-bezier(0.2,0,0,1)] ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/*
            **見出しは「ロードマップ一覧」。** 何も書かないと、初めて開いた人には
            これが何の一覧なのか分からない。サービス名は出さない
            （中にいる人には要らない。名乗るのは共有ページだけ）。
          */}
          <h2 className="flex-none px-4 pb-1 pt-4 text-[0.95rem] font-bold text-ink-title">
            ロードマップ一覧
          </h2>
          <ul className="flex-1 overflow-y-auto px-2 pb-3 pt-1">
            {summaries.length === 0 && (
              <li className="px-2 py-6 text-[0.8rem] leading-relaxed text-ink-faint">
                まだ1本もありません。
              </li>
            )}

            {summaries.map((s) => (
              <li key={s.id} className="relative">
                {/* 破壊的操作はここには置かず、シート越しにする（CLAUDE.md 8章） */}
                <button
                  type="button"
                  aria-label={`${displayTitle(s.title)} の設定`}
                  onClick={() => {
                    setConfirmedOnce(false);
                    setConfirming(s);
                  }}
                  className="absolute right-0.5 top-1.5 z-10 grid h-7 w-7 place-items-center rounded-full text-ink-faint hover:bg-deep hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span aria-hidden="true" className="text-[1rem] leading-none">
                    ⋯
                  </span>
                </button>

                <Link
                  href={`/roadmaps/${s.id}`}
                  onClick={() => setOpen(false)}
                  aria-current={s.id === currentId ? "page" : undefined}
                  className={`block rounded-[8px] py-2 pl-2.5 pr-8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    s.id === currentId ? "bg-sunk" : "hover:bg-sunk"
                  }`}
                >
                  <span className="block min-w-0">
                    <span
                      className={`block text-[0.9rem] font-bold leading-[1.4] ${
                        s.title.trim() ? "text-ink-title" : "text-ink-faint"
                      }`}
                    >
                      {s.isPinned && (
                        <span
                          role="img"
                          aria-label="固定中"
                          title="固定中（消せません）"
                          className="mr-1 align-middle text-[0.8rem] text-ink-faint"
                        >
                          📌
                        </span>
                      )}
                      {displayTitle(s.title)}
                      {/*
                        走りきったものには印を付ける。一覧で見分けがつかないと、
                        終わったルートを開いて確かめることになる。
                        朱は経路と進捗（8章）なので、棚の玉と同じ意味で読める。
                      */}
                      {isFinished(s) && (
                        <span
                          role="img"
                          aria-label="すべて終了"
                          title="すべて終了"
                          className="ml-1.5 inline-grid h-[15px] w-[15px] translate-y-[1px] place-items-center rounded-full bg-thread align-middle text-white"
                        >
                          <CheckIcon size={9} />
                        </span>
                      )}
                      {s.isCopy && (
                        <span className="font-sans text-[0.72rem] font-normal text-ink-faint">
                          {s.copiedFromName
                            ? `（${s.copiedFromName}さんのコピー）`
                            : "（コピー）"}
                        </span>
                      )}
                    </span>
                    <span className="mt-[0.1rem] block text-[0.7rem] tabular-nums text-ink-faint">
                      {metaLine(s, mounted)}
                      {s.isPublic ? " · 公開中" : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="border-t border-rule px-3 py-3">
            <button
              type="button"
              onClick={create}
              className="w-full rounded-[9px] border border-rule-strong px-3 py-2.5 text-[0.84rem] text-ink-soft hover:border-accent hover:bg-accent-soft hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              ＋ 新しいロードマップを作る
            </button>
          </div>
        </div>
      </div>

      <Sheet
        open={confirming !== null}
        onClose={() => {
          setConfirming(null);
          setConfirmedOnce(false);
        }}
        title="ロードマップの設定"
      >
        {confirming && (
          <div className="flex flex-col gap-4 px-4 pb-5 pt-1">
            <div className="rounded-[10px] bg-sunk px-3.5 py-3">
              <div className="text-[1rem] font-bold leading-snug text-ink-title">
                {displayTitle(confirming.title)}
              </div>
              <div className="mt-0.5 text-[0.75rem] tabular-nums text-ink-faint">
                参考書 {confirming.totalCount} 冊
              </div>
            </div>

            {confirming.isPublic && !confirming.isPinned && (
              <p className="text-[0.82rem] leading-[1.75] text-ink-faint">
                公開中です。削除すると共有リンクも開けなくなります。
              </p>
            )}

            {/*
              ★ **固定は削除の手前に置く。**

              ⋯ から開いたこのシートは、元は削除だけの場所だった。
              **固定しているあいだは削除を出さない**ので、消せない理由が
              同じ画面で分かる必要がある。
            */}
            <button
              type="button"
              onClick={() => togglePinned(confirming)}
              className="w-full rounded-[10px] border border-rule-strong px-4 py-3 text-[0.88rem] text-ink-soft transition-colors hover:border-accent hover:text-accent-strong"
            >
              {confirming.isPinned ? "固定を解除する" : "固定する"}
            </button>

            {confirming.isPinned ? (
              <p className="text-[0.8rem] leading-relaxed text-ink-faint">
                固定中は削除できません。
              </p>
            ) : (
            <>
            {/*
              **朱は最後の1つだけ。** 入口・確認の箱・ボタンと三重に朱を重ねると
              画面が赤くなるだけで、どれが最後の一手なのか読み取れない。
              入口は静かに（墨の枠）、**危ないのは押す直前だけ朱で言う。**
              朱は経路と進捗の色（規則2）なので、面で使うのはここに絞る。
            */}
            {confirmedOnce ? (
              <>
                <p className="text-[0.84rem] text-ink-soft">本当に消しますか？</p>
                <button type="button" onClick={() => remove(confirming)} className="w-full rounded-[10px] bg-thread px-4 py-3 text-[0.88rem] font-bold text-white transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-thread">
                  消す
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmedOnce(false)}
                  className="w-full py-1.5 text-[0.82rem] text-ink-soft underline underline-offset-[3px] hover:text-ink"
                >
                  やめる
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setConfirmedOnce(true)} className="w-full rounded-[10px] border border-rule-strong px-4 py-3 text-[0.88rem] text-ink-soft transition-colors hover:border-thread hover:text-thread focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-thread">
                  削除する
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="w-full py-1.5 text-[0.82rem] text-ink-soft underline underline-offset-[3px] hover:text-ink"
                >
                  やめる
                </button>
              </>
            )}
            </>
            )}
          </div>
        )}
      </Sheet>

      <Toast
        message={undoable ? `「${displayTitle(undoable.summary.title)}」を削除した` : null}
        onDismiss={() => setUndoable(null)}
        durationMs={6000}
        action={{ label: "取り消す", onClick: undo }}
      />
    </>
  );
}
