"use client";

import { useEffect, useState } from "react";

/** Hosts the editor for an imported PDF, so opening it does not reload the app. */
export default function PdfEditorPage() {
  const [pdf, setPdf] = useState<string | null>(null);
  useEffect(() => { setPdf(new URLSearchParams(window.location.search).get("pdf")); }, []);
  if (!pdf) return <main dir="rtl">جارٍ فتح الملف…</main>;
  const id = encodeURIComponent(pdf);
  return <iframe title="محرر الملف" src={`../notebook-editor.html?pdf=${id}&id=pdf-${id}`} style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 1000 }} />;
}
