"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import { TrashIcon } from "./icons";

/**
 * ★ **削除は「ボタン → 確認のポップアップ」のよくある形にそろえる。**
 *
 * 以前は、押すとシートの中身が「本当に消しますか？」に切り替わる形
 * （ロードマップ・棚）と、確認なしで即外して取り消しの帯を出す形（参考書）が
 * 混ざっていた。**押しても何も出てこないので、効いたのか分からなかった。**
 * 3つとも同じボタンと同じポップアップにする。取り消しの帯はそのまま残す
 * （確認を通っても押し間違いは起きる）。
 *
 * 色は朱。朱は経路と進捗の色（8章 規則3）だが、削除の確認は前から朱で言っていた。
 */
export function DeleteButton({
  onClick,
  children,
  fullWidth = true,
}: {
  onClick: () => void;
  children: ReactNode;
  /** false なら中身ぶんの幅（参考書のシートでは右に寄せて置く） */
  fullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${fullWidth ? "flex w-full px-4 py-3" : "inline-flex px-3.5 py-2.5"} items-center justify-center gap-1.5 rounded-[10px] border border-thread/45 text-[0.88rem] font-medium text-thread transition-colors hover:bg-thread-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-thread`}
    >
      <TrashIcon />
      {children}
    </button>
  );
}

const noop = () => () => {};

/**
 * 確認のポップアップ。画面の中央に出す。
 *
 * - **`body` へ portal で出す。** シートは `transform` で動いているので、
 *   その中に `fixed` を置くとシート基準になって画面の中央に来ない
 * - Esc は**ポップアップだけ**を閉じる。シートも Esc を見ているので、
 *   捕捉段階で止めないとシートまで一緒に閉じる
 * - 最初に「キャンセル」へ焦点を置く。Enter の押し間違いで消さない
 */
export function ConfirmDeleteDialog({
  open,
  title,
  message,
  confirmLabel = "削除",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onCancel]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] grid place-items-center px-6">
      <div onClick={onCancel} className="absolute inset-0 bg-[rgba(14,16,20,0.5)]" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-[320px] rounded-[14px] bg-raised px-5 pb-4 pt-5 shadow-lift"
      >
        <div className="text-[1rem] font-bold leading-snug text-ink-title">{title}</div>
        {message && (
          <div className="mt-2 text-[0.84rem] leading-[1.7] text-ink-soft">{message}</div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-[10px] border border-rule-strong px-3 py-2.5 text-[0.88rem] text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-[10px] bg-thread px-3 py-2.5 text-[0.88rem] font-bold text-white transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-thread"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
