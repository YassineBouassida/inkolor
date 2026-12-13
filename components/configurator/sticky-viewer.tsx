"use client";

import { useEffect, useRef, type ReactNode } from "react";

// A configurator's viewer (docs/SUR-MESURE.md §2): under the sticky site header on phones, so
// the 3D stays in sight above the steps; beside the steps on large screens.

/** The site header's height on phones (components/site/site-header.tsx). */
const headerHeight = 76;

export function StickyViewer({ children }: { children: ReactNode }) {
  const sticky = useRef<HTMLDivElement>(null);

  // What covers the page (header, and the viewer on phones; the price and action bars below)
  // becomes its scroll padding: a field focused or scrolled to is never hidden under them.
  useEffect(() => {
    const element = sticky.current;
    if (!element) return;
    const root = document.documentElement;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const measure = () => {
      root.style.scrollPaddingTop = desktop.matches
        ? "120px"
        : `${headerHeight + element.offsetHeight + 8}px`;
      root.style.scrollPaddingBottom = desktop.matches ? "" : "136px";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    desktop.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", measure);
      root.style.scrollPaddingTop = "";
      root.style.scrollPaddingBottom = "";
    };
  }, []);

  return (
    <div
      ref={sticky}
      data-sticky-viewer
      className="sticky top-[76px] z-20 -mx-4 bg-paper px-4 pt-2 pb-1 lg:top-28 lg:mx-0 lg:bg-transparent lg:p-0"
    >
      {children}
    </div>
  );
}
