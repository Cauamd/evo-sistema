"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID, Product, Sale } from "../types";
import { uid } from "../format";
import { useUI } from "./ui";
import { hasFeature } from "../plans";

/** Deluxe: até 2 unidades (lojas) com visão consolidada */
export const MAX_UNITS = 2;

export interface Unit {
  id: ID;
  name: string;
  address: string;
  manager: string;
  createdAt: string;
}

export interface StockTransfer {
  id: ID;
  productId: ID;
  productName: string;
  from: ID;
  to: ID;
  qty: number;
  note: string;
  by: string;
  date: string;
}

export type UnitScope = "all" | ID;

interface UnitState {
  units: Unit[];
  current: UnitScope;
  /** Saldo de cada produto por unidade. Produto sem registro: divide o estoque total 60/40. */
  allocations: Record<ID, Record<ID, number>>;
  transfers: StockTransfer[];
}

export const SAMPLE_UNITS: Unit[] = [
  { id: "u1", name: "Loja Centro", address: "Rua Batista de Carvalho, 400 · Centro", manager: "Ana Souza", createdAt: "2026-01-02T12:00:00.000Z" },
  { id: "u2", name: "Loja Shopping", address: "Av. Getúlio Vargas, 2000 · Loja 112", manager: "Bruno Lima", createdAt: "2026-03-10T12:00:00.000Z" },
];

export const useUnits = create<UnitState>()(
  persist(() => ({ units: SAMPLE_UNITS, current: "all", allocations: {}, transfers: [] }) as UnitState, {
    name: "evo-units",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

export class UnitError extends Error {}

const get = () => useUnits.getState();
const set = (fn: (s: UnitState) => Partial<UnitState>) => useUnits.setState((s) => fn(s));

/** Divisão padrão: a primeira unidade fica com 60% (arredondado para cima) */
export function stockByUnit(product: Pick<Product, "id" | "stock">, units: Unit[], allocations: UnitState["allocations"]): Record<ID, number> {
  const saved = allocations[product.id];
  if (saved) {
    const sum = Object.values(saved).reduce((a, b) => a + b, 0);
    // vendas e compras mexem no total: a diferença cai na primeira unidade
    const diff = product.stock - sum;
    return units.length ? { ...saved, [units[0].id]: (saved[units[0].id] ?? 0) + diff } : saved;
  }
  if (units.length < 2) return units.length ? { [units[0].id]: product.stock } : {};
  const a = Math.ceil(product.stock * 0.6);
  return { [units[0].id]: a, [units[1].id]: product.stock - a };
}

/** Unidade da venda: gravada na venda nova; nas antigas, alterna pelo código (exemplo coerente) */
export const unitOfSale = (s: Pick<Sale, "code"> & { unitId?: ID }, units: Unit[]) => s.unitId ?? units[s.code % 2 === 0 ? 1 : 0]?.id ?? units[0]?.id;

export const unitsApi = {
  create(input: Omit<Unit, "id" | "createdAt">) {
    if (get().units.length >= MAX_UNITS) throw new UnitError(`O Deluxe inclui até ${MAX_UNITS} unidades.`);
    const u: Unit = { ...input, id: uid("u"), createdAt: new Date().toISOString() };
    set((s) => ({ units: [...s.units, u] }));
    return u;
  },
  update(id: ID, patch: Partial<Omit<Unit, "id" | "createdAt">>) {
    set((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));
  },
  remove(id: ID) {
    if (get().units.length <= 1) throw new UnitError("Precisa ter pelo menos uma unidade.");
    set((s) => ({ units: s.units.filter((u) => u.id !== id), current: s.current === id ? "all" : s.current }));
  },
  setCurrent(c: UnitScope) {
    set(() => ({ current: c }));
  },
  transfer(product: Pick<Product, "id" | "name" | "stock">, from: ID, to: ID, qty: number, note: string, by: string) {
    if (from === to) throw new UnitError("Escolha unidades diferentes.");
    if (!(qty > 0) || !Number.isInteger(qty)) throw new UnitError("Digite uma quantidade inteira maior que zero.");
    const current = stockByUnit(product, get().units, get().allocations);
    if ((current[from] ?? 0) < qty) throw new UnitError(`Só tem ${current[from] ?? 0} un. de ${product.name} nessa unidade.`);
    const next = { ...current, [from]: current[from] - qty, [to]: (current[to] ?? 0) + qty };
    const t: StockTransfer = { id: uid("tr"), productId: product.id, productName: product.name, from, to, qty, note: note.trim(), by, date: new Date().toISOString() };
    set((s) => ({ allocations: { ...s.allocations, [product.id]: next }, transfers: [t, ...s.transfers] }));
    return t;
  },
};

/** Unidade ativa no seletor do topo (só com o recurso "filiais"; senão, tudo) */
export function useUnitScope(): UnitScope {
  const current = useUnits((s) => s.current);
  const ok = useUI((s) => hasFeature(s.plan, "filiais"));
  return ok ? current : "all";
}

export const activeUnitId = () => (hasFeature(useUI.getState().plan, "filiais") && get().current !== "all" ? get().current : undefined);
