"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes, MouseEvent } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  CollisionDetection,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { RoadmapSensor } from "@/lib/dnd/roadmap-sensor";
import type { Book, RoadmapStage } from "@/types/roadmap";

import { BookSpine } from "./BookSpine";
import { Shelf } from "./Shelf";
import type { ShelfHandlers } from "./Shelf";

/** 空の棚にも落とせるようにするための目印 */
const DROP_PREFIX = "drop:";

export type RoadmapListProps = ShelfHandlers & {
  stages: RoadmapStage[];
  books: Record<string, Book>;
  /** 参考書を（別の棚かもしれない）位置へ移す。toIndex が null なら末尾 */
  onMoveItem: (itemId: string, toStageId: string, toIndex: number | null) => void;
  /** 棚の並び替え */
  onReorderStages: (activeId: string, overId: string) => void;
};

/**
 * ★ **掴んでいるものによって、当たり判定の相手を絞る。**
 *
 * 棚の中には本と「空の棚に落とす先」と棚そのものが入れ子で重なっている。
 * 全部を相手にすると、**棚を動かしている最中に本や落とし先を拾って
 * 行き先が細かく揺れる**（棚の移動がぎこちなかった原因）。
 *
 * - 棚を掴んでいる … 棚だけを見る。中心が近いものへ
 * - 本を掴んでいる … 棚そのものは見ない。指の下の本を優先し、
 *   本の無い所なら落とし先（その棚の末尾）
 */
const collision: CollisionDetection = (args) => {
  const type = args.active.data.current?.type;

  if (type === "stage") {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => c.data.current?.type === "stage",
      ),
    });
  }

  const hits = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      (c) => c.data.current?.type !== "stage",
    ),
  });
  const onBook = hits.filter(
    (h) => h.data?.droppableContainer?.data.current?.type === "item",
  );
  return onBook.length > 0 ? onBook : hits;
};

/** 落ちた先がどの棚か。本の上なら本の棚、落とし先ならその棚 */
function stageOf(over: DragOverEvent["over"]): string | undefined {
  if (!over) return undefined;
  const id = String(over.id);
  if (id.startsWith(DROP_PREFIX)) return id.slice(DROP_PREFIX.length);
  return over.data.current?.stageId as string | undefined;
}

/**
 * 棚ごと並べ替えられるようにする層。
 *
 * **1つの DndContext が棚と参考書の両方を見る。** 別々にすると、棚をまたいで
 * 本を動かすときに「どの棚へ落ちたか」が分からなくなる。
 *
 * dnd-kit は初回表示に不要なので、呼び出し側で遅延読み込みしている（10章）。
 */
export function SortableRoadmap({
  stages,
  books,
  onMoveItem,
  onReorderStages,
  ...handlers
}: RoadmapListProps) {
  const [active, setActive] = useState<{ type: "stage" | "item"; id: string } | null>(null);
  /**
   * 最後に掴んだものの種類。**離したあとも残す。** `active` は離した瞬間に
   * 空になるが、着地のアニメーションはその後に走るので、そこで種類が要る。
   */
  const [lastType, setLastType] = useState<"stage" | "item">("item");

  /**
   * ★ **棚をまたぐあいだは、手元の並びを先に動かして見せる。**
   *
   * 離すまで元の棚に置いたままだと、**行き先の棚に場所が空かず、影（薄く
   * 残る本）も出ない。** 同じ棚の中では出るのに、別の棚へ持っていくときだけ
   * どこに入るのか分からなかった。
   *
   * 掴んでいるあいだだけの写しで、離したときに `onMoveItem` で確定する。
   * やめたとき（Esc・外へ落とした）は写しを捨てるだけで元に戻る。
   */
  const [preview, setPreview] = useState<RoadmapStage[] | null>(null);
  const view = preview ?? stages;

  // センサーは1つだけ登録する。2つ登録すると後勝ちで上書きされて無言で壊れる（9章）
  const sensors = useSensors(
    useSensor(RoadmapSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const type = (a.data.current?.type as "stage" | "item" | undefined) ?? "item";
    setActive({ type, id: String(a.id) });
    setLastType(type);
    if (type === "item") setPreview(stages);
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (a.data.current?.type !== "item" || !over) return;
    const activeId = String(a.id);
    const toStageId = stageOf(over);
    if (!toStageId) return;

    setPreview((prev) => {
      const base = prev ?? stages;
      const from = base.find((s) => s.items.some((i) => i.id === activeId));
      const to = base.find((s) => s.id === toStageId);
      // 同じ棚の中は SortableContext が自分で場所を空ける
      if (!from || !to || from.id === to.id) return prev;

      const item = from.items.find((i) => i.id === activeId)!;
      const overIndex = to.items.findIndex((i) => i.id === String(over.id));
      let at = to.items.length;
      if (overIndex >= 0) {
        // 指が本の右半分にあれば、その本の後ろへ
        const pointer = a.rect.current.translated;
        const right =
          pointer !== null && pointer.left + pointer.width / 2 > over.rect.left + over.rect.width / 2;
        at = overIndex + (right ? 1 : 0);
      }

      return base.map((s) => {
        if (s.id === from.id) return { ...s, items: s.items.filter((i) => i.id !== activeId) };
        if (s.id === to.id) {
          const next = [...s.items];
          next.splice(at, 0, item);
          return { ...s, items: next };
        }
        return s;
      });
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const base = preview ?? stages;
    setActive(null);
    setPreview(null);
    if (!over) return;

    const activeType = a.data.current?.type as "stage" | "item" | undefined;
    const activeId = String(a.id);
    const overId = String(over.id);

    if (activeType === "stage") {
      if (over.data.current?.type === "stage" && overId !== activeId) {
        onReorderStages(activeId, overId);
      }
      return;
    }

    // 写しの上で、いまどの棚の何番目にいるか
    const stage = base.find((s) => s.items.some((i) => i.id === activeId));
    if (!stage) return;
    let index = stage.items.findIndex((i) => i.id === activeId);

    // 同じ棚の中で別の本の上に落ちた。その本の位置へ
    if (overId !== activeId && over.data.current?.stageId === stage.id) {
      const overIndex = stage.items.findIndex((i) => i.id === overId);
      if (overIndex >= 0) index = overIndex;
    }
    onMoveItem(activeId, stage.id, index);
  };

  const activeItem =
    active?.type === "item"
      ? view.flatMap((s) => s.items).find((i) => i.id === active.id)
      : null;
  const activeBook = activeItem ? books[activeItem.bookId] : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      /*
        **自動スクロールは端ぎりぎりまで効かせない。**
        既定だと縁の2割で走り出すので、**一番左（右）の本を持ち上げた瞬間に
        棚が動いて、掴んだものが飛んだように見える。**
      */
      autoScroll={{ threshold: { x: 0.08, y: 0.12 }, acceleration: 6 }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragCancel={() => {
        setActive(null);
        setPreview(null);
      }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={view.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        {view.map((stage, index) => (
          <SortableStage
            key={stage.id}
            stage={stage}
            index={index}
            books={books}
            {...handlers}
          />
        ))}
      </SortableContext>

      <DragOverlay
        /*
          ★ **棚を掴んでいるときは離したときのアニメーションを切る。**
          このアニメーションは、走っているあいだ掴んでいたもの本体を
          透明にする（重ね絵の方が着地するので、本体は隠す作り）。棚は重ね絵を
          使わず本体が動いているので、**離した瞬間に棚が約0.2秒消えていた。**
        */
        dropAnimation={
          lastType === "item" ? { duration: 180, easing: "cubic-bezier(0.2,0,0,1)" } : null
        }
      >
        {/*
          掴んでいるあいだは**少し大きくする。** 指の下にあるので、
          大きさが変わらないと掴めたのかどうか分からない。
        */}
        {activeItem && activeBook ? (
          <div className="book-lift">
            <BookSpine item={activeItem} book={activeBook} overlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function SortableStage({
  stage,
  index,
  books,
  ...handlers
}: { stage: RoadmapStage; index: number; books: Record<string, Book> } & ShelfHandlers) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
    data: { type: "stage" },
  });

  /** 空の棚にも落とせるようにする */
  const { setNodeRef: setDropRef } = useDroppable({
    id: `${DROP_PREFIX}${stage.id}`,
    data: { type: "stage-drop", stageId: stage.id },
  });

  /**
   * **動かした直後のクリックを捨てる。** 玉は押せば棚の終了を切り替えるので、
   * 棚を動かして指を離した瞬間のクリックで終了が切り替わってしまう。
   */
  const justDragged = useRef(false);
  useEffect(() => {
    if (isDragging) {
      justDragged.current = true;
      return;
    }
    if (!justDragged.current) return;
    const t = setTimeout(() => (justDragged.current = false), 250);
    return () => clearTimeout(t);
  }, [isDragging]);

  const swallowClick = {
    onClickCapture: (e: MouseEvent) => {
      if (justDragged.current) e.stopPropagation();
    },
  };

  return (
    <div
      ref={setNodeRef}
      /*
        **`Translate` で動かす。** `Transform` は縦横の拡大も載せるので、
        高さの違う棚どうしを入れ替えると一瞬つぶれて見える。
      */
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative pb-5 md:pb-7 ${
        /*
          **掴んだ棚は持ち上げて見せる。** 薄くすると、指についてくる方が
          消えかけて見える（ここは DragOverlay を使っていないので、動くのは本体）。
        */
        isDragging ? "z-20 rounded-xl bg-raised shadow-lift" : ""
      }`}
    >
      <Shelf
        stage={stage}
        index={index}
        beadProps={{ ...listeners, ...attributes, ...swallowClick } as HTMLAttributes<HTMLDivElement>}
        handleProps={{ ...listeners, ...swallowClick } as HTMLAttributes<HTMLDivElement>}
        dragging={isDragging}
        shelfDropRef={setDropRef}
        {...handlers}
      >
        <SortableContext
          items={stage.items.map((i) => i.id)}
          strategy={horizontalListSortingStrategy}
        >
          {stage.items.map((item) => {
            const book = books[item.bookId];
            if (!book) return null;
            return (
              <SortableBook
                key={item.id}
                stageId={stage.id}
                item={item}
                book={book}
                onOpen={handlers.onOpenItem}
              />
            );
          })}
        </SortableContext>
      </Shelf>
    </div>
  );
}

function SortableBook({
  stageId,
  item,
  book,
  onOpen,
}: {
  stageId: string;
  item: RoadmapStage["items"][number];
  book: Book;
  onOpen?: (itemId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { type: "item", stageId },
  });

  return (
    <BookSpine
      item={item}
      book={book}
      onOpen={onOpen}
      drag={{
        setNodeRef,
        style: { transform: CSS.Transform.toString(transform), transition },
        isDragging,
        dragProps: { ...listeners, ...attributes } as HTMLAttributes<HTMLDivElement>,
      }}
    />
  );
}
