"use client";

import dynamic from "next/dynamic";

// Three.js only on pages that show a box, in the browser (docs/NOTES-3D.md).
export const BoxViewerLoader = dynamic(
  () => import("./box-viewer").then((module) => module.BoxViewer),
  {
    ssr: false,
    loading: () => <div className="aspect-[4/3] animate-pulse rounded-2xl border bg-paper" />,
  },
);
