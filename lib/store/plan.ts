"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Billing, PlanTier } from "../plans";
import { useUI } from "./ui";

/** Pedido de assinatura feito na página de planos, esperando a Evo confirmar. */
export interface PlanRequest {
  plan: PlanTier;
  cycle: Billing;
  status: "pendente";
  requestedAt: string;
}

interface PlanStoreState {
  request: PlanRequest | null;
  requestPlan: (plan: PlanTier, cycle: Billing) => void;
  /** Confirma com o código enviado pela Evo. Devolve true se o código bater. */
  activate: (code: string) => boolean;
  cancelRequest: () => void;
}

/**
 * MOCK: sem servidor, o código de ativação é previsível (ex.: EVO-PRO-ANUAL).
 * Na versão com back-end, `activate` chama a API, que valida o pagamento.
 */
export const activationCodeFor = (plan: PlanTier, cycle: Billing) => `EVO-${plan.toUpperCase()}-${cycle.toUpperCase()}`;

export const usePlanStore = create<PlanStoreState>()(
  persist(
    (set, get) => ({
      request: null,
      requestPlan: (plan, cycle) => set({ request: { plan, cycle, status: "pendente", requestedAt: new Date().toISOString() } }),
      activate: (code) => {
        const r = get().request;
        if (!r) return false;
        if (code.trim().toUpperCase() !== activationCodeFor(r.plan, r.cycle)) return false;
        useUI.getState().setPlan(r.plan);
        set({ request: null });
        return true;
      },
      cancelRequest: () => set({ request: null }),
    }),
    { name: "evo-plan", storage: createJSONStorage(() => localStorage) },
  ),
);
