/**
 * UUID（v4）を作る。**`crypto.randomUUID()` を直接呼ばないこと。**
 *
 * `randomUUID` は**安全な接続（https / localhost）でしか生えていない。**
 * スマホの実機から `http://192.168.x.x:3000` で開発サーバーを開くと
 * `crypto.randomUUID is not a function` で止まる（参考書を追加できなかった）。
 * `getRandomValues` はどこでも使えるので、無いときはそちらで組み立てる。
 */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // 版 4
  b[8] = (b[8] & 0x3f) | 0x80; // 変種 10xx
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
