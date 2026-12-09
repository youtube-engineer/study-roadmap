"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import { allItems } from "@/types/roadmap";
import type { Book, Roadmap, RoadmapSummary } from "@/types/roadmap";
import { newId } from "@/lib/uuid";

/**
 * ローカルの保存先。**ここが主で、Supabase が従**（CLAUDE.md 5章）。
 *
 * 操作のたびに即座にここへ書き、Supabase へは裏で送る。
 * 体感速度をネットワークから切り離すのが目的なので、書き込みを待たせない。
 *
 * ロードマップは1件が数KBしかないので、差分ではなく**丸ごと書き換える**。
 * 部分更新にすると「どこまで書けたか」の状態が増えて、壊れ方が読めなくなる。
 */

const DB_NAME = "roadmap";

/**
 * スキーマのバージョン。
 *
 * 保存済みの中身にフィールドを足したら、**必ずここを上げて移行を書く**。
 * IndexedDB は各ブラウザに残り続けるので、古い形のレコードが後から出てくる。
 * 実際 createdAt を足したとき、既存レコードで一覧の並べ替えが落ちた。
 *
 * 1 … 初版
 * 2 … Roadmap に createdAt を追加
 * 3 … Roadmap に updatedAt を追加
 * 4 … items を stages でまとめる形にした
 * 5 … Roadmap に goal（終点に出す目標）を追加
 *
 * ★ **足した項目を「無いときの既定値付き」で読むなら、上げなくてよい。**
 * IndexedDB のレコードに決まった形は無いので、項目が増えても古い行は壊れない。
 * 上げるのは**既定値なしで読む項目を足したとき**（createdAt がそうだった）。
 * 版上げは全利用者のブラウザで移行が走るので、要らないなら走らせない。
 * `isPinned` は `?? false` で読んでいるので上げていない。
 */
const DB_VERSION = 5;

interface RoadmapDB extends DBSchema {
  roadmaps: { key: string; value: Roadmap };
  books: { key: string; value: Book };
  meta: { key: string; value: string };
}

let dbPromise: Promise<IDBPDatabase<RoadmapDB>> | null = null;

/**
 * ★ **開くのを待ち続けない。**
 *
 * `openDB` は**返らないことがある**（古い版を開いたままの接続があるなど）。
 * エラーではないので catch にも入らず、そこを待っている画面は
 * **真っ白のまま永久に止まる。** 実際にそうなった。
 *
 * 手元が読めないだけなら、サーバーのぶんで画面は出せる（5章の裏返し）。
 * **止まるくらいなら諦めて先へ進む。**
 */
const OPEN_TIMEOUT_MS = 3000;

function openWithTimeout(): Promise<IDBPDatabase<RoadmapDB>> {
  return Promise.race([
    openDB<RoadmapDB>(DB_NAME, DB_VERSION, dbHandlers),
    new Promise<never>((_, reject) =>
      setTimeout(() => {
        // 次に使うときは開き直す。詰まりが解けていれば通る
        dbPromise = null;
        reject(new Error(`IndexedDB が ${OPEN_TIMEOUT_MS}ms 以内に開きませんでした`));
      }, OPEN_TIMEOUT_MS),
    ),
  ]);
}

function getDb() {
  if (!dbPromise) {
    dbPromise = openWithTimeout();
  }
  return dbPromise;
}

const dbHandlers: Parameters<typeof openDB<RoadmapDB>>[2] = {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          db.createObjectStore("roadmaps", { keyPath: "id" });
          db.createObjectStore("books", { keyPath: "id" });
          db.createObjectStore("meta");
        }

        if (oldVersion < 2) {
          // createdAt を後から足したぶんを埋める。作られた時刻は分からないので、
          // 移行した時刻を入れる。一覧の並び順にしか使わないので実害はない
          const store = tx.objectStore("roadmaps");
          const now = new Date().toISOString();
          for (const roadmap of await store.getAll()) {
            if (!roadmap.createdAt) {
              await store.put({ ...roadmap, createdAt: now });
            }
          }
        }

        // **createdAt を埋めた後に走らせること。** 逆にすると、まだ無い
        // createdAt を読んで updatedAt が空のままになる
        if (oldVersion >= 1 && oldVersion < 3) {
          const store = tx.objectStore("roadmaps");
          for (const roadmap of await store.getAll()) {
            if (!roadmap.updatedAt) {
              await store.put({ ...roadmap, updatedAt: roadmap.createdAt });
            }
          }
        }

        // 棚が無かった頃のものは、全部が1つの棚に入っていたのと同じ。
        // 名前は空にする（勝手に名前を付けない）
        if (oldVersion >= 1 && oldVersion < 4) {
          const store = tx.objectStore("roadmaps");
          for (const roadmap of await store.getAll()) {
            if (roadmap.stages) continue;
            const legacy =
              (roadmap as unknown as { items?: Roadmap["stages"][number]["items"] }).items ?? [];
            await store.put({
              ...roadmap,
              stages: [{ id: newId(), name: "", items: legacy }],
            });
          }
        }

        // goal は後から足したので、それ以前のものには無い。
        // 空文字で埋める（勝手に目標を作らない）
        if (oldVersion >= 1 && oldVersion < 5) {
          const store = tx.objectStore("roadmaps");
          for (const roadmap of await store.getAll()) {
            if (typeof roadmap.goal === "string") continue;
            await store.put({ ...roadmap, goal: "" });
          }
        }

      },

      /**
       * ★ **古い版を開いたままのタブがあると、版上げが止まる。**
       *
       * 止まると `openDB` が永久に返らず、そこを待っている画面が
       * **読み込みのまま固まる**（真っ白のまま動かない）。エラーではないので
       * `withDb` の catch にも引っかからない。実際にこれで固まった。
       *
       * `blocking` は**止めている側**で呼ばれる。そこで閉じれば通る。
       * 閉じたあとは使えないので、次に使うときに開き直させる。
       */
      blocking(_current, _blocked, event) {
        (event.target as IDBDatabase | null)?.close();
        dbPromise = null;
      },

      /** それでも止まっているとき。原因が分かるように残す */
      blocked(currentVersion, blockedVersion) {
        console.warn(
          `[local] 別のタブが古い版(${currentVersion})を開いたままで、` +
            `版${blockedVersion}へ上げられません`,
        );
      },

      /** ブラウザに接続を切られたら、次に使うときに開き直す */
      terminated() {
        dbPromise = null;
      },
};

/**
 * IndexedDB が使えない環境がある（プライベートウィンドウ、ストレージを止めている設定）。
 * その場合は保存を諦めてメモリだけで動かす。落とすほどのことではない。
 */
async function withDb<T>(fn: (db: IDBPDatabase<RoadmapDB>) => Promise<T>): Promise<T | null> {
  try {
    return await fn(await getDb());
  } catch (e) {
    console.warn("[local] IndexedDB が使えません", e);
    return null;
  }
}

export type LocalSnapshot = { roadmap: Roadmap; books: Book[] };

function toSummary(roadmap: Roadmap): RoadmapSummary {
  const items = allItems(roadmap);
  return {
    id: roadmap.id,
    title: roadmap.title,
    tags: roadmap.tags,
    isPublic: roadmap.isPublic,
    isPinned: roadmap.isPinned ?? false,
    shareSlug: roadmap.shareSlug,
    totalCount: items.length,
    doneCount: items.filter((i) => i.isDone).length,
    createdAt: roadmap.createdAt,
    updatedAt: roadmap.updatedAt,
    copiedFromName: roadmap.copiedFrom?.authorName ?? null,
    isCopy: roadmap.copiedFrom !== null,
  };
}

/** 一覧。ネットワークを待たずに出せるのがこの層を持つ理由（CLAUDE.md 10章） */
export async function listLocal(): Promise<RoadmapSummary[]> {
  const rows = await withDb((db) => db.getAll("roadmaps"));
  return (rows ?? []).map(toSummary);
}

/** 1本ぶんを中身ごと読む */
export async function loadLocalRoadmap(id: string): Promise<LocalSnapshot | null> {
  return withDb(async (db) => {
    const roadmap = await db.get("roadmaps", id);
    if (!roadmap) return null;

    const bookIds = [...new Set(allItems(roadmap).map((i) => i.bookId))];
    const books = (await Promise.all(bookIds.map((bookId) => db.get("books", bookId)))).filter(
      (b): b is Book => b !== undefined,
    );

    return { roadmap, books };
  });
}

/** 現在の状態を丸ごと書く。操作のたびに呼ばれる */
export async function saveLocal({ roadmap, books }: LocalSnapshot): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(["roadmaps", "books"], "readwrite");
    await Promise.all([
      // 触った時刻はここで打つ。書いた瞬間が「最後に触った時刻」そのもの
      tx.objectStore("roadmaps").put({ ...roadmap, updatedAt: new Date().toISOString() }),
      ...books.map((book) => tx.objectStore("books").put(book)),
      tx.done,
    ]);
  });
}

/** 本人による明示的な削除。ここで消したものは戻らない */
export async function deleteLocalRoadmap(id: string): Promise<void> {
  await withDb((db) => db.delete("roadmaps", id));
}

/**
 * 手元のものを全部消す。**ログアウトで呼ぶ。**
 *
 * 理由は2つある。
 *  - 別のアカウントの記録を端末に残さない（他人がその端末を使うことがある）
 *  - 残すと、次に匿名で書き始めたときに**所有者の違う行**へ書こうとして
 *    RLS に弾かれ続ける。手元では動いて見えるのにサーバーには何も入らない、
 *    という一番たちの悪い壊れ方になる
 */
export async function clearLocal(): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(["roadmaps", "books", "meta"], "readwrite");
    await Promise.all([
      tx.objectStore("roadmaps").clear(),
      tx.objectStore("books").clear(),
      tx.objectStore("meta").clear(),
      tx.done,
    ]);
  });
}
