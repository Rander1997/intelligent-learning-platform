"use client";

import { useEffect, useState } from "react";
import { readLocalPdf } from "../lib/local-pdf-store";

// The editor (public/notebook-editor.html) writes page 1 here under "nb-<id>" or "pdf-<id>".
function openThumbs(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("rander-thumbs", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("t");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readThumb(key: string): Promise<string | undefined> {
  const db = await openThumbs();
  return new Promise((resolve, reject) => {
    const request = db.transaction("t").objectStore("t").get(key);
    request.onsuccess = () => { db.close(); resolve(request.result as string | undefined); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

// For PDFs that have no saved cover yet: render page 1 from the stored file.
async function renderPdfThumb(key: string, pdfId: string): Promise<string | undefined> {
  const stored = await readLocalPdf(pdfId);
  if (!stored) return undefined;
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const loaded = await pdfjs.getDocument({ data: stored.data.slice(0), isEvalSupported: false }).promise;
  try {
    const page = await loaded.getPage(1);
    const viewport = page.getViewport({ scale: 240 / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    await page.render({ canvasContext: context, viewport }).promise;
    const url = canvas.toDataURL("image/jpeg", 0.75);
    const db = await openThumbs();
    db.transaction("t", "readwrite").objectStore("t").put(url, key);
    db.close();
    return url;
  } finally {
    await loaded.destroy();
  }
}

// One PDF at a time, so a large library does not exhaust a phone's memory.
let queue: Promise<unknown> = Promise.resolve();

/** Covers its positioned parent with page 1; renders nothing until an image exists. */
export function Thumb({ id, pdfId }: { id: string; pdfId?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    setUrl(undefined);
    void readThumb(id).then((saved) => {
      if (saved || !pdfId) return saved;
      const next = queue.then(() => (cancelled ? undefined : renderPdfThumb(id, pdfId)));
      queue = next.catch(() => undefined);
      return next;
    }).then((result) => { if (!cancelled) setUrl(result); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [id, pdfId]);
  // A kept screen is not remounted, so pick up a newer cover when it is shown again.
  useEffect(() => {
    const refresh = () => { void readThumb(id).then((saved) => { if (saved) setUrl(saved); }).catch(() => undefined); };
    window.addEventListener("rander:screen-shown", refresh);
    return () => window.removeEventListener("rander:screen-shown", refresh);
  }, [id]);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", background: "#fff", zIndex: 1 }} />;
}
