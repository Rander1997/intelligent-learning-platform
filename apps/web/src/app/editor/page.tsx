"use client";

import { useEffect, useState } from "react";
import { touchLocalPdfActivity } from "../../lib/local-pdf-store";

// Plain background in the editor's own colours, so nothing flashes before it loads.
const backdrop = ".pdf-host{position:fixed;inset:0;z-index:1000;width:100%;height:100%;border:0;background:#e9eaec}@media(prefers-color-scheme:dark){.pdf-host{background:#17181a}}";

/** Hosts the editor for an imported PDF, so opening it does not reload the app. */
export default function PdfEditorPage() {
  const [pdf, setPdf] = useState<string | null>(null);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("pdf");
    setPdf(requested);
    // Keeps "recently opened" in the right order.
    if (requested) void touchLocalPdfActivity(requested).catch(() => undefined);
  }, []);
  const id = pdf ? encodeURIComponent(pdf) : "";
  return (
    <>
      <style>{backdrop}</style>
      {pdf
        ? <iframe className="pdf-host" title="محرر الملف" src={`../notebook-editor.html?pdf=${id}&id=pdf-${id}`} />
        : <div className="pdf-host" />}
    </>
  );
}
