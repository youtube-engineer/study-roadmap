/**
 * 見出しの外から「ログインを始めて」と頼むための合図。
 *
 * ログインの手順（持ち込みの目印・昇格を試すかどうか）は `LoginButton` の
 * `login` にしか無い。別の場所から `startGoogleLogin` を直接呼ぶと、その手順を
 * 飛ばして**ログイン前に作ったものが持ち込まれない**（14章）。
 * なので外からは合図だけ送り、実際の手順は `LoginButton` に走らせる。
 */
export const START_LOGIN_EVENT = "roadmap:start-login";

export function requestLogin(): void {
  window.dispatchEvent(new Event(START_LOGIN_EVENT));
}

/** 「最初の1冊でログインを勧める」を一度出したか。端末ごとに一度だけ */
const NUDGE_KEY = "login-nudge-shown";

export function nudgeShown(): boolean {
  try {
    return localStorage.getItem(NUDGE_KEY) === "1";
  } catch {
    return true;
  }
}

export function markNudgeShown(): void {
  try {
    localStorage.setItem(NUDGE_KEY, "1");
  } catch {
    /* 使えない環境では毎回出ないだけ */
  }
}
