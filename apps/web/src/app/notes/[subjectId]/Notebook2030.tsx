"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { loadDocument } from "@/lib/notes/editor/storage";
import type { NoteDocument } from "@/lib/notes/editor/types";

// Copies notes written in the old editor, once. The old data is never modified.
function convert(doc: NoteDocument) {
  const pages: Record<number, object[]> = {};
  doc.pages.forEach((page, i) => {
    pages[i] = page.elements.map((el) => {
      if (el.type === "text") return { t: "text", v: el.text, c: el.color, s: el.fontSize, a: 1, q: [[el.x * 1000, el.y * 1414]] };
      const ink = el.type === "ink" ? el : el.sourceStroke;
      return { t: "ball", c: el.color, s: ink.width, a: 1, q: ink.points.map((p) => [p.x * 1000, p.y * 1414, p.pressure ?? 0.5]) };
    });
  });
  return pages;
}

async function migrate(id: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("nb2030", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("p");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const existing = await new Promise((resolve, reject) => {
    const get = db.transaction("p").objectStore("p").get(id);
    get.onsuccess = () => resolve(get.result);
    get.onerror = () => reject(get.error);
  });
  const old = existing ? null : await loadDocument(id);
  if (old) await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("p", "readwrite");
    tx.objectStore("p").put(convert(old), id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export default function Notebook2030() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    migrate(subjectId).then(() => setState("ready"), () => setState("error"));
  }, [subjectId]);
  if (state !== "ready") return <main dir="rtl">{state === "error" ? "تعذر فتح الدفتر" : "جارٍ فتح الدفتر…"}</main>;
  return <iframe title="محرر الدفتر" src={`../../notebook-editor.html?id=${encodeURIComponent(subjectId)}`} style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 1000 }} />;
}
