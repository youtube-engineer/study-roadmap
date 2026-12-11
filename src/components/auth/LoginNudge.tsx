"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { requestLogin } from "@/lib/login-intent";

const noop = () => () => {};

/**
 * ★ **最初の1冊を入れた瞬間に、ログインを勧める。**
 *
 * ログインしなくても使えるので、ログインしないまま使い続けると、
 * ブラウザのデータを消した瞬間に全部なくなる。それを知らないまま
 * 何十冊も並べてから失うのが一番つらい。**守るものができた最初の瞬間**に、
 * 大事なこととして一度だけ伝える（端末ごとに一度。`login-intent.ts`）。
 *
 * 中央のポップアップにするのは、シートや帯だと読み流されるため。
 * ただし強制はしないし、急かさない——「このまま使う」で閉じられる（5章）。
 */
export function LoginNudge({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const laterRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    laterRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] grid place-items-center px-6">
      <div onClick={onClose} className="absolute inset-0 bg-[rgba(14,16,20,0.5)]" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="login-nudge-title"
        className="relative w-full max-w-[340px] rounded-[14px] bg-raised px-5 pb-4 pt-5 shadow-lift"
      >
        {/*
          ★ **脅さない。** 以前は朱の「!」と「消えてしまいます」で、警告のように
          読めた。実際に消えることはめったに無いので、言うのは
          「ログインすると確実に残る」が主で、「消えることもある」は添えるだけ。
          印も朱ではなく墨の「i」にする（朱は経路と進捗の色。8章 規則3）。
        */}
        <span
          aria-hidden="true"
          className="grid h-9 w-9 place-items-center rounded-full bg-sunk font-serif text-[1rem] font-bold italic text-ink-soft"
        >
          i
        </span>
        <div
          id="login-nudge-title"
          className="mt-3 text-[1.02rem] font-bold leading-snug text-ink-title"
        >
          ログインすると、データを確実に残せます
        </div>
        <p className="mt-2 text-[0.84rem] leading-[1.75] text-ink-soft">
          いまはこのブラウザの中に保存しています。めったにありませんが、
          ブラウザのデータを消すと見られなくなることがあります。
        </p>
        <p className="mt-1.5 text-[0.84rem] leading-[1.75] text-ink-soft">
          ログインしておけばアカウントに保存されるので、別の端末からも開けます。
        </p>

        <button
          type="button"
          onClick={() => {
            onClose();
            requestLogin();
          }}
          className="mt-5 w-full rounded-[10px] border border-rule-strong bg-raised px-4 py-3 text-[0.92rem] font-medium text-ink-title transition-colors hover:bg-sunk"
        >
          Googleでログイン
        </button>
        <button
          ref={laterRef}
          type="button"
          onClick={onClose}
          className="mt-1.5 w-full py-2 text-[0.82rem] text-ink-soft hover:text-ink"
        >
          このまま使う
        </button>
      </div>
    </div>,
    document.body,
  );
}
