/**
 * ★ **一度でも使った人かどうかの目印（Cookie）。**
 *
 * `/` は、初めて来た人（と検索エンジン）には紹介を出し、使ったことがある人は
 * 今までどおり最後のロードマップへ送る（CLAUDE.md 8章「入口」）。
 *
 * サーバーは IndexedDB を読めないので、これが無いと手元にだけロードマップを
 * 持っている人にも一瞬紹介が映る。中身は「使ったことがある」だけで、
 * どのロードマップかは持たない（消えた id へ送ってしまわないように）。
 */
export const RETURNING_COOKIE = "returning";

export function markReturning(): void {
  document.cookie = `${RETURNING_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
}
