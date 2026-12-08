"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BusinessProfile } from "../business";

export type OnboardingStatus = "pendente" | "feito" | "pulado";

interface ProfileState extends BusinessProfile {
  status: OnboardingStatus;
  completedAt?: string;
  save: (p: BusinessProfile) => void;
  skip: () => void;
  /** Conta nova: manda para /bem-vindo antes do dashboard */
  requireOnboarding: () => void;
  setCustomerTerm: (t: BusinessProfile["customerTerm"]) => void;
}

const EMPTY: BusinessProfile = {
  businessType: null,
  businessOther: "",
  salesChannels: [],
  teamSize: null,
  pains: [],
  customerTerm: "auto",
};

/** Perfil do negócio (onboarding). Nada sensível: só tipo, canais, tamanho e dores. */
export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      ...EMPTY,
      status: "feito",
      save: (p) => set({ ...p, status: "feito", completedAt: new Date().toISOString() }),
      skip: () => set({ status: "pulado" }),
      requireOnboarding: () => set({ ...EMPTY, status: "pendente", completedAt: undefined }),
      setCustomerTerm: (customerTerm) => set({ customerTerm }),
    }),
    { name: "evo-profile", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);

export const profileApi = {
  get: () => useProfile.getState(),
};
