import { checkLimit, type LimitCheck, type LimitKind } from "../plans";
import type { PlanId } from "../types";

export interface UsageData {
  products: { id: string }[];
  customers: { id: string }[];
  sales: { date: string; canceledAt?: string }[];
}

const sameMonth = (iso: string, now: Date) => {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

/** Quanto do limite já foi usado. Vendas contam só as do mês corrente e não canceladas. */
export function usageOf(kind: LimitKind, data: UsageData, now = new Date()): number {
  switch (kind) {
    case "produtos":
      return data.products.length;
    case "clientes":
      return data.customers.length;
    case "vendasMes":
      return data.sales.filter((s) => !s.canceledAt && sameMonth(s.date, now)).length;
    case "usuarios":
      return 1; // front-only: sempre só o dono
  }
}

export function canCreate(plan: PlanId, kind: LimitKind, data: UsageData, now = new Date()): LimitCheck {
  return checkLimit(plan, kind, usageOf(kind, data, now));
}
