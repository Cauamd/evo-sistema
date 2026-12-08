import type { ID, Product, StockMovement, StockMovementType } from "../types";

/** Estoque mínimo padrão quando o produto não tem um definido */
export const LOW_STOCK = 5;

export const minStockOf = (p: Pick<Product, "minStock">) => p.minStock ?? LOW_STOCK;

export type StockLevel = "sem" | "baixo" | "ok";

export function stockLevelOf(p: Pick<Product, "stock" | "minStock" | "service">): StockLevel {
  if (p.service) return "ok";
  if (p.stock <= 0) return "sem";
  return p.stock <= minStockOf(p) ? "baixo" : "ok";
}

/** Soma as quantidades por produto (o mesmo produto pode aparecer em mais de uma linha) */
export function aggregateQty(items: { productId?: ID; qty: number }[]): Map<ID, number> {
  const m = new Map<ID, number>();
  for (const it of items) if (it.productId) m.set(it.productId, (m.get(it.productId) ?? 0) + it.qty);
  return m;
}

export type StockCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "insufficient"; productId: ID; name: string; available: number; needed: number };

/** Confere se há saldo para todos os itens. Serviços não têm estoque e sempre passam. */
export function checkStock(products: Product[], items: { productId: ID; qty: number }[]): StockCheck {
  for (const [pid, needed] of aggregateQty(items)) {
    const p = products.find((x) => x.id === pid);
    if (!p) return { ok: false, reason: "missing", productId: pid, name: "", available: 0, needed };
    if (p.service) continue;
    if (p.stock < needed) return { ok: false, reason: "insufficient", productId: pid, name: p.name, available: p.stock, needed };
  }
  return { ok: true };
}

export interface StockChange {
  productId: ID;
  /** + entra, - sai */
  delta: number;
  type: StockMovementType;
  reason: string;
  refId?: ID;
}

/**
 * Aplica variações no saldo e devolve os produtos novos + o histórico gerado.
 * Serviços são ignorados. O saldo nunca fica negativo.
 */
export function applyStockChanges(
  products: Product[],
  changes: StockChange[],
  date: string,
  makeId: () => ID,
): { products: Product[]; movements: StockMovement[] } {
  const balance = new Map(products.map((p) => [p.id, p.stock]));
  const service = new Set(products.filter((p) => p.service).map((p) => p.id));
  const movements: StockMovement[] = [];
  for (const c of changes) {
    if (!balance.has(c.productId) || service.has(c.productId) || c.delta === 0) continue;
    const before = balance.get(c.productId)!;
    const after = Math.max(0, before + c.delta);
    balance.set(c.productId, after);
    movements.push({ id: makeId(), productId: c.productId, type: c.type, delta: after - before, balance: after, reason: c.reason, date, refId: c.refId });
  }
  return {
    products: products.map((p) => (balance.get(p.id) !== p.stock ? { ...p, stock: balance.get(p.id)! } : p)),
    movements,
  };
}

/** Variações de uma venda concluída (sai) ou cancelada (volta) */
export function saleStockChanges(items: { productId: ID; qty: number }[], saleCode: number, saleId: ID, kind: "venda" | "cancelamento"): StockChange[] {
  const sign = kind === "venda" ? -1 : 1;
  return [...aggregateQty(items)].map(([productId, qty]) => ({
    productId,
    delta: sign * qty,
    type: kind,
    reason: kind === "venda" ? `Venda #${saleCode}` : `Venda #${saleCode} cancelada`,
    refId: saleId,
  }));
}

/** Variações de uma contagem de inventário: cada produto vai para o número contado */
export function inventoryChanges(products: Product[], counted: Record<ID, number>): StockChange[] {
  return Object.entries(counted)
    .map(([productId, qty]) => {
      const p = products.find((x) => x.id === productId);
      return p ? { productId, delta: Math.max(0, Math.floor(qty)) - p.stock, type: "inventario" as const, reason: "Inventário (contagem)" } : null;
    })
    .filter((c): c is NonNullable<typeof c> => !!c && c.delta !== 0);
}
