"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/** これだけ下げたら閉じる（シートの高さの割合。ただし上限 px） */
const CLOSE_RATIO = 0.25;
const CLOSE_MAX_PX = 120;
/** 素早く払ったら距離が足りなくても閉じる（px/ms） */
const FLICK_VELOCITY = 0.5;

/** 指の下にある要素のうち、上へスクロールできるものがあるか */
function canScrollUp(target: EventTarget | null, panel: HTMLElement): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== panel) {
    if (node.scrollTop > 0) return true;
    node = node.parentElement;
  }
  return false;
}

/** 下から出るシート。編集画面の破壊的操作はすべてこの中に置く（CLAUDE.md 8章） */
export function Sheet({ open, onClose, title, children }: Props) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  /**
   * ★ **下へ払って閉じる。**
   *
   * 下から出るシートは、下へ払えば戻ると思われている（iOS の標準のシートがそう動く）。
   * 効かないと、上の「閉じる」まで指を伸ばすことになる。
   *
   * - **中身が上までスクロールしきっているときだけ**シートを動かす。
   *   途中なら普通にスクロールさせる（一覧を戻している最中に閉じない）
   * - 横の動きが勝ったら何もしない
   * - 入力欄の上からは始めない（文字を選ぶ・カーソルを動かす操作と取り合う）
   *
   * `touchmove` で `preventDefault` するために、React ではなく素の
   * リスナーを `passive: false` で付ける。
   *
   * 位置は `transform` で足す。開閉は Tailwind の `translate`（別のプロパティ）
   * が持っているので、離したら `transform` を消すだけで元に戻るし、
   * 閉じるときはその位置から下へ滑っていく。
   */
  useEffect(() => {
    const el = panel.current;
    if (!el || !open) return;

    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    /** null = まだ決めていない / true = シートを動かす / false = 何もしない */
    let dragging: boolean | null = null;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const target = e.target as Element | null;
      if (
        e.touches.length !== 1 ||
        !t ||
        target?.closest("input, textarea, select, [contenteditable]") ||
        canScrollUp(e.target, el)
      ) {
        dragging = false;
        return;
      }
      startX = t.clientX;
      startY = lastY = t.clientY;
      lastT = e.timeStamp;
      velocity = 0;
      dragging = null;
    };

    const onMove = (e: TouchEvent) => {
      if (dragging === false) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (dragging === null) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        dragging = dy > 0 && Math.abs(dy) > Math.abs(dx);
        if (!dragging) return;
        el.style.transition = "none";
      }

      e.preventDefault();
      const dt = Math.max(1, e.timeStamp - lastT);
      velocity = (t.clientY - lastY) / dt;
      lastY = t.clientY;
      lastT = e.timeStamp;
      el.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };

    const onEnd = () => {
      if (!dragging) {
        dragging = null;
        return;
      }
      dragging = null;
      const moved = lastY - startY;
      el.style.transition = "";
      el.style.transform = "";
      if (moved > Math.min(CLOSE_MAX_PX, el.offsetHeight * CLOSE_RATIO) || velocity > FLICK_VELOCITY) {
        onClose();
      }
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.style.transition = "";
      el.style.transform = "";
    };
  }, [open, onClose]);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[100] ${open ? "pointer-events-auto" : "pointer-events-none"}`}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-[rgba(14,16,20,0.44)] transition-opacity duration-[240ms] ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        aria-modal={open}
        className={`absolute bottom-0 left-1/2 flex max-h-[82vh] w-[min(480px,100%)] flex-col overscroll-contain rounded-t-[18px] border-t border-rule bg-raised pb-[env(safe-area-inset-bottom)] shadow-lift transition-transform duration-[280ms] ease-[cubic-bezier(0.2,0,0,1)] ${
          open ? "translate-x-[-50%] translate-y-0" : "translate-x-[-50%] translate-y-full"
        }`}
      >
        <div className="mx-auto mb-0.5 mt-2.5 h-1 w-[34px] flex-none rounded-full bg-rule-strong" />
        <div className="flex items-center justify-between px-4 pb-2.5 pt-2 text-[0.95rem] font-bold text-ink-title">
          <span>{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-1 py-1 text-[0.8rem] text-ink-soft hover:text-ink"
          >
            閉じる
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
