"use client";

import type { ID, Purchase, PurchaseItem, PurchaseStatus } from "../types";
import { db, useDB } from "./db";
import { listsApi } from "./lists";
import { uid } from "../format";
import { applyStockChanges } from "../domain/stock";

/** Entrada no estoque (com histórico) + custo novo, a partir dos itens de uma compra */
function receiveIntoStock(p: Pick<Purchase, "id" | "code" | "items">, addToStock: boolean, updateCost: boolean) {
  const delta = addToStock ? stockDelta(p.items) : new Map<ID, number>();
  const costs = new Map<ID, number>();
  if (updateCost) for (const it of p.items) if (it.productId) costs.set(it.productId, it.unitPrice);
  const changes = [...delta].map(([productId, qty]) => ({ productId, delta: qty, type: "compra" as const, reason: `Compra #${p.code}`, refId: p.id }));
  const r = applyStockChanges(db.get().products, changes, new Date().toISOString(), () => uid("mv"));
  db.set((s) => ({
    stockMovements: [...s.stockMovements, ...r.movements],
    products: r.products.map((pr) => (costs.has(pr.id) ? { ...pr, cost: costs.get(pr.id)! } : pr)),
  }));
  return [...delta.values()].reduce((a, b) => a + b, 0);
}

export interface PurchaseInput {
  supplierId: ID;
  items: PurchaseItem[];
  date: string;
  dueDate: string;
  status: PurchaseStatus;
  received: boolean;
  payment: string;
  installments?: number;
}

function stockDelta(items: PurchaseItem[]) {
  const m = new Map<ID, number>();
  for (const it of items) if (it.productId) m.set(it.productId, (m.get(it.productId) ?? 0) + it.qty);
  return m;
}

export const purchasesApi = {
  list: () => db.get().purchases,
  get: (id: ID) => db.get().purchases.find((p) => p.id === id),
  /** Com received + updateCost, o custo dos produtos passa a ser o valor pago */
  create(input: PurchaseInput, updateCost = false): Purchase {
    const code = db.get().counters.purchase;
    const payment = listsApi.ensure("paymentMethods", input.payment);
    const p: Purchase = {
      ...input,
      payment,
      installments: payment === "Cartão de crédito" ? input.installments : undefined,
      id: `c-${code}`,
      code,
      total: Math.round(input.items.reduce((s, it) => s + it.qty * it.unitPrice, 0) * 100) / 100,
    };
    db.set((s) => ({ purchases: [...s.purchases, p], counters: { ...s.counters, purchase: code + 1 } }));
    if (input.received) receiveIntoStock(p, true, updateCost);
    return p;
  },
  setStatus(id: ID, status: PurchaseStatus) {
    db.set((s) => ({ purchases: s.purchases.map((p) => (p.id === id ? { ...p, status } : p)) }));
  },
  /**
   * Marca como recebida e, se pedido, soma as quantidades no estoque.
   * Com updateCost, o preço de compra do produto passa a ser o valor pago:
   * as próximas vendas usam esse custo; as antigas mantêm o custo gravado.
   */
  receive(id: ID, addToStock: boolean, updateCost = false) {
    const p = db.get().purchases.find((x) => x.id === id);
    if (!p || p.received) return 0;
    db.set((s) => ({ purchases: s.purchases.map((x) => (x.id === id ? { ...x, received: true } : x)) }));
    return receiveIntoStock(p, addToStock, updateCost);
  },
  remove(id: ID) {
    const purchase = db.get().purchases.find((p) => p.id === id);
    db.set((s) => ({ purchases: s.purchases.filter((p) => p.id !== id) }));
    return purchase;
  },
  restore(p?: Purchase) {
    if (p) db.set((s) => ({ purchases: [...s.purchases, p] }));
  },
};

export const usePurchases = () => useDB((s) => s.purchases);
