"use client";

import { useState } from "react";
import { searchNotes } from "@/lib/note-search";

type Props = { pages: Parameters<typeof searchNotes>[0]; onOpen: (pageId: string, elementId: string) => void };

export default function NoteSearch({ pages, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = open ? searchNotes(pages, query) : [];
  return (
    <div dir="rtl" style={{ position: "fixed", bottom: "calc(16px + env(safe-area-inset-bottom, 0px))", insetInlineStart: 16, zIndex: 60, width: open ? "min(320px, calc(100vw - 32px))" : "auto" }}>
      {open && (
        <div style={{ background: "#fff", color: "#242832", borderRadius: 16, padding: 10, marginBottom: 8, boxShadow: "0 6px 28px rgba(0,0,0,.18)" }}>
          <input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في نصوص الدفتر" aria-label="ابحث في نصوص الدفتر"
            style={{ width: "100%", fontSize: 16, padding: 10, borderRadius: 10, border: "1px solid #d5d9e2" }} />
          <div style={{ maxHeight: 220, overflowY: "auto" }}>
            {results.map((result) => (
              <button key={result.elementId} type="button" onClick={() => { onOpen(result.pageId, result.elementId); setOpen(false); }}
                style={{ display: "block", width: "100%", textAlign: "start", border: 0, borderBottom: "1px solid #eef0f4", background: "none", color: "inherit", padding: 8 }}>
                <strong>صفحة {result.pageNumber}</strong> — {result.text.slice(0, 60)}
              </button>
            ))}
            {query.trim() && !results.length && <p style={{ padding: 8 }}>لا توجد نتائج</p>}
          </div>
        </div>
      )}
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} style={{ border: 0, borderRadius: 999, padding: "10px 16px", background: "#242832", color: "#fff" }}>{open ? "إغلاق" : "بحث"}</button>
    </div>
  );
}
