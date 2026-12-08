"use client";

import type { CashEntry, CashEntryType, CashSession, ID, Sale } from "../types";
import { uid } from "../format";
import { openSession } from "../domain/cash";
import { db, useDB } from "./db";
import { useUI } from "./ui";

export class CashError extends Error {}

const round2 = (n: number) => Math.round(n * 100) / 100;

function pushEntry(entry: Omit<CashEntry, "id" | "date"> & { date?: string }) {
  const open = openSession(db.get().cashSessions);
  if (!open) return false;
  const e: CashEntry = { ...entry, id: uid("cx"), date: entry.date ?? new Date().toISOString(), amount: round2(entry.amount) };
  db.set((s) => ({ cashSessions: s.cashSessions.map((c) => (c.id === open.id ? { ...c, entries: [...c.entries, e] } : c)) }));
  return true;
}

export const cashApi = {
  current: () => openSession(db.get().cashSessions),
  open(openingAmount: number): CashSession {
    if (openSession(db.get().cashSessions)) throw new CashError("Já tem um caixa aberto. Feche antes de abrir outro.");
    const c: CashSession = { id: uid("caixa"), openedAt: new Date().toISOString(), openingAmount: round2(Math.max(0, openingAmount)), entries: [] };
    db.set((s) => ({ cashSessions: [...s.cashSessions, c] }));
    useUI.getState().markStep("caixa");
    return c;
  },
  /** Sangria (tira dinheiro) ou suprimento (põe dinheiro) */
  move(type: Extract<CashEntryType, "sangria" | "suprimento">, amount: number, note: string) {
    if (!(amount > 0)) throw new CashError("Digite um valor maior que zero.");
    if (!pushEntry({ type, amount, payment: "Dinheiro", note: note.trim() })) throw new CashError("Abra o caixa primeiro.");
  },
  /** Venda recebida entra sozinha no caixa aberto. Devolve false se não houver caixa aberto. */
  recordSale(sale: Pick<Sale, "id" | "code" | "total" | "payment">) {
    const open = openSession(db.get().cashSessions);
    if (open?.entries.some((e) => e.saleId === sale.id && e.type === "venda") && !open.entries.some((e) => e.saleId === sale.id && e.type === "estorno")) return true;
    return pushEntry({ type: "venda", amount: sale.total, payment: sale.payment || "Pix", note: `Venda #${sale.code}`, saleId: sale.id });
  },
  /** Estorna só se a venda entrou neste caixa (caixa já fechado não muda) */
  refundSale(sale: Pick<Sale, "id" | "code" | "total" | "payment">, note: string) {
    const open = openSession(db.get().cashSessions);
    if (!open?.entries.some((e) => e.saleId === sale.id && e.type === "venda")) return false;
    return pushEntry({ type: "estorno", amount: sale.total, payment: sale.payment || "Pix", note, saleId: sale.id });
  },
  close(counted?: number) {
    const open = openSession(db.get().cashSessions);
    if (!open) throw new CashError("Não tem caixa aberto.");
    const closedAt = new Date().toISOString();
    db.set((s) => ({
      cashSessions: s.cashSessions.map((c) => (c.id === open.id ? { ...c, closedAt, ...(counted !== undefined ? { countedAmount: round2(counted) } : {}) } : c)),
    }));
    return { ...open, closedAt, countedAmount: counted };
  },
  get: (id: ID) => db.get().cashSessions.find((c) => c.id === id),
};

export const useCashSessions = () => useDB((s) => s.cashSessions);
export const useOpenCash = () => useDB((s) => openSession(s.cashSessions));
