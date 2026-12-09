/** DRE simples e fluxo de caixa (realizado + projetado). Funções puras, testadas. */
import type { Purchase, Sale } from "../types";

const r2 = (n: number) => Math.round(n * 100) / 100;

export type ExpenseKind = "fixa" | "variavel";
export type Recurrence = "nenhuma" | "semanal" | "mensal";

export interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  kind: ExpenseKind;
  recurrence: Recurrence;
  /** Primeira ocorrência (ISO) */
  date: string;
  /** Recorrência para de gerar depois desta data */
  until?: string;
  unitId?: string;
  paid?: boolean;
}

export interface Range {
  from: Date;
  to: Date;
}

export const monthRange = (y: number, m: number): Range => ({ from: new Date(y, m, 1), to: new Date(y, m + 1, 0, 23, 59, 59, 999) });
const inRange = (iso: string, r: Range) => {
  const t = new Date(iso).getTime();
  return t >= r.from.getTime() && t <= r.to.getTime();
};

/** Datas em que a despesa acontece dentro do período (recorrência expandida) */
export function occurrences(e: Expense, r: Range): string[] {
  const start = new Date(e.date);
  const until = e.until ? new Date(e.until).getTime() : Infinity;
  if (e.recurrence === "nenhuma") return inRange(e.date, r) ? [e.date] : [];
  const out: string[] = [];
  const d = new Date(start);
  let guard = 0;
  while (d.getTime() <= r.to.getTime() && d.getTime() <= until && guard++ < 1000) {
    if (d.getTime() >= r.from.getTime()) out.push(d.toISOString());
    if (e.recurrence === "semanal") d.setDate(d.getDate() + 7);
    else {
      const day = start.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
  }
  return out;
}

export interface DRE {
  grossRevenue: number;
  discounts: number;
  netRevenue: number;
  /** Custo das mercadorias vendidas (pelo unitCost gravado na venda) */
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  expensesByCategory: { category: string; amount: number }[];
  expenses: number;
  netProfit: number;
  netMargin: number;
}

/**
 * Receita bruta = preço de tabela × qtd (quando o preço de tabela é conhecido);
 * desconto = diferença para o preço praticado. Sem tabela, desconto = 0.
 */
export function buildDRE(input: {
  sales: Pick<Sale, "date" | "items" | "canceledAt">[];
  expenses: Expense[];
  range: Range;
  /** Preço de tabela por produto (para calcular o desconto dado) */
  listPrice?: (productId: string) => number | undefined;
  /** Pagamentos da equipe entram como despesa "Equipe" */
  payroll?: { date: string; amount: number }[];
}): DRE {
  const sales = input.sales.filter((s) => !s.canceledAt && inRange(s.date, input.range));
  let gross = 0;
  let net = 0;
  let cogs = 0;
  for (const s of sales)
    for (const it of s.items) {
      const list = input.listPrice?.(it.productId);
      const sold = it.qty * it.unitPrice;
      gross += list !== undefined && list > it.unitPrice ? it.qty * list : sold;
      net += sold;
      cogs += it.qty * (it.unitCost ?? 0);
    }
  const byCat = new Map<string, number>();
  for (const e of input.expenses) {
    const n = occurrences(e, input.range).length;
    if (n) byCat.set(e.category, (byCat.get(e.category) ?? 0) + n * e.amount);
  }
  for (const p of input.payroll ?? []) if (inRange(p.date, input.range)) byCat.set("Equipe", (byCat.get("Equipe") ?? 0) + p.amount);
  const expensesByCategory = [...byCat].map(([category, amount]) => ({ category, amount: r2(amount) })).sort((a, b) => b.amount - a.amount);
  const expenses = r2(expensesByCategory.reduce((s, x) => s + x.amount, 0));
  const netRevenue = r2(net);
  const grossProfit = r2(net - cogs);
  const netProfit = r2(grossProfit - expenses);
  return {
    grossRevenue: r2(gross),
    discounts: r2(gross - net),
    netRevenue,
    cogs: r2(cogs),
    grossProfit,
    grossMargin: netRevenue ? r2((grossProfit / netRevenue) * 100) : 0,
    expensesByCategory,
    expenses,
    netProfit,
    netMargin: netRevenue ? r2((netProfit / netRevenue) * 100) : 0,
  };
}

/* ───────────── Fluxo de caixa ───────────── */

export interface FlowEvent {
  date: string;
  amount: number;
  label: string;
  kind: "realizado" | "projetado";
}

export interface FlowDay {
  date: string;
  inflow: number;
  outflow: number;
  balance: number;
  projected: boolean;
}

/**
 * Saldo dia a dia. Realizado: vendas recebidas, compras pagas, despesas passadas.
 * Projetado (a partir de hoje): a receber, contas a pagar, despesas recorrentes, pagamentos da equipe.
 */
export function cashflow(events: FlowEvent[], range: Range, opening = 0, today = new Date()): FlowDay[] {
  const days: FlowDay[] = [];
  let balance = opening;
  const byDay = new Map<string, FlowEvent[]>();
  for (const e of events) {
    if (!inRange(e.date, range)) continue;
    const k = new Date(e.date).toDateString();
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const todayKey = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  for (const d = new Date(range.from); d.getTime() <= range.to.getTime(); d.setDate(d.getDate() + 1)) {
    const list = byDay.get(d.toDateString()) ?? [];
    const inflow = r2(list.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0));
    const outflow = r2(-list.filter((e) => e.amount < 0).reduce((s, e) => s + e.amount, 0));
    balance = r2(balance + inflow - outflow);
    days.push({ date: new Date(d).toISOString(), inflow, outflow, balance, projected: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() >= todayKey });
  }
  return days;
}

/** Primeiro dia projetado com saldo negativo (para o alerta "dia 18 o caixa fica negativo") */
export const firstNegativeDay = (days: FlowDay[]) => days.find((d) => d.projected && d.balance < 0);

/** Eventos padrão a partir dos dados do sistema */
export function flowEvents(input: {
  sales: Pick<Sale, "date" | "total" | "status" | "canceledAt">[];
  purchases: Pick<Purchase, "date" | "dueDate" | "total" | "status">[];
  expenses: Expense[];
  range: Range;
  pendingCharges?: { dueDate: string; amount: number }[];
  scheduledPayroll?: { dueDate: string; amount: number }[];
  today?: Date;
}): FlowEvent[] {
  const today = input.today ?? new Date();
  const ev: FlowEvent[] = [];
  for (const s of input.sales) {
    if (s.canceledAt) continue;
    if (s.status === "recebida") ev.push({ date: s.date, amount: s.total, label: "Venda recebida", kind: "realizado" });
  }
  for (const c of input.pendingCharges ?? []) ev.push({ date: c.dueDate, amount: c.amount, label: "A receber", kind: "projetado" });
  for (const p of input.purchases) {
    if (p.status === "pago") ev.push({ date: p.date, amount: -p.total, label: "Compra paga", kind: "realizado" });
    else ev.push({ date: p.dueDate, amount: -p.total, label: "Conta a pagar", kind: "projetado" });
  }
  for (const e of input.expenses)
    for (const d of occurrences(e, input.range)) ev.push({ date: d, amount: -e.amount, label: e.description, kind: new Date(d) < today ? "realizado" : "projetado" });
  for (const p of input.scheduledPayroll ?? []) ev.push({ date: p.dueDate, amount: -p.amount, label: "Pagamento da equipe", kind: "projetado" });
  return ev;
}
