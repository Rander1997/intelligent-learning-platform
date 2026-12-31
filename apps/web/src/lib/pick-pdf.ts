import { saveLocalPdf, type LocalPdfDocument } from "./local-pdf-store";

/** Opens the device file picker, saves the chosen PDF and opens it in the editor. */
export function pickPdf(folderId?: string | null) {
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
      // Works from the site root, /dashboard/ and /library/, with or without a base path.
      const route = /(dashboard|library)\/?$/.exec(window.location.pathname);
      const base = route ? window.location.pathname.slice(0, route.index) : window.location.pathname.replace(/[^/]*$/, "");
      const back = route?.[1] === "library" ? "library/" : "dashboard/";
      window.location.assign(`${base}notebook-editor.html?pdf=${item.id}&id=pdf-${item.id}&back=${back}`);
    } catch {
      window.alert("تعذر استيراد الملف.");
    }
  };
  document.body.append(input);
  input.click();
}
