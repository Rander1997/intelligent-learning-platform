import { Icon } from "../../components/icon";

// The ids match the backgrounds drawn by public/boards.js.
export const BOARDS = [
  { id: "white", name: "بيضاء" },
  { id: "black", name: "سوداء" },
  { id: "green", name: "خضراء" },
  { id: "grid", name: "مربعات" },
  { id: "dots", name: "منقّطة" },
  { id: "axes", name: "محاور إحداثية" },
  { id: "mind", name: "خريطة ذهنية" },
  { id: "venn", name: "مخطط فن" },
  { id: "kwl", name: "جدول التعلّم" },
  { id: "timeline", name: "خط زمني" },
] as const;

export type Board = (typeof BOARDS)[number];

const art: Record<Board["id"], string> = {
  white: "",
  black: "M18 30h40M18 44h60",
  green: "M18 30h40M18 44h60",
  grid: "M20 0v72M40 0v72M60 0v72M80 0v72M100 0v72M0 18h120M0 36h120M0 54h120",
  dots: [14, 30, 46, 58].map((y) => [12, 28, 44, 60, 76, 92, 108].map((x) => `M${x} ${y}h.1`).join("")).join(""),
  axes: "M8 36h104M60 6v60M107 32l5 4-5 4M56 11l4-5 4 5",
  mind: "M46 36a14 9 0 1 0 28 0a14 9 0 1 0-28 0M49 31L30 18M71 31l19-13M49 41L30 54M71 41l19 13M12 15a10 7 0 1 0 20 0a10 7 0 1 0-20 0M88 15a10 7 0 1 0 20 0a10 7 0 1 0-20 0M12 57a10 7 0 1 0 20 0a10 7 0 1 0-20 0M88 57a10 7 0 1 0 20 0a10 7 0 1 0-20 0",
  venn: "M22 36a26 26 0 1 0 52 0a26 26 0 1 0-52 0M46 36a26 26 0 1 0 52 0a26 26 0 1 0-52 0",
  kwl: "M8 8h104v56H8zM8 20h104M43 8v56M77 8v56",
  timeline: "M6 36h108M24 36V22M60 36v14M96 36V22M24 36h.1M60 36h.1M96 36h.1",
};
const fill: Partial<Record<Board["id"], string>> = { black: "#17181a", green: "#234b3a" };

export function BoardPicker({ onPick, onClose }: { onPick: (board: Board) => void; onClose: () => void }) {
  return (
    <div className="rander-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="rander-picker" role="dialog" aria-modal="true" aria-labelledby="board-picker-title">
        <header><div><small>ابدأ الشرح أو الرسم</small><h2 id="board-picker-title">اختر نوع السبورة</h2></div><button onClick={onClose} aria-label="إغلاق"><Icon name="x" size={20} /></button></header>
        <div className="rander-cover-grid">
          {BOARDS.map((board) => (
            <button key={board.id} onClick={() => onPick(board)}>
              <svg viewBox="0 0 120 72" aria-hidden="true" style={{ borderRadius: 10, border: "1px solid #8886", background: fill[board.id] ?? "#fff" }}>
                <path d={art[board.id]} fill="none" stroke={fill[board.id] ? "#fff" : "#6b7a96"} strokeWidth={board.id === "grid" ? 0.7 : 2} strokeLinecap="round" />
              </svg>
              <strong>{board.name}</strong>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
