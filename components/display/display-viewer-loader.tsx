"use client";

import dynamic from "next/dynamic";

// Three.js only on pages that show a display, in the browser (docs/NOTES-3D.md).
export const DisplayViewerLoader = dynamic(
  () => import("./display-viewer").then((module) => module.DisplayViewer),
  {
    ssr: false,
    loading: () => <div className="aspect-4/3 animate-pulse rounded-2xl border bg-paper" />,
  },
);
