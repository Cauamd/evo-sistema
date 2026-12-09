"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID } from "../types";
import { uid } from "../format";
import type { Expense } from "../domain/finance";

export const EXPENSE_CATEGORIES = ["Aluguel", "Energia e água", "Internet e telefone", "Contador", "Marketing", "Transporte", "Taxas e impostos", "Manutenção", "Outros"];

interface FinanceState {
  expenses: Expense[];
  /** Saldo em conta no começo do período (para o fluxo de caixa) */
  openingBalance: number;
}

export const useFinance = create<FinanceState>()(
  persist(() => ({ expenses: [], openingBalance: 2500 }) as FinanceState, {
    name: "evo-finance",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const set = (fn: (s: FinanceState) => Partial<FinanceState>) => useFinance.setState((s) => fn(s));

export const financeApi = {
  create(e: Omit<Expense, "id">) {
    const x: Expense = { ...e, id: uid("dp"), amount: Math.round(e.amount * 100) / 100 };
    set((s) => ({ expenses: [...s.expenses, x] }));
    return x;
  },
  update(id: ID, p: Partial<Omit<Expense, "id">>) {
    set((s) => ({ expenses: s.expenses.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  },
  remove(id: ID) {
    set((s) => ({ expenses: s.expenses.filter((x) => x.id !== id) }));
  },
  setOpening(v: number) {
    set(() => ({ openingBalance: Math.round(v * 100) / 100 }));
  },
  seed(now = new Date()) {
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = (mo: number, day: number) => new Date(y, mo, day, 12).toISOString();
    useFinance.setState({
      openingBalance: 2500,
      expenses: [
        { id: "dp1", description: "Aluguel da loja Centro", category: "Aluguel", amount: 2200, kind: "fixa", recurrence: "mensal", date: d(m - 5, 10), unitId: "u1" },
        { id: "dp2", description: "Aluguel do quiosque Shopping", category: "Aluguel", amount: 1800, kind: "fixa", recurrence: "mensal", date: d(m - 3, 18), unitId: "u2" },
        { id: "dp3", description: "Energia", category: "Energia e água", amount: 380, kind: "variavel", recurrence: "mensal", date: d(m - 5, 15) },
        { id: "dp4", description: "Internet", category: "Internet e telefone", amount: 129.9, kind: "fixa", recurrence: "mensal", date: d(m - 5, 5) },
        { id: "dp5", description: "Contador", category: "Contador", amount: 450, kind: "fixa", recurrence: "mensal", date: d(m - 5, 20) },
        { id: "dp6", description: "Impulsionamento Instagram", category: "Marketing", amount: 150, kind: "variavel", recurrence: "nenhuma", date: d(m, 3) },
        { id: "dp7", description: "Frete de mercadorias", category: "Transporte", amount: 95, kind: "variavel", recurrence: "semanal", date: d(m - 1, 2) },
      ],
    });
  },
  reset() {
    useFinance.setState({ expenses: [], openingBalance: 0 });
  },
};
