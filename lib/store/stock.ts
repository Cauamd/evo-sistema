"use client";

import type { ID, StockMovementType } from "../types";
import { uid } from "../format";
import { applyStockChanges, inventoryChanges, type StockChange } from "../domain/stock";
import { db, useDB } from "./db";

export class StockMoveError extends Error {}

export type ManualMove = Extract<StockMovementType, "entrada" | "saida" | "ajuste" | "perda">;

export const MOVE_LABEL: Record<StockMovementType, string> = {
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste",
  perda: "Perda",
  venda: "Venda",
  cancelamento: "Venda cancelada",
  compra: "Compra",
  inventario: "Inventário",
};

function apply(changes: StockChange[], date = new Date().toISOString()) {
  const r = applyStockChanges(db.get().products, changes, date, () => uid("mv"));
  db.set((s) => ({ products: r.products, stockMovements: [...s.stockMovements, ...r.movements] }));
  return r.movements;
}

export const stockApi = {
  /** Movimento lançado à mão. No ajuste, `qty` é o saldo novo (o que você contou). */
  move(productId: ID, type: ManualMove, qty: number, reason: string, date?: string) {
    const p = db.get().products.find((x) => x.id === productId);
    if (!p) throw new StockMoveError("Produto não encontrado.");
    if (p.service) throw new StockMoveError("Serviço não tem estoque.");
    const n = Math.floor(qty);
    if (type === "ajuste") {
      if (n < 0) throw new StockMoveError("O saldo não pode ser negativo.");
      if (n === p.stock) throw new StockMoveError("O saldo já é esse. Nada mudou.");
    } else {
      if (!(n > 0)) throw new StockMoveError("Digite uma quantidade maior que zero.");
      if ((type === "saida" || type === "perda") && n > p.stock) throw new StockMoveError(`Só tem ${p.stock} no estoque. Para zerar, tire ${p.stock}.`);
    }
    const delta = type === "ajuste" ? n - p.stock : type === "entrada" ? n : -n;
    return apply([{ productId, delta, type, reason: reason.trim() || MOVE_LABEL[type] }], date)[0];
  },
  /** Inventário: cada produto vai para o número contado */
  inventory(counted: Record<ID, number>) {
    return apply(inventoryChanges(db.get().products, counted));
  },
  apply,
  history: (productId: ID) => db.get().stockMovements.filter((m) => m.productId === productId),
};

export const useStockMovements = () => useDB((s) => s.stockMovements);
