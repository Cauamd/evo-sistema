"use client";

import { create } from "zustand";
import type { LimitKind } from "../plans";
import { canCreate } from "../domain/limits";
import { useDB } from "./db";
import { useUI } from "./ui";

interface LimitModalState {
  kind: LimitKind | null;
  shown: boolean;
  open: (k: LimitKind) => void;
  close: () => void;
}

export const useLimitModal = create<LimitModalState>()((set) => ({
  kind: null,
  shown: false,
  open: (kind) => set({ kind, shown: true }),
  // mantém o tipo para a animação de saída
  close: () => set({ shown: false }),
}));

/**
 * Chame antes de criar um item. Se o plano não comporta mais um, abre o modal
 * "Você chegou ao limite do teste" e devolve false. Nada é apagado: o formulário
 * continua aberto com o que a pessoa digitou.
 */
export function guardLimit(kind: LimitKind): boolean {
  const { products, customers, sales } = useDB.getState();
  const r = canCreate(useUI.getState().plan, kind, { products, customers, sales });
  if (!r.ok) useLimitModal.getState().open(kind);
  return r.ok;
}

/** Uso atual x limite, reativo (para medidores) */
export function useLimitUsage(kind: LimitKind) {
  const plan = useUI((s) => s.plan);
  const products = useDB((s) => s.products);
  const customers = useDB((s) => s.customers);
  const sales = useDB((s) => s.sales);
  return canCreate(plan, kind, { products, customers, sales });
}
