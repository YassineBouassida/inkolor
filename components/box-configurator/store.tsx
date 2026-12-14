"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { FaceItem } from "@/components/box/box-artwork";
import type { Snapshotter } from "@/components/configurator/request-form";
import {
  defaultConfig,
  encodeConfig,
  normalize,
  type BoxCatalogModel,
  type BoxConfig,
  type ConfiguratorSettings,
} from "@/lib/box-config/config";
import type { Face } from "@/lib/box/types";

// One store per configurator page (docs/SUR-MESURE.md §2). The configuration is always kept
// consistent with the catalogue (normalize) and mirrored in the URL (`?c=`) so it can be shared.
// The pictures stay on this device: they are files, and their upload ids must not travel in a
// link.

export const stepCount = 7;

export type ConfiguratorState = {
  models: BoxCatalogModel[];
  settings: ConfiguratorSettings;
  config: BoxConfig;
  /** Pictures per face, kept across models and zones (shown only on ticked zones). */
  items: Partial<Record<Face, FaceItem>>;
  /** The face being placed on its 2D preview. */
  active: Face | null;
  /** The 3D view as a PNG, once the viewer is up: sent with the request. */
  snapshotter: Snapshotter | null;
  setSnapshotter: (snapshotter: Snapshotter) => void;
  /** The step being worked on (1–7): progress, and the open step on phones. */
  step: number;
  update: (change: Partial<BoxConfig>) => void;
  chooseModel: (id: string) => void;
  setItems: (
    update: (items: Partial<Record<Face, FaceItem>>) => Partial<Record<Face, FaceItem>>,
  ) => void;
  setActive: (face: Face | null) => void;
  setStep: (step: number) => void;
};

export function createConfiguratorStore(
  models: BoxCatalogModel[],
  settings: ConfiguratorSettings,
  initial: BoxConfig,
) {
  return createStore<ConfiguratorState>()((set, get) => ({
    models,
    settings,
    config: initial,
    items: {},
    active: null,
    step: 1,
    update: (change) =>
      set(({ config }) => ({
        config: normalize({ ...config, ...change }, models, settings.printTypes),
      })),
    chooseModel: (id) => {
      const model = models.find((candidate) => candidate.id === id);
      if (!model || id === get().config.model) return;
      // A new model starts from its own sizes and packs; the print choices carry over where
      // its faces allow.
      const { zones, print, design } = get().config;
      set({
        config: normalize(
          { ...defaultConfig(model), zones, print, design },
          models,
          settings.printTypes,
        ),
        active: null,
      });
    },
    setItems: (update) => set(({ items }) => ({ items: update(items) })),
    setActive: (active) => set({ active }),
    snapshotter: null,
    setSnapshotter: (snapshotter) => set({ snapshotter }),
    setStep: (step) => set({ step: Math.min(stepCount, Math.max(1, step)) }),
  }));
}

const StoreContext = createContext<StoreApi<ConfiguratorState> | null>(null);

export function ConfiguratorProvider({
  models,
  settings,
  initial,
  children,
}: {
  models: BoxCatalogModel[];
  settings: ConfiguratorSettings;
  initial: BoxConfig;
  children: ReactNode;
}) {
  const [store] = useState(() => createConfiguratorStore(models, settings, initial));

  // The URL follows the configuration (replaced, not pushed: Back leaves the page).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.config === previous.config) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set("c", encodeConfig(state.config));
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

export function useConfigurator<T>(selector: (state: ConfiguratorState) => T) {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useConfigurator outside ConfiguratorProvider");
  return useStore(store, selector);
}

/** The chosen model's catalogue entry. */
export function useModel() {
  return useConfigurator(
    (state) => state.models.find((model) => model.id === state.config.model) ?? state.models[0],
  );
}
