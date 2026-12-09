"use client";

import { useMemo } from "react";
import type { ID, Sale, SaleItem, SaleStatus } from "../types";
import { int, uid } from "../format";
import { applyStockChanges, checkStock, saleStockChanges } from "../domain/stock";
import { db, useDB } from "./db";
import { useUI } from "./ui";
import { cashApi } from "./cash";
import { activeUnitId, unitOfSale, useUnitScope, useUnits } from "./units";
import { auditAction } from "../access";

export interface SaleInput {
  customerId: ID;
  /** O custo (unitCost) é preenchido aqui, com o custo do produto neste instante */
  items: Omit<SaleItem, "unitCost">[];
  status: SaleStatus;
  date?: string;
  /** Forma de recebimento. Vai para o caixa aberto quando a venda é recebida. */
  payment?: string;
  sellerId?: ID;
}

export class StockError extends Error {
  constructor(
    message: string,
    /** Produto sem saldo (para oferecer "Ajustar estoque") */
    readonly productId?: ID,
  ) {
    super(message);
  }
}

export const DEFAULT_SALE_PAYMENT = "Pix";

export const salesApi = {
  /** Vendas válidas (sem as canceladas) */
  list: () => db.get().sales.filter((s) => !s.canceledAt),
  get: (id: ID) => db.get().sales.find((s) => s.id === id),
  /**
   * Registra a venda: baixa o estoque (com histórico), grava o preço praticado
   * e, se já foi recebida, lança no caixa aberto. Bloqueia sem saldo.
   */
  create(input: SaleInput): Sale {
    const state = db.get();
    const check = checkStock(state.products, input.items);
    if (!check.ok) {
      if (check.reason === "missing") throw new StockError("Um dos produtos foi excluído. Escolha outro.");
      throw new StockError(
        check.available === 0
          ? `${check.name} está sem estoque. Ajuste o estoque ou registre uma compra para repor.`
          : `Restam ${int(check.available)} un. de ${check.name}. Diminua a quantidade ou ajuste o estoque.`,
        check.productId,
      );
    }
    const date = input.date ?? new Date().toISOString();
    const code = state.counters.sale;
    const items: SaleItem[] = input.items.map((it) => ({ ...it, unitCost: state.products.find((p) => p.id === it.productId)!.cost }));
    const sale: Sale = {
      id: `s${code}`,
      code,
      customerId: input.customerId,
      date,
      items,
      total: Math.round(items.reduce((s, it) => s + it.qty * it.unitPrice, 0) * 100) / 100,
      status: input.status,
      payment: input.payment || DEFAULT_SALE_PAYMENT,
      ...(input.sellerId ? { sellerId: input.sellerId } : {}),
      ...(activeUnitId() ? { unitId: activeUnitId() } : {}),
    };
    const stock = applyStockChanges(state.products, saleStockChanges(items, code, sale.id, "venda"), date, () => uid("mv"));
    const sold = new Set(items.map((i) => i.productId));
    db.set((s) => ({
      sales: [...s.sales, sale],
      counters: { ...s.counters, sale: code + 1 },
      stockMovements: [...s.stockMovements, ...stock.movements],
      products: stock.products.map((p) => {
        if (!sold.has(p.id)) return p;
        const price = input.items.find((i) => i.productId === p.id)!.unitPrice;
        return { ...p, priceHistory: [...p.priceHistory, { date, price, saleId: sale.id }].slice(-12) };
      }),
    }));
    if (sale.status === "recebida") cashApi.recordSale(sale);
    useUI.getState().markStep("venda");
    auditAction("Registrou uma venda", `#${sale.code}`);
    return sale;
  },
  /** Marcar como recebida lança no caixa; voltar para "a receber" estorna */
  setStatus(id: ID, status: SaleStatus) {
    const sale = db.get().sales.find((x) => x.id === id);
    if (!sale || sale.canceledAt || sale.status === status) return;
    db.set((s) => ({ sales: s.sales.map((x) => (x.id === id ? { ...x, status } : x)) }));
    if (status === "recebida") cashApi.recordSale(sale);
    else cashApi.refundSale(sale, "Voltou para a receber");
  },
  /** Cancela: devolve o estoque, estorna do caixa aberto e sai dos totais */
  cancel(id: ID) {
    const sale = db.get().sales.find((x) => x.id === id);
    if (!sale || sale.canceledAt) return;
    const now = new Date().toISOString();
    const stock = applyStockChanges(db.get().products, saleStockChanges(sale.items, sale.code, sale.id, "cancelamento"), now, () => uid("mv"));
    db.set((s) => ({
      sales: s.sales.map((x) => (x.id === id ? { ...x, canceledAt: now } : x)),
      products: stock.products,
      stockMovements: [...s.stockMovements, ...stock.movements],
    }));
    if (sale.status === "recebida") cashApi.refundSale(sale, `Venda #${sale.code} cancelada`);
    auditAction("Cancelou uma venda", `#${sale.code}`);
  },
};

/** Vendas válidas (sem as canceladas): use nos totais, relatórios e gráficos */
export const useSales = () => {
  const all = useDB((s) => s.sales);
  const scope = useUnitScope();
  const units = useUnits((s) => s.units);
  // com 2 unidades (Deluxe), o seletor do topo filtra as vendas da unidade escolhida
  return useMemo(() => all.filter((s) => !s.canceledAt && (scope === "all" || unitOfSale(s, units) === scope)), [all, scope, units]);
};

/** Todas, inclusive canceladas (lista de vendas) */
export const useAllSales = () => {
  const all = useDB((s) => s.sales);
  const scope = useUnitScope();
  const units = useUnits((s) => s.units);
  return useMemo(() => (scope === "all" ? all : all.filter((s) => unitOfSale(s, units) === scope)), [all, scope, units]);
};
