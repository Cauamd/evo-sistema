"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ModuleId, PlanId } from "../types";
import { modulesForPlan } from "../plans";

export type OnboardingStep = "produto" | "cliente" | "venda" | "fornecedor";

interface UIState {
  sidebarCollapsed: boolean;
  plan: PlanId;
  trialStartedAt: string;
  onboarding: Record<OnboardingStep, boolean>;
  checklistCollapsed: boolean;
  checklistHidden: boolean;
  tourDone: boolean;
  tourOpen: boolean;
  dismissedTips: string[];
  toggleSidebar: () => void;
  setPlan: (p: PlanId) => void;
  markStep: (s: OnboardingStep) => void;
  set: (patch: Partial<UIState>) => void;
  dismissTip: (id: string) => void;
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      sidebarCollapsed: false,
      plan: "teste",
      trialStartedAt: new Date().toISOString(),
      onboarding: { produto: false, cliente: false, venda: false, fornecedor: false },
      checklistCollapsed: false,
      checklistHidden: false,
      tourDone: false,
      tourOpen: false,
      dismissedTips: [],
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setPlan: (plan) => set({ plan }),
      markStep: (s) => {
        if (!get().onboarding[s]) set({ onboarding: { ...get().onboarding, [s]: true } });
      },
      set: (patch) => set(patch),
      dismissTip: (id) => set({ dismissedTips: [...get().dismissedTips, id] }),
    }),
    {
      name: "evo-ui",
      storage: createJSONStorage(() => localStorage),
      partialize: ({ tourOpen: _t, ...rest }) => rest,
    },
  ),
);

export const useHasModule = (m: ModuleId) => useUI((s) => modulesForPlan(s.plan).includes(m));

export const TRIAL_DAYS = 14;
