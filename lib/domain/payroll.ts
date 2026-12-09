import type { ID, Sale } from "../types";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type PayType = "mensal" | "diaria" | "comissao";

export interface Employee {
  id: ID;
  name: string;
  role: string;
  cpf: string;
  phone: string;
  pixKey: string;
  payType: PayType;
  /** Salário (mensal) ou valor do dia (diária). Na comissão pura fica 0. */
  amount: number;
  /** % sobre as vendas do mês em que ele é o vendedor (0 = sem comissão) */
  commissionPct: number;
  /** Dia do mês do pagamento (1 a 31; em meses curtos vira o último dia) */
  payDay: number;
  active: boolean;
  /** Unidade onde trabalha (Deluxe: 2 unidades) */
  unitId?: ID;
  /** Meta de vendas do mês (R$), aparece no painel do funcionário */
  goal?: number;
  createdAt: string;
}

export type AdjustmentType = "vale" | "desconto";

export interface Adjustment {
  id: ID;
  employeeId: ID;
  type: AdjustmentType;
  amount: number;
  note: string;
  date: string;
  /** Pagamento em que foi abatido (sem valor = ainda em aberto) */
  paymentId?: ID;
}

/** "2026-12" */
export type Period = string;

export const periodOf = (iso: string | Date): Period => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function periodLabel(p: Period) {
  const [y, m] = p.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

/** Data de pagamento do período (o dia 31 vira o último dia em meses curtos) */
export function dueDateFor(period: Period, payDay: number): Date {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(Math.max(1, payDay), last), 9, 0, 0, 0);
}

/** Vendas do funcionário no período, sem as canceladas */
export function sellerSales<T extends Pick<Sale, "sellerId" | "date" | "canceledAt" | "total">>(sales: T[], sellerId: ID, period: Period): T[] {
  return sales.filter((s) => s.sellerId === sellerId && !s.canceledAt && periodOf(s.date) === period);
}

/** Comissão: percentual sobre o total vendido no período */
export function commissionFor(sales: Pick<Sale, "total">[], pct: number) {
  const total = round2(sales.reduce((s, x) => s + x.total, 0));
  return { salesTotal: total, commission: round2((total * Math.max(0, pct)) / 100) };
}

export interface PaymentBreakdown {
  base: number;
  days?: number;
  salesTotal: number;
  commission: number;
  advances: number;
  discounts: number;
  /** Nunca negativo: se os vales passarem do valor, fica 0 */
  total: number;
  adjustmentIds: ID[];
}

/**
 * Quanto pagar no período: base (salário, diárias ou nada) + comissão − vales − descontos.
 * Entram os vales/descontos ainda em aberto até o fim do período.
 */
export function computePayment(input: {
  employee: Pick<Employee, "id" | "payType" | "amount" | "commissionPct">;
  sales: Pick<Sale, "sellerId" | "date" | "canceledAt" | "total">[];
  adjustments: Adjustment[];
  period: Period;
  days?: number;
}): PaymentBreakdown {
  const { employee: e, period } = input;
  const days = e.payType === "diaria" ? Math.max(0, Math.floor(input.days ?? 0)) : undefined;
  const base = round2(e.payType === "mensal" ? e.amount : e.payType === "diaria" ? e.amount * (days ?? 0) : 0);
  const { salesTotal, commission } = e.commissionPct > 0 ? commissionFor(sellerSales(input.sales, e.id, period), e.commissionPct) : { salesTotal: 0, commission: 0 };
  const [y, m] = period.split("-").map(Number);
  const end = new Date(y, m, 1).getTime();
  const open = input.adjustments.filter((a) => a.employeeId === e.id && !a.paymentId && new Date(a.date).getTime() < end);
  const advances = round2(open.filter((a) => a.type === "vale").reduce((s, a) => s + a.amount, 0));
  const discounts = round2(open.filter((a) => a.type === "desconto").reduce((s, a) => s + a.amount, 0));
  return {
    base,
    days,
    salesTotal,
    commission,
    advances,
    discounts,
    total: Math.max(0, round2(base + commission - advances - discounts)),
    adjustmentIds: open.map((a) => a.id),
  };
}

/** Funcionários que recebem hoje ou amanhã e ainda não têm pagamento preparado no mês */
export function paymentReminders(
  employees: Employee[],
  payments: { employeeId: ID; period: Period; status: string }[],
  today = new Date(),
): { employee: Employee; when: "hoje" | "amanha"; period: Period }[] {
  const out: { employee: Employee; when: "hoje" | "amanha"; period: Period }[] = [];
  for (const [when, offset] of [["hoje", 0], ["amanha", 1]] as const) {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    const period = periodOf(d);
    for (const e of employees) {
      if (!e.active) continue;
      if (dueDateFor(period, e.payDay).getDate() !== d.getDate()) continue;
      if (payments.some((p) => p.employeeId === e.id && p.period === period && p.status !== "cancelado")) continue;
      out.push({ employee: e, when, period });
    }
  }
  return out;
}

/** Mostra só o começo e o fim: 123.***.***-09 */
export function maskCPFView(cpf: string) {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11) return cpf ? "•••" : "";
  return `${d.slice(0, 3)}.•••.•••-${d.slice(9)}`;
}

/** Esconde o meio da chave Pix: an••••@gmail.com, (14) •••••-1573 */
export function maskPixView(key: string) {
  const k = key.trim();
  if (!k) return "";
  if (k.includes("@")) {
    const [u, dom] = k.split("@");
    return `${u.slice(0, 2)}••••@${dom}`;
  }
  if (k.length <= 6) return "••••";
  return `${k.slice(0, 3)}••••${k.slice(-4)}`;
}
