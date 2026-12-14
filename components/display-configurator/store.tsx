"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { FaceItem } from "@/components/box/box-artwork";
import type { Snapshotter } from "@/components/configurator/request-form";
import {
  encodeDisplay,
  normalizeDisplay,
  type DisplayCatalog,
  type DisplayConfig,
  type DisplayFace,
} from "@/lib/display/config";

// One store for the floor display configurator page (docs/SUR-MESURE.md §2, §4), like the box
// configurator's: the configuration kept within the catalogue's ranges and mirrored in the URL
// (`?c=`); the pictures stay on this device.

export const stepCount = 8;

export type DisplayState = {
  catalog: DisplayCatalog;
  config: DisplayConfig;
  items: Partial<Record<DisplayFace, FaceItem>>;
  active: DisplayFace | null;
  /** The 3D view as a PNG, once the viewer is up: sent with the request. */
  snapshotter: Snapshotter | null;
  setSnapshotter: (snapshotter: Snapshotter) => void;
  step: number;
  update: (change: Partial<DisplayConfig>) => void;
  setItems: (
    update: (
      items: Partial<Record<DisplayFace, FaceItem>>,
    ) => Partial<Record<DisplayFace, FaceItem>>,
  ) => void;
  setActive: (face: DisplayFace | null) => void;
  setStep: (step: number) => void;
};

function createDisplayStore(catalog: DisplayCatalog, initial: DisplayConfig) {
  return createStore<DisplayState>()((set) => ({
    catalog,
    config: initial,
    items: {},
    active: null,
    step: 1,
    update: (change) =>
      set(({ config }) => ({ config: normalizeDisplay({ ...config, ...change }, catalog) })),
    setItems: (update) => set(({ items }) => ({ items: update(items) })),
    setActive: (active) => set({ active }),
    snapshotter: null,
    setSnapshotter: (snapshotter) => set({ snapshotter }),
    setStep: (step) => set({ step: Math.min(stepCount, Math.max(1, step)) }),
  }));
}

const StoreContext = createContext<StoreApi<DisplayState> | null>(null);

export function DisplayProvider({
  catalog,
  initial,
  children,
}: {
  catalog: DisplayCatalog;
  initial: DisplayConfig;
  children: ReactNode;
}) {
  const [store] = useState(() => createDisplayStore(catalog, initial));

  // The URL follows the configuration (replaced, not pushed: Back leaves the page).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.config === previous.config) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set("c", encodeDisplay(state.config));
        window.history.replaceState(window.history.state, "", url);
      }, 250);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [store]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useDisplay<T>(selector: (state: DisplayState) => T) {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useDisplay outside DisplayProvider");
  return useStore(store, selector);
}
