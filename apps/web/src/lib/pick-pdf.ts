import { saveLocalPdf, type LocalPdfDocument } from "./local-pdf-store";

/** Opens the device file picker, saves the chosen PDF and opens it in the editor. */
export function pickPdf(open: (href: string) => void, folderId?: string | null) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/pdf,.pdf";
  input.style.display = "none";
  input.onchange = async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) { window.alert("الحد الأقصى لحجم الملف 100 ميغابايت."); return; }
    try {
      const data = await file.arrayBuffer();
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loaded = await pdfjs.getDocument({ data: data.slice(0), isEvalSupported: false }).promise;
      const now = new Date().toISOString();
      const item: LocalPdfDocument = { id: crypto.randomUUID(), name: file.name, size: file.size, pageCount: loaded.numPages, updatedAt: now, lastActivityAt: now, ...(folderId ? { folderId } : {}) };
      await loaded.destroy();
      await saveLocalPdf({ ...item, data });
      // Client-side push: the screen underneath stays mounted.
      open(`/editor?pdf=${encodeURIComponent(item.id)}`);
    } catch {
      window.alert("تعذر استيراد الملف.");
    }
  };
  document.body.append(input);
  input.click();
}
