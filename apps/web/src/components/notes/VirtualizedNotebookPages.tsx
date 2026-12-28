"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Props = {
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  templateClassName: string;
  enabled?: boolean;
  children: ReactNode;
};

const DEFAULT_PAGE_HEIGHT = 884;
const PAGE_GAP = 24;

export default function VirtualizedNotebookPages({ pageCount, currentPage, onPageChange, templateClassName, enabled = true, children }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageMeasureRef = useRef<HTMLDivElement>(null);
  const lastScrollPage = useRef<number | null>(null);
  const [pageHeight, setPageHeight] = useState(DEFAULT_PAGE_HEIGHT);
  const safePageCount = Math.max(1, Math.floor(pageCount));
  const safeCurrentPage = Math.min(safePageCount, Math.max(1, currentPage));
  const pageStep = pageHeight + PAGE_GAP;
  const windowStart = Math.max(1, Math.min(safeCurrentPage - 2, Math.max(1, safePageCount - 4)));
  const windowEnd = Math.min(safePageCount, windowStart + 4);
  const renderedPages = useMemo(() => Array.from({ length: windowEnd - windowStart + 1 }, (_, index) => windowStart + index), [windowStart, windowEnd]);

  useEffect(() => {
    const element = pageMeasureRef.current?.firstElementChild as HTMLElement | null;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const nextHeight = Math.max(480, Math.round(element.getBoundingClientRect().height || DEFAULT_PAGE_HEIGHT));
      setPageHeight((current) => current === nextHeight ? current : nextHeight);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [children]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || lastScrollPage.current === safeCurrentPage) return;
    viewport.scrollTo({ top: (safeCurrentPage - 1) * pageStep, behavior: "auto" });
    lastScrollPage.current = safeCurrentPage;
  }, [safeCurrentPage, pageStep]);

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
            : <div className={"paper-page notebook-paper-page rander-virtual-page-placeholder " + templateClassName} style={{ height: pageHeight, boxSizing: "border-box" }} aria-hidden="true" />}
        </div>
      ))}
      <div style={{ height: Math.max(0, safePageCount - windowEnd) * pageStep }} aria-hidden="true" />
    </div>
  );
}
