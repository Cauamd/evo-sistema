"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ModuleId, ModuleLevel, PlanId } from "../types";
import { hasFeature, hasModule, levelFor, type FeatureId } from "../plans";

export type OnboardingStep = "produto" | "cliente" | "venda" | "fornecedor" | "funcionario" | "caixa";

export const EMPTY_ONBOARDING: Record<OnboardingStep, boolean> = { produto: false, cliente: false, venda: false, fornecedor: false, funcionario: false, caixa: false };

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
  /** ids dos avisos do sininho que a pessoa excluiu */
  dismissedAlerts: string[];
  toggleSidebar: () => void;
  setPlan: (p: PlanId) => void;
  markStep: (s: OnboardingStep) => void;
  set: (patch: Partial<UIState>) => void;
  dismissTip: (id: string) => void;
  dismissAlerts: (ids: string[]) => void;
  restoreAlerts: (ids: string[]) => void;
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      sidebarCollapsed: false,
      plan: "teste",
      trialStartedAt: new Date().toISOString(),
      onboarding: { ...EMPTY_ONBOARDING },
      checklistCollapsed: false,
      checklistHidden: false,
      tourDone: false,
      tourOpen: false,
      dismissedTips: [],
      dismissedAlerts: [],
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setPlan: (plan) => set({ plan }),
      markStep: (s) => {
        if (!get().onboarding[s]) set({ onboarding: { ...get().onboarding, [s]: true } });
      },
      set: (patch) => set(patch),
      dismissTip: (id) => set({ dismissedTips: [...get().dismissedTips, id] }),
      // guarda só os 300 mais recentes para a lista não crescer sem fim
      dismissAlerts: (ids) => set({ dismissedAlerts: [...new Set([...get().dismissedAlerts, ...ids])].slice(-300) }),
      restoreAlerts: (ids) => set({ dismissedAlerts: get().dismissedAlerts.filter((x) => !ids.includes(x)) }),
    }),
    {
      name: "evo-ui",
      storage: createJSONStorage(() => localStorage),
      partialize: ({ tourOpen: _t, ...rest }) => rest,
    },
  ),
);

export const useHasModule = (m: ModuleId, level: ModuleLevel = "basico") => useUI((s) => hasModule(s.plan, m, level));
export const useModuleLevel = (m: ModuleId) => useUI((s) => levelFor(s.plan, m));

export const TRIAL_DAYS = 14;

export const useHasFeature = (f: FeatureId) => useUI((s) => hasFeature(s.plan, f));
