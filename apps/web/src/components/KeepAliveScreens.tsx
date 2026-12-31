"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import DashboardScreen from "../app/dashboard/DashboardScreen";
import LibraryScreen from "../app/library/LibraryScreen";

const SCREENS = { dashboard: DashboardScreen, library: LibraryScreen };
type ScreenName = keyof typeof SCREENS;

function screenFor(pathname: string): ScreenName | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/dashboard") return "dashboard";
  return path === "/library" ? "library" : null;
}

/** Keeps the list screens mounted (hidden) while another route is shown. */
export default function KeepAliveScreens() {
  const pathname = usePathname();
  const router = useRouter();
  const active = screenFor(pathname);
  const [shown, setShown] = useState<{ current: ScreenName | null; visits: Partial<Record<ScreenName, number>> }>({ current: null, visits: {} });
  if (shown.current !== active) {
    setShown({ current: active, visits: active ? { ...shown.visits, [active]: (shown.visits[active] ?? 0) + 1 } : shown.visits });
  }

  // The editor asks to go back with a message; pop if the app has a previous screen.
  const firstPath = useRef(pathname);
  const hasHistory = useRef(false);
  useEffect(() => { if (pathname !== firstPath.current) hasHistory.current = true; }, [pathname]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== "rander:editor-back") return;
      if (hasHistory.current) router.back();
      else router.replace("/dashboard"); // Opened from a direct link: nothing to pop.
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [router]);

  return (Object.keys(SCREENS) as ScreenName[]).map((name) => {
    const visit = shown.visits[name];
    if (!visit) return null;
    const Screen = SCREENS[name];
    return <KeptScreen key={name} active={name === active} visit={visit}><Screen visit={visit} /></KeptScreen>;
  });
}

function KeptScreen({ active, visit, children }: { active: boolean; visit: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const saved = useRef({ x: 0, y: 0, inner: new Map<Element, [number, number]>() });

  // Hidden elements can lose their scroll position, so save it and put it back.
  useLayoutEffect(() => {
    if (!active) return;
    const position = saved.current;
    const restore = () => {
      position.inner.forEach(([left, top], node) => { node.scrollLeft = left; node.scrollTop = top; });
      window.scrollTo(position.x, position.y);
    };
    const onScroll = (event: Event) => {
      const node = event.target;
      if (node === document) { position.x = window.scrollX; position.y = window.scrollY; }
      else if (node instanceof Element && box.current?.contains(node)) position.inner.set(node, [node.scrollLeft, node.scrollTop]);
    };
    restore();
    const frame = window.requestAnimationFrame(() => {
      restore();
      document.addEventListener("scroll", onScroll, true);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [active]);

  useEffect(() => {
    if (visit > 1) window.dispatchEvent(new Event("rander:screen-shown"));
  }, [visit]);

  return <div ref={box} style={{ display: active ? "contents" : "none" }}>{children}</div>;
}
