"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { copyRoadmapAction, type CopyResult } from "@/lib/roadmaps/actions";

/**
 * 共有ページの「このロードマップをコピーして使う」。12章の要。
 *
 * ★ **押してから着くまでに間がある。** 元を読み、棚と参考書を新しい所有者の
 * もとに作り直し、匿名サインインまで走る（`copy.ts`）。そのあいだ見た目が
 * 変わらないと、**押せていないのか詰まっているのか読む側に分からない。**
 * 外から来た人が最初に押すボタンなので、ここで迷わせると戻ってこない。
 *
 * 失敗したときも**黙って入口へ送らない**。元が非公開に戻っていた、
 * 消えていた、というのは普通に起きる。何が起きたかを出す。
 */
function Submit() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-[9px] border border-rule-strong bg-raised px-4 py-2.5 text-[0.88rem] font-medium text-ink-title transition-colors hover:bg-sunk disabled:opacity-70"
    >
      {pending ? (
        <span
          aria-hidden
          className="h-[15px] w-[15px] animate-spin rounded-full border-2 border-ink-title/25 border-t-ink-title"
        />
      ) : (
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <rect x="8.5" y="8.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M15.5 5.5v-.5a1.5 1.5 0 00-1.5-1.5H5A1.5 1.5 0 003.5 5v9A1.5 1.5 0 005 15.5h.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
      {pending ? "コピーしています…" : "コピーして使う"}
    </button>
  );
}

export function CopyRoadmapButton({ slug }: { slug: string }) {
  const [state, action] = useActionState<CopyResult, FormData>(copyRoadmapAction, {});

  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <Submit />
      {state.error && (
        <p role="alert" className="mt-2 text-[0.8rem] leading-relaxed text-thread">
          {state.error}
        </p>
      )}
    </form>
  );
}
