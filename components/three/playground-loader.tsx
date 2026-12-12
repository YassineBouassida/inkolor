"use client";

import dynamic from "next/dynamic";

// Three.js only loads on the page that shows 3D, in the browser (WebGL has no server side).
export const PlaygroundLoader = dynamic(
  () => import("./playground").then((module) => module.Playground),
  {
    ssr: false,
    loading: () => <div className="aspect-[4/3] animate-pulse rounded-2xl border bg-paper" />,
  },
);
