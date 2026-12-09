"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID } from "../types";
import { getChargeProvider, type ChargeMethod } from "../integrations/charges";
import { db } from "./db";
import { salesApi } from "./sales";
import { auditAction } from "../access";

/**
 * Cobranças (Deluxe). Nunca guardamos número de cartão: o cartão é digitado na página
 * de pagamento do gateway do cliente, fora da Evo.
 */
export type ChargeStatus = "pendente" | "paga" | "vencida" | "cancelada";

export interface Charge {
  id: ID;
  code: number;
  customerId: ID;
  saleId?: ID;
  amount: number;
  method: ChargeMethod;
  dueDate: string;
  description: string;
  /** Status guardado; "vencida" é calculado na leitura (chargeStatus) */
  status: Exclude<ChargeStatus, "vencida">;
  providerRef: string;
  pixCode?: string;
  barcode?: string;
  link: string;
  createdAt: string;
  paidAt?: string;
  canceledAt?: string;
}

export interface GatewaySettings {
  provider: "asaas" | "outro";
  /** Só os 4 últimos caracteres. A chave inteira vai para o cofre do servidor em produção. */
  keyHint: string;
  connected: boolean;
  connectedAt?: string;
  environment: "sandbox" | "producao";
  fees: Record<ChargeMethod, number>;
}

interface ChargeState {
  charges: Charge[];
  counter: number;
  gateway: GatewaySettings;
}

export const METHOD_LABEL: Record<ChargeMethod, string> = { pix: "Pix", boleto: "Boleto", cartao: "Cartão" };
export const STATUS_LABEL: Record<ChargeStatus, string> = { pendente: "Pendente", paga: "Paga", vencida: "Vencida", cancelada: "Cancelada" };

const DEFAULT_GATEWAY: GatewaySettings = { provider: "asaas", keyHint: "", connected: false, environment: "sandbox", fees: { pix: 0.99, boleto: 1.99, cartao: 3.49 } };

export const useCharges = create<ChargeState>()(
  persist(() => ({ charges: [], counter: 1, gateway: DEFAULT_GATEWAY }) as ChargeState, {
    name: "evo-charges",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const get = () => useCharges.getState();
const set = (fn: (s: ChargeState) => Partial<ChargeState>) => useCharges.setState((s) => fn(s));

/** Pendente com vencimento antes de hoje = vencida */
export function chargeStatus(c: Pick<Charge, "status" | "dueDate">, now = new Date()): ChargeStatus {
  if (c.status !== "pendente") return c.status;
  const due = new Date(c.dueDate);
  const endOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59);
  return endOfDue.getTime() < now.getTime() ? "vencida" : "pendente";
}

export class ChargeError extends Error {}

export interface ChargeInput {
  customerId: ID;
  saleId?: ID;
  amount: number;
  method: ChargeMethod;
  dueDate: string;
  description: string;
}

export const chargesApi = {
  async create(input: ChargeInput) {
    if (!(input.amount > 0)) throw new ChargeError("O valor precisa ser maior que zero.");
    const customer = db.get().customers.find((c) => c.id === input.customerId);
    if (!customer) throw new ChargeError("Escolha o cliente.");
    const r = await getChargeProvider().create({
      amount: input.amount,
      method: input.method,
      dueDate: input.dueDate,
      customer: { name: customer.name, doc: customer.cpf || customer.cnpj, phone: customer.phone },
      description: input.description,
    });
    const code = get().counter;
    const c: Charge = { ...input, id: uid(), code, status: "pendente", providerRef: r.ref, pixCode: r.pixCode, barcode: r.barcode, link: r.link, createdAt: new Date().toISOString() };
    set((s) => ({ charges: [c, ...s.charges], counter: code + 1 }));
    auditAction("Gerou uma cobrança", `#${code} · ${customer.name}`);
    return c;
  },
  async cancel(id: ID) {
    const c = get().charges.find((x) => x.id === id);
    if (!c || c.status !== "pendente") return;
    await getChargeProvider().cancel(c.providerRef);
    set((s) => ({ charges: s.charges.map((x) => (x.id === id ? { ...x, status: "cancelada", canceledAt: new Date().toISOString() } : x)) }));
    auditAction("Cancelou uma cobrança", `#${c.code}`);
  },
  /**
   * Webhook "pagamento confirmado" (do gateway real ou do simulador).
   * Dá baixa: cobrança paga, venda recebida (entra no caixa aberto) e sai do contas a receber.
   */
  applyPaid(ref: string, paidAt = new Date().toISOString()) {
    const c = get().charges.find((x) => x.providerRef === ref);
    if (!c || c.status !== "pendente") return null;
    set((s) => ({ charges: s.charges.map((x) => (x.id === c.id ? { ...x, status: "paga", paidAt } : x)) }));
    if (c.saleId) salesApi.setStatus(c.saleId, "recebida");
    return { ...c, status: "paga" as const, paidAt };
  },
  setGateway(patch: Partial<GatewaySettings>) {
    set((s) => ({ gateway: { ...s.gateway, ...patch } }));
  },
  /** Exemplo coerente: uma cobrança em cada status */
  seed(now = new Date()) {
    const { customers, sales } = db.get();
    if (!customers.length) return;
    const day = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12).toISOString();
    const open = sales.filter((s) => s.status === "a-receber" && !s.canceledAt).slice(0, 2);
    const mk = (i: number, status: Charge["status"], due: number, method: ChargeMethod, extra: Partial<Charge> = {}): Charge => {
      const sale = open[i];
      const amount = sale?.total ?? [180, 92.5, 320, 75, 410][i % 5];
      const ref = `pay_demo${i}`;
      return {
        id: `ch${i + 1}`,
        code: i + 1,
        customerId: sale?.customerId ?? customers[i % customers.length].id,
        saleId: sale?.id,
        amount,
        method,
        dueDate: day(due),
        description: sale ? `Venda #${sale.code}` : "Serviço avulso",
        status,
        providerRef: ref,
        pixCode: method === "pix" ? `00020126SIMULADO0014BR.GOV.BCB.PIX0136${ref}` : undefined,
        barcode: method === "boleto" ? "23793.38128 60082.677139 71000.063305 9 10230000018000" : undefined,
        link: `https://pagar.exemplo/simulado/${ref}`,
        createdAt: day(due - 10),
        ...extra,
      };
    };
    useCharges.setState({
      charges: [
        mk(0, "pendente", 3, "pix"),
        mk(1, "pendente", -4, "boleto"),
        mk(2, "paga", -2, "pix", { paidAt: day(-2) }),
        mk(3, "cancelada", -6, "cartao", { canceledAt: day(-7) }),
        mk(4, "pendente", 9, "cartao"),
      ],
      counter: 6,
    });
  },
  reset() {
    useCharges.setState({ charges: [], counter: 1 });
  },
};

function uid() {
  return `ch${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Contas a receber: cobranças em aberto + vendas "a receber" sem cobrança */
export function receivables(charges: Charge[], sales: { id: ID; customerId: ID; total: number; date: string; status: string; canceledAt?: string; code: number }[], now = new Date()) {
  const charged = new Set(charges.filter((c) => c.status !== "cancelada").map((c) => c.saleId).filter(Boolean));
  const fromCharges = charges
    .filter((c) => c.status === "pendente")
    .map((c) => ({ id: c.id, customerId: c.customerId, amount: c.amount, dueDate: c.dueDate, label: `Cobrança #${c.code}`, overdue: chargeStatus(c, now) === "vencida", chargeId: c.id as ID | undefined }));
  const fromSales = sales
    .filter((s) => s.status === "a-receber" && !s.canceledAt && !charged.has(s.id))
    .map((s) => {
      const due = new Date(s.date);
      due.setDate(due.getDate() + 30);
      return { id: s.id, customerId: s.customerId, amount: s.total, dueDate: due.toISOString(), label: `Venda #${s.code}`, overdue: due < now, chargeId: undefined };
    });
  return [...fromCharges, ...fromSales].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
