"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { getSiteUrl } from "@/lib/site-url";
import { displayTitle } from "@/lib/roadmaps/title";

import { Sheet } from "./Sheet";

type Props = {
  open: boolean;
  onClose: () => void;
  isPublic: boolean;
  onChangePublic: (next: boolean) => void;
  shareSlug: string;
  title: string;
  bookCount: number;
};

export function ShareSheet({
  open,
  onClose,
  isPublic,
  onChangePublic,
  shareSlug,
  title,
  bookCount,
}: Props) {
  const [copied, setCopied] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  // 閉じたら「コピーした」の表示を戻す
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setCopied(false);
  }

  // オリジンをブラウザから読むとSSRの出力と食い違うので、ビルド時に決まる値を使う
  const origin = getSiteUrl();

  /**
   * 絵を作り直させるための目印。
   * 名前や冊数を変えた直後に、前の絵が残って見えるのを防ぐ。
   */
  const ogVersion = `${bookCount}-${title.length}`;
  const path = `/r/${shareSlug}`;
  const absoluteUrl = () => new URL(path, origin).toString();
  const displayUrl = `${origin}${path}`.replace(/^https?:\/\//, "");

  const shareText = `${displayTitle(title)}｜参考書${bookCount}冊のロードマップ`;

  /**
   * 共有先。
   *
   * X と LINE はURLを渡せば投稿画面が開く。**Instagram にはそれが無い**ので、
   * 端末の共有メニュー（navigator.share）から渡す。そこに Instagram が並ぶ。
   *
   * 楽天ウェブサービス規約 第8条4項の「楽天以外へのリンクを置かない」は
   * ウェブサービスを使っている部分——検索シート——にかかる。この画面は
   * 書誌データを出していないので対象外。
   */
  const openIntent = (href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
  };

  const shareToX = () =>
    openIntent(
      `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(absoluteUrl())}`,
    );

  const shareToLine = () =>
    openIntent(
      `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(absoluteUrl())}`,
    );

  /** 端末の共有メニュー。使えない環境ではURLのコピーに落とす */
  const shareToDevice = async () => {
    const url = absoluteUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: displayTitle(title), text: shareText, url });
        return;
      } catch {
        // 共有せずに閉じただけのこともあるので、失敗として扱わない
        return;
      }
    }
    await copy();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(absoluteUrl());
    } catch {
      fieldRef.current?.select();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <Sheet open={open} onClose={onClose} title="共有">
      <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-5 pt-1">
        <button
          type="button"
          aria-pressed={isPublic}
          onClick={() => onChangePublic(!isPublic)}
          className={`flex w-full items-start gap-2.5 rounded-[11px] border px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            isPublic ? "border-accent/40 bg-accent-soft" : "border-rule bg-sunk"
          }`}
        >
          <span
            aria-hidden="true"
            className={`relative mt-0.5 h-[22px] w-[38px] flex-none rounded-full transition-colors duration-200 ${
              isPublic ? "bg-accent" : "bg-rule-strong"
            }`}
          >
            <span
              className={`absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-white transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                isPublic ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[0.86rem] font-medium">
              リンクを公開する
            </span>
            <span className="text-[0.74rem] leading-relaxed text-ink-faint">
              {isPublic ? "リンクを知っている人が見られます" : "自分だけが見られます"}
            </span>
          </span>
        </button>

        <div
          className={`flex flex-col gap-4 transition-opacity duration-200 ${
            isPublic ? "" : "pointer-events-none opacity-40"
          }`}
        >
          <div className="flex gap-2">
            <input
              ref={fieldRef}
              readOnly
              value={displayUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-[9px] border border-rule bg-sunk px-2.5 py-2 zoom-safe font-mono text-[0.78rem] text-ink-soft outline-none"
            />
            <button
              type="button"
              onClick={copy}
              disabled={!isPublic}
              className={`flex-none rounded-[9px] px-4 text-[0.81rem] font-medium text-accent-ink ${
                copied ? "bg-thread" : "bg-accent hover:bg-accent-strong"
              }`}
            >
              {copied ? "コピーした" : "コピー"}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/*
              **X と LINE はそれぞれの色で出す。** 墨の枠だけだと3つが同じ顔に並び、
              どれが何かを文字で読むことになる。共有先の色は相手のもので、
              画面の朱（経路と進捗）とは役割が混ざらない（Google ログインの色と同じ扱い）。
            */}
            <ShareTarget
              label="X"
              icon={<XLogo />}
              onClick={shareToX}
              disabled={!isPublic}
              className="bg-[#0f1419] text-white hover:bg-black"
            />
            <ShareTarget
              label="LINE"
              icon={<LineLogo />}
              onClick={shareToLine}
              disabled={!isPublic}
              className="bg-[#06c755] text-white hover:bg-[#05b34c]"
            />
            <ShareTarget
              label="その他"
              icon={<MoreIcon />}
              onClick={shareToDevice}
              disabled={!isPublic}
              className="border border-rule-strong text-ink-soft hover:border-accent hover:bg-accent-soft hover:text-accent-strong"
            />
          </div>

          <div>
            <div className="mb-1.5 text-[0.73rem] text-ink-faint">SNSでの表示</div>

            {/*
              ★ **本物の画像を出す。**
              ここは以前、色帯を並べた手描きの模造だった。実物と無関係なので
              絵を作り替えても変わらず、**貼る前に確かめる**という役目を
              果たしていなかった。`/r/<slug>/opengraph-image` がSNSに渡る絵そのもの。

              比率は 1200:630。X の大きい画像のカードと同じ並びにして、
              下に出どころ・名前・説明を置く。
            */}
            <div className="overflow-hidden rounded-[11px] border border-rule bg-sunk">
              {isPublic ? (
                /*
                  next/image は使わない。**これは最適化する対象ではなく、
                  SNSに渡る絵そのものを等倍で確かめるためのもの。**
                  シートを開いたときにだけ読む（lazy）ので初回表示にも効かない。
                */
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/r/${shareSlug}/opengraph-image?v=${ogVersion}`}
                  alt="SNSに貼ったときに出る画像"
                  width={1200}
                  height={630}
                  loading="lazy"
                  className="block aspect-[1200/630] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[1200/630] w-full place-items-center bg-deep px-4 text-center text-[0.74rem] leading-relaxed text-ink-faint">
                  公開すると表示されます
                </div>
              )}
              <div className="flex min-w-0 flex-col gap-[0.12rem] border-t border-rule px-3 py-2.5">
                <div className="truncate font-mono text-[0.66rem] text-ink-faint">
                  {displayUrl}
                </div>
                <div className="truncate text-[0.88rem] font-bold leading-snug text-ink-title">
                  {displayTitle(title)}
                </div>
                <div className="text-[0.72rem] text-ink-soft">参考書{bookCount}冊のロードマップ</div>
              </div>
            </div>
          </div>

          <a
            href={`/r/${shareSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full rounded-[10px] border border-rule-strong px-4 py-2.5 text-center text-[0.85rem] text-ink-soft hover:border-accent hover:bg-accent-soft hover:text-accent-strong"
          >
            公開ページを見る
          </a>
        </div>
      </div>
    </Sheet>
  );
}

function ShareTarget({
  label,
  icon,
  onClick,
  disabled,
  className,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled: boolean;
  className: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-[9px] px-2 py-2.5 text-[0.78rem] font-bold leading-tight transition-colors disabled:cursor-default disabled:opacity-40 ${className}`}
    >
      {icon}
      {label}
    </button>
  );
}

function XLogo() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LineLogo() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor">
      <path d="M12 3C6.48 3 2 6.6 2 11.04c0 3.98 3.55 7.31 8.35 7.94.33.07.77.22.88.5.1.25.07.65.03.9l-.14.86c-.04.25-.2.99.87.54 1.07-.45 5.76-3.39 7.86-5.8C21.3 14.4 22 12.8 22 11.04 22 6.6 17.52 3 12 3z" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path
        d="M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
