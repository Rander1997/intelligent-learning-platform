"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { TextElement } from "@/lib/notes/editor/types";
import { moveTextElement, normalizeMeasuredHeight, resizeTextElement } from "@/lib/notes/editor/geometry";
import { autoCorrect, completeWord, learnWords, suggestWords } from "@/lib/text-assist";
import { ARABIC_FONTS, ENGLISH_FONTS, loadNoteFont } from "@/lib/note-fonts";
import styles from "./editor.module.css";

type Props = {
  element: TextElement;
  selected: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
  onSelect: () => void;
  onChange: (next: TextElement) => void;
  onDelete: () => void;
  maxLength: number;
};

export function TextBox({ element, selected, pageRef, onSelect, onChange, onDelete, maxLength }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    initial: TextElement;
    mode: "move" | "resize";
    handle?: "nw" | "ne" | "sw" | "se";
  } | null>(null);

  // Learn only from settled text, so half-typed words are not suggested.
  useEffect(() => {
    if (!selected) learnWords(element.text);
  }, [selected, element.text]);
  useEffect(() => loadNoteFont(element.fontFamily), [element.fontFamily]);
  const suggestions = selected ? suggestWords(element.text) : [];

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const page = pageRef.current;
    if (!textarea || !page) return;
    const measure = () => {
      const pageHeight = page.getBoundingClientRect().height;
      textarea.style.height = "auto";
      const desiredPixels = Math.max(textarea.scrollHeight, element.fontSize * element.lineHeight, element.height * pageHeight);
      const measuredPixels = Math.min(desiredPixels, pageHeight * 0.95);
      const height = normalizeMeasuredHeight(measuredPixels, pageHeight);
      const y = Math.min(element.y, 1 - height);
      if (Math.abs(height - element.height) > 0.002 || Math.abs(y - element.y) > 0.002) onChange({ ...element, height, y });
      textarea.style.height = `${measuredPixels}px`;
      textarea.style.overflowY = desiredPixels > measuredPixels ? "auto" : "hidden";
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [element.text, element.width, element.height, element.y, element.fontSize, element.lineHeight, element.fontWeight, element.italic, element.underline, element.fontFamily, onChange, pageRef]);

  const beginPointer = (event: ReactPointerEvent<HTMLElement>, mode: "move" | "resize", handle?: "nw" | "ne" | "sw" | "se") => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    onSelect();
    const page = pageRef.current;
    if (!page) return;
    const rect = page.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      x: rect.width ? event.clientX / rect.width : 0,
      y: rect.height ? event.clientY / rect.height : 0,
      startX: element.x,
      startY: element.y,
      initial: element,
      mode,
      handle,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const movePointer = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const page = pageRef.current;
    if (!drag || !page || drag.pointerId !== event.pointerId) return;
    const rect = page.getBoundingClientRect();
    const dx = (event.clientX - drag.x * rect.width) / Math.max(1, rect.width);
    const dy = (event.clientY - drag.y * rect.height) / Math.max(1, rect.height);
    if (drag.mode === "move") onChange(moveTextElement({ ...drag.initial, x: drag.startX, y: drag.startY }, dx, dy));
    else if (drag.handle) onChange(resizeTextElement(drag.initial, drag.handle, dx, dy));
  };

  const endPointer = (event: ReactPointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const boxStyle = {
    left: `${element.x * 100}%`,
    top: `${element.y * 100}%`,
    width: `${element.width * 100}%`,
    minHeight: `${element.height * 100}%`,
    color: element.color,
    background: element.background ?? "transparent",
    transform: `rotate(${element.rotationDeg ?? 0}deg)`,
    transformOrigin: "center center",
  };

  return (
    <div className={`${styles.textObject} ${selected ? styles.textObjectSelected : ""}`} style={boxStyle} onPointerDown={(event) => { event.stopPropagation(); onSelect(); }}>
      {selected && (
        <button
          type="button"
          className={styles.moveGrip}
          aria-label="تحريك مربع النص"
          title="اسحب لتحريك النص"
          onPointerDown={(event) => beginPointer(event, "move")}
          onPointerMove={movePointer}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        ><MoveIcon /></button>
      )}
      <textarea
        ref={textareaRef}
        id={`rander-note-text-${element.id}`}
        className={styles.textInput}
        value={element.text}
        dir="auto"
        rows={1}
        aria-label="مربع نص"
        placeholder="اكتب هنا"
        onFocus={onSelect}
        maxLength={maxLength}
        onChange={(event) => onChange({ ...element, text: autoCorrect(element.text, event.target.value).slice(0, maxLength) })}
        style={{
          fontSize: `${element.fontSize}px`,
          lineHeight: String(element.lineHeight),
          fontWeight: element.fontWeight,
          ...(element.fontFamily ? { fontFamily: `"${element.fontFamily}", sans-serif` } : {}),
          fontStyle: element.italic ? "italic" : "normal",
          textDecoration: element.underline ? "underline" : "none",
          textAlign: element.align,
        }}
      />
      {selected && (
        <select aria-label="نوع الخط" value={element.fontFamily ?? ""} onPointerDown={(event) => event.stopPropagation()}
          onChange={(event) => onChange({ ...element, fontFamily: event.target.value || undefined })}
          style={{ position: "absolute", bottom: "calc(100% + 8px)", insetInlineStart: 0, zIndex: 20, fontSize: 16, maxWidth: 220, padding: 6, borderRadius: 10, border: "1px solid #d5d9e2", background: "#fff", color: "#242832" }}>
          <option value="">الخط الافتراضي</option>
          <optgroup label="خطوط عربية">{ARABIC_FONTS.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>
          <optgroup label="English fonts">{ENGLISH_FONTS.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>
        </select>
      )}
      {suggestions.length > 0 && (
        <div dir="auto" style={{ position: "absolute", top: "100%", insetInlineStart: 0, display: "flex", gap: 6, paddingTop: 6, zIndex: 20 }}>
          {suggestions.map((word) => (
            <button key={word} type="button" style={{ padding: "6px 12px", borderRadius: 999, border: "1px solid #d5d9e2", background: "#fff", color: "#242832", whiteSpace: "nowrap" }}
              onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); }}
              onClick={() => onChange({ ...element, text: completeWord(element.text, word).slice(0, maxLength) })}>
              {word}
            </button>
          ))}
        </div>
      )}
      {selected && (
        <>
          {(["nw", "ne", "sw", "se"] as const).map((handle) => (
            <button
              key={handle}
              type="button"
              className={`${styles.resizeHandle} ${styles[`handle_${handle}`]}`}
              aria-label={`تغيير حجم النص ${handle}`}
              onPointerDown={(event) => beginPointer(event, "resize", handle)}
              onPointerMove={movePointer}
              onPointerUp={endPointer}
              onPointerCancel={endPointer}
            />
          ))}
          <button type="button" className={styles.deleteText} onPointerDown={(event) => event.stopPropagation()} onClick={onDelete} aria-label="حذف مربع النص"><DeleteIcon /></button>
        </>
      )}
    </div>
  );
}

function MoveIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4" /></svg>;
}
function DeleteIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" /></svg>;
}
