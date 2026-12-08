"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID } from "../types";
import type { TeamSize } from "../business";
import { uid } from "../format";
import { completeCPF } from "../validators";
import { computePayment, dueDateFor, periodOf, type Adjustment, type AdjustmentType, type Employee, type Period } from "../domain/payroll";
import { getPaymentProvider, type ProviderStatus } from "../payments/provider";
import { db } from "./db";
import { useUI } from "./ui";

export type PaymentStatus = ProviderStatus;
export type PaymentMethod = "manual" | "conta";

export interface TeamPayment {
  id: ID;
  code: number;
  employeeId: ID;
  /** Nome na hora do pagamento (o recibo não muda se o cadastro mudar) */
  employeeName: string;
  period: Period;
  dueDate: string;
  base: number;
  days?: number;
  salesTotal: number;
  commission: number;
  advances: number;
  discounts: number;
  total: number;
  status: PaymentStatus;
  method: PaymentMethod;
  adjustmentIds: ID[];
  providerRef?: string;
  receiptId?: string;
  failReason?: string;
  paidAt?: string;
  createdAt: string;
}

export interface TeamSettings {
  /** Limite diário para pagamentos pela conta (R$) */
  dailyLimit: number;
}

interface TeamState {
  employees: Employee[];
  adjustments: Adjustment[];
  payments: TeamPayment[];
  settings: TeamSettings;
  counter: number;
}

export const useTeam = create<TeamState>()(
  persist(() => ({ employees: [], adjustments: [], payments: [], settings: { dailyLimit: 5000 }, counter: 1 }) as TeamState, {
    name: "evo-team",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const get = () => useTeam.getState();
const set = (fn: (s: TeamState) => Partial<TeamState>) => useTeam.setState((s) => fn(s));

export type EmployeeInput = Omit<Employee, "id" | "createdAt">;

export class PaymentError extends Error {}

const sameDay = (a: string, b: Date) => new Date(a).toDateString() === b.toDateString();

export const teamApi = {
  /* ---------- funcionários ---------- */
  createEmployee(input: EmployeeInput) {
    const e: Employee = { ...input, id: uid("e"), createdAt: new Date().toISOString() };
    set((s) => ({ employees: [...s.employees, e] }));
    useUI.getState().markStep("funcionario");
    return e;
  },
  updateEmployee(id: ID, patch: Partial<EmployeeInput>) {
    set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  },
  removeEmployee(id: ID) {
    const e = get().employees.find((x) => x.id === id);
    set((s) => ({ employees: s.employees.filter((x) => x.id !== id) }));
    return e;
  },
  restoreEmployee(e?: Employee) {
    if (e) set((s) => ({ employees: [...s.employees, e] }));
  },

  /* ---------- vales e descontos ---------- */
  addAdjustment(employeeId: ID, type: AdjustmentType, amount: number, note: string, date = new Date().toISOString()) {
    const a: Adjustment = { id: uid("aj"), employeeId, type, amount: Math.round(amount * 100) / 100, note: note.trim(), date };
    set((s) => ({ adjustments: [...s.adjustments, a] }));
    return a;
  },
  removeAdjustment(id: ID) {
    set((s) => ({ adjustments: s.adjustments.filter((a) => a.id !== id || !!a.paymentId) }));
  },

  /* ---------- pagamentos ---------- */
  /** Calcula salário/diárias + comissão − vales/descontos do período (sem salvar) */
  preview(employeeId: ID, period: Period, days?: number) {
    const employee = get().employees.find((e) => e.id === employeeId);
    if (!employee) throw new PaymentError("Funcionário não encontrado.");
    return computePayment({ employee, sales: db.get().sales, adjustments: get().adjustments, period, days });
  },
  /** Prepara (agenda) o pagamento do período. Os vales e descontos em aberto ficam presos a ele. */
  prepare(employeeId: ID, period: Period, days?: number): TeamPayment {
    const employee = get().employees.find((e) => e.id === employeeId);
    if (!employee) throw new PaymentError("Funcionário não encontrado.");
    const dup = get().payments.find((p) => p.employeeId === employeeId && p.period === period && p.status !== "cancelado" && p.status !== "falhou");
    if (dup) throw new PaymentError(`O pagamento de ${employee.name} deste mês já está na agenda.`);
    const b = teamApi.preview(employeeId, period, days);
    const code = get().counter;
    const p: TeamPayment = {
      id: uid("pg"),
      code,
      employeeId,
      employeeName: employee.name,
      period,
      dueDate: dueDateFor(period, employee.payDay).toISOString(),
      ...b,
      status: "agendado",
      method: "manual",
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      payments: [...s.payments, p],
      counter: code + 1,
      adjustments: s.adjustments.map((a) => (b.adjustmentIds.includes(a.id) ? { ...a, paymentId: p.id } : a)),
    }));
    return p;
  },
  /** Nível Básico: o dono pagou por fora e marca como pago */
  markPaid(id: ID) {
    set((s) => ({ payments: s.payments.map((p) => (p.id === id ? { ...p, status: "pago", method: "manual", paidAt: new Date().toISOString() } : p)) }));
  },
  /** Cancela e devolve os vales/descontos para "em aberto" */
  async cancel(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    if (!p || p.status === "pago") return;
    if (p.providerRef) await getPaymentProvider().cancel(p.providerRef);
    set((s) => ({
      payments: s.payments.map((x) => (x.id === id ? { ...x, status: "cancelado" } : x)),
      adjustments: s.adjustments.map((a) => (a.paymentId === id ? { ...a, paymentId: undefined } : a)),
    }));
  },
  /** Já pago pela conta hoje (para o limite diário) */
  paidToday(today = new Date()) {
    return get()
      .payments.filter((p) => p.method === "conta" && p.status === "pago" && p.paidAt && sameDay(p.paidAt, today))
      .reduce((s, p) => s + p.total, 0);
  },
  /**
   * Nível Avançado: envia ao provedor (fica aguardando aprovação).
   * Só chame `approve` depois de o dono confirmar com biometria ou senha.
   */
  async requestApproval(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    const e = p && get().employees.find((x) => x.id === p.employeeId);
    if (!p || !e) throw new PaymentError("Pagamento não encontrado.");
    if (p.providerRef && p.status === "aguardando-aprovacao") return p;
    if (!e.pixKey.trim()) throw new PaymentError(`${e.name} não tem chave Pix. Cadastre a chave antes de pagar pela conta.`);
    const r = await getPaymentProvider().schedule({
      id: p.id,
      amount: p.total,
      dueDate: p.dueDate,
      payee: { name: e.name, pixKey: e.pixKey },
      description: `Pagamento ${p.period} · ${e.name}`,
    });
    teamApi.applyProviderStatus(r.ref, r.status, { method: "conta", paymentId: id });
    return get().payments.find((x) => x.id === id)!;
  },
  async approve(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    if (!p?.providerRef) throw new PaymentError("Envie para aprovação antes.");
    const { dailyLimit } = get().settings;
    if (teamApi.paidToday() + p.total > dailyLimit) {
      throw new PaymentError(`Passa do limite diário de ${dailyLimit.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}. Pague amanhã ou aumente o limite.`);
    }
    const r = await getPaymentProvider().approve(p.providerRef);
    teamApi.applyProviderStatus(r.ref, r.status, { receiptId: r.receiptId, failReason: r.failReason });
    return get().payments.find((x) => x.id === id)!;
  },
  /** Ponto de entrada dos webhooks do provedor real (e do simulador) */
  applyProviderStatus(ref: string, status: ProviderStatus, extra: { method?: PaymentMethod; paymentId?: ID; receiptId?: string; failReason?: string } = {}) {
    set((s) => ({
      payments: s.payments.map((p) =>
        p.providerRef === ref || p.id === extra.paymentId
          ? {
              ...p,
              providerRef: ref,
              status,
              method: extra.method ?? p.method,
              receiptId: extra.receiptId ?? p.receiptId,
              failReason: status === "falhou" ? extra.failReason : undefined,
              paidAt: status === "pago" ? new Date().toISOString() : p.paidAt,
            }
          : p,
      ),
    }));
  },
  /** Depois de uma falha: volta para a agenda para tentar de novo */
  retry(id: ID) {
    set((s) => ({ payments: s.payments.map((p) => (p.id === id && p.status === "falhou" ? { ...p, status: "agendado", providerRef: undefined, failReason: undefined } : p)) }));
  },
  setDailyLimit(v: number) {
    set((s) => ({ settings: { ...s.settings, dailyLimit: Math.max(0, Math.round(v * 100) / 100) } }));
  },

  /* ---------- dados de exemplo ---------- */
  resetToSample(teamSize: TeamSize | null) {
    const n = teamSize === "so-eu" ? 0 : teamSize === "4-mais" ? 4 : 2;
    const now = new Date();
    const people: Omit<Employee, "createdAt">[] = [
      { id: "e1", name: "Ana Souza", role: "Atendente", cpf: fmtCPF(completeCPF("529982247")), phone: "(14) 99701-2231", pixKey: "ana.souza@gmail.com", payType: "mensal", amount: 1850, commissionPct: 2, payDay: 5, active: true },
      { id: "e2", name: "Bruno Lima", role: "Vendedor", cpf: fmtCPF(completeCPF("111444777")), phone: "(14) 99655-8120", pixKey: "(14) 99655-8120", payType: "comissao", amount: 0, commissionPct: 8, payDay: 10, active: true },
      { id: "e3", name: "Carla Mendes", role: "Ajudante", cpf: fmtCPF(completeCPF("390533447")), phone: "(14) 99812-4410", pixKey: "", payType: "diaria", amount: 120, commissionPct: 0, payDay: 15, active: true },
      { id: "e4", name: "Diego Rocha", role: "Entregador", cpf: fmtCPF(completeCPF("853513468")), phone: "(14) 99133-0098", pixKey: "8f1c2a7e-4b6d-4c0a-9e3f-2d5b7a1c9e40", payType: "diaria", amount: 90, commissionPct: 0, payDay: 20, active: true },
    ];
    const employees: Employee[] = people.slice(0, n).map((p) => ({ ...p, createdAt: new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString() }));
    useTeam.setState({ employees, adjustments: [], payments: [], counter: 1, settings: { dailyLimit: 5000 } });
    if (!employees.length) return;
    // vendas dos últimos 90 dias ganham um vendedor (para a comissão ter o que calcular)
    const sellers = employees.filter((e) => e.commissionPct > 0).map((e) => e.id);
    if (!sellers.length) return;
    const limit = Date.now() - 90 * 86400000;
    db.set((s) => ({ sales: s.sales.map((x, i) => (new Date(x.date).getTime() > limit && i % 3 !== 2 ? { ...x, sellerId: sellers[i % sellers.length] } : x)) }));
    // mês passado pago, um vale em aberto neste mês
    const last = periodOf(new Date(now.getFullYear(), now.getMonth() - 1, 15));
    for (const e of employees) {
      const p = teamApi.prepare(e.id, last, e.payType === "diaria" ? 18 : undefined);
      teamApi.markPaid(p.id);
    }
    teamApi.addAdjustment("e1", "vale", 200, "Adiantamento", new Date(now.getFullYear(), now.getMonth(), 1, 10).toISOString());
  },
  resetToEmpty() {
    useTeam.setState({ employees: [], adjustments: [], payments: [], counter: 1 });
  },
};

function fmtCPF(d: string) {
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export const useEmployees = () => useTeam((s) => s.employees);
export const useTeamPayments = () => useTeam((s) => s.payments);
export const useAdjustments = () => useTeam((s) => s.adjustments);
