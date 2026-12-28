"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getNotebookPageScrollOffset, getVirtualizedNotebookPageWindow } from "@/lib/notebook-page-virtualization";

type Props = {
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  templateClassName: string;
  enabled?: boolean;
  renderPlaceholder?: (pageNumber: number, pageHeight: number) => ReactNode;
  children: ReactNode;
};

const DEFAULT_PAGE_HEIGHT = 884;
const PAGE_GAP = 24;

export default function VirtualizedNotebookPages({ pageCount, currentPage, onPageChange, templateClassName, enabled = true, renderPlaceholder, children }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageMeasureRef = useRef<HTMLDivElement>(null);
  const lastScrollPage = useRef<number | null>(null);
  const lastScrollStep = useRef<number | null>(null);
  const [pageHeight, setPageHeight] = useState(DEFAULT_PAGE_HEIGHT);
  const pageWindow = getVirtualizedNotebookPageWindow(pageCount, currentPage, 2);
  const safePageCount = pageWindow.pageCount;
  const safeCurrentPage = pageWindow.currentPage;
  const pageStep = pageHeight + PAGE_GAP;
  const windowStart = pageWindow.start;
  const windowEnd = pageWindow.end;
  const renderedPages = useMemo(() => pageWindow.pageNumbers, [windowStart, windowEnd]);

  useEffect(() => {
    const element = pageMeasureRef.current?.firstElementChild as HTMLElement | null;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const nextHeight = Math.max(480, Math.round(element.getBoundingClientRect().height || DEFAULT_PAGE_HEIGHT));
      setPageHeight((current) => current === nextHeight ? current : nextHeight);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [children, enabled]);

  useEffect(() => {
    if (!enabled) { lastScrollPage.current = null; lastScrollStep.current = null; return; }
    const viewport = viewportRef.current;
    if (!viewport) return;
    const pageStepChanged = lastScrollStep.current !== null && lastScrollStep.current !== pageStep;
    const targetOffset = getNotebookPageScrollOffset(safeCurrentPage, pageHeight, PAGE_GAP);
    if (lastScrollPage.current === null || lastScrollPage.current !== safeCurrentPage) {
      viewport.scrollTo({ top: targetOffset, behavior: "auto" });
      lastScrollPage.current = safeCurrentPage;
    } else if (pageStepChanged && lastScrollStep.current !== null) {
      const previousOffset = (safeCurrentPage - 1) * lastScrollStep.current;
      const relativeOffset = viewport.scrollTop - previousOffset;
      const preservedOffset = Math.max(0, Math.min(pageStep - 1, relativeOffset));
      viewport.scrollTo({ top: targetOffset + preservedOffset, behavior: "auto" });
    }
    lastScrollStep.current = pageStep;
  }, [safeCurrentPage, pageStep, enabled]);

  if (!enabled) return <>{children}</>;

  function handleScroll() {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const estimated = Math.min(safePageCount, Math.max(1, Math.floor((viewport.scrollTop + viewport.clientHeight * 0.42) / pageStep) + 1));
    if (estimated !== lastScrollPage.current) {
      lastScrollPage.current = estimated;
      onPageChange(estimated);
    }
  }

  return (
    <div ref={viewportRef} className="rander-virtual-notebook-viewport" onScroll={handleScroll} aria-label="Continuous notebook pages" role="region" tabIndex={0}>
      <div style={{ height: Math.max(0, windowStart - 1) * pageStep }} aria-hidden="true" />
      {renderedPages.map((pageNumber) => (
        <div className="rander-virtual-notebook-page" key={pageNumber} data-page-number={pageNumber} style={{ minHeight: pageStep, paddingBottom: PAGE_GAP }}>
          {pageNumber === safeCurrentPage
            ? <div ref={pageMeasureRef} className="rander-virtual-notebook-active">{children}</div>
            : renderPlaceholder ? renderPlaceholder(pageNumber, pageHeight) : <div className={"paper-page notebook-paper-page rander-virtual-page-placeholder " + templateClassName} style={{ height: pageHeight, boxSizing: "border-box" }} aria-hidden="true" />
          }
        </div>
      ))}
      <div style={{ height: Math.max(0, safePageCount - windowEnd) * pageStep }} aria-hidden="true" />
    </div>
  );
}
