"use client";

import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { readLocalPdf } from "../lib/local-pdf-store";

type Props = {
  documentId: string;
  pageNumber: number;
  onPageCount: Dispatch<SetStateAction<number>>;
  onAspectRatio: Dispatch<SetStateAction<string>>;
};

export default function LinkedPdfPage({ documentId, pageNumber, onPageCount, onAspectRatio }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const [pdfReady, setPdfReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    async function loadDocument() {
      try {
        const stored = await readLocalPdf(documentId);
        if (!stored || cancelled) return;
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        loaded = await pdfjs.getDocument({ data: new Uint8Array(stored.data), isEvalSupported: false }).promise;
        if (cancelled) {
          await loaded.destroy();
          return;
        }
        pdfRef.current = loaded;
        onPageCount(loaded.numPages);
        setPdfReady(true);
      } catch {
        if (!cancelled) onPageCount(0);
      }
    }
    void loadDocument();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      pdfRef.current = null;
      setPdfReady(false);
      if (loaded) void loaded.destroy();
    };
  }, [documentId, onPageCount]);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      const pdf = pdfRef.current;
      const canvas = canvasRef.current;
      if (!pdf || !canvas) return;
      renderTaskRef.current?.cancel();
      try {
        const page = await pdf.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        onAspectRatio(`${base.width} / ${base.height}`);
        const viewport = page.getViewport({ scale: 1200 / base.width });
        if (cancelled) return;
        const context = canvas.getContext("2d");
        if (!context) return;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const task = page.render({ canvasContext: context, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (error) {
        if (!(error instanceof Error && error.name === "RenderingCancelledException") && !cancelled) {
          onPageCount(0);
        }
      }
    }
    void render();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [pageNumber, onAspectRatio, onPageCount, pdfReady]);

  return <div className="linked-pdf-layer"><canvas ref={canvasRef} aria-label={`صفحة الكتاب رقم ${pageNumber}`} /></div>;
}
