import { describe, expect, it } from "vitest";
import { applyStockChanges, checkStock, inventoryChanges, saleStockChanges, stockLevelOf } from "@/lib/domain/stock";
import type { Product } from "@/lib/types";

const prod = (id: string, stock: number, extra: Partial<Product> = {}): Product => ({
  id, name: `P${id}`, category: "X", cost: 5, price: 8, stock, priceHistory: [], createdAt: "2026-01-01T00:00:00.000Z", ...extra,
});
let n = 0;
const mk = () => `m${++n}`;

describe("baixa de estoque", () => {
  it("venda concluída desconta, somando linhas do mesmo produto", () => {
    const products = [prod("a", 10), prod("b", 3)];
    const items = [{ productId: "a", qty: 2 }, { productId: "a", qty: 3 }, { productId: "b", qty: 1 }];
    const r = applyStockChanges(products, saleStockChanges(items, 1001, "s1001", "venda"), "2026-12-07T10:00:00Z", mk);
    expect(r.products.find((p) => p.id === "a")!.stock).toBe(5);
    expect(r.products.find((p) => p.id === "b")!.stock).toBe(2);
    expect(r.movements).toHaveLength(2);
    expect(r.movements[0]).toMatchObject({ productId: "a", type: "venda", delta: -5, balance: 5, refId: "s1001" });
  });

  it("venda cancelada devolve o que saiu", () => {
    const items = [{ productId: "a", qty: 4 }];
    const after = applyStockChanges([prod("a", 10)], saleStockChanges(items, 1, "s1", "venda"), "t", mk).products;
    const back = applyStockChanges(after, saleStockChanges(items, 1, "s1", "cancelamento"), "t", mk);
    expect(back.products[0].stock).toBe(10);
    expect(back.movements[0]).toMatchObject({ type: "cancelamento", delta: 4 });
  });

  it("bloqueia venda sem saldo e informa o disponível", () => {
    const r = checkStock([prod("a", 2)], [{ productId: "a", qty: 1 }, { productId: "a", qty: 2 }]);
    expect(r).toEqual({ ok: false, reason: "insufficient", productId: "a", name: "Pa", available: 2, needed: 3 });
    expect(checkStock([prod("a", 3)], [{ productId: "a", qty: 3 }])).toEqual({ ok: true });
  });

  it("produto excluído é bloqueado; serviço nunca é", () => {
    expect(checkStock([], [{ productId: "z", qty: 1 }])).toMatchObject({ ok: false, reason: "missing" });
    expect(checkStock([prod("s", 0, { service: true })], [{ productId: "s", qty: 9 }])).toEqual({ ok: true });
  });

  it("serviço não gera movimentação e saldo nunca fica negativo", () => {
    const r = applyStockChanges([prod("s", 0, { service: true }), prod("a", 1)], [
      { productId: "s", delta: -1, type: "venda", reason: "" },
      { productId: "a", delta: -5, type: "perda", reason: "" },
    ], "t", mk);
    expect(r.movements).toHaveLength(1);
    expect(r.movements[0]).toMatchObject({ productId: "a", delta: -1, balance: 0 });
  });

  it("inventário leva cada item ao número contado", () => {
    const products = [prod("a", 10), prod("b", 4)];
    const ch = inventoryChanges(products, { a: 7, b: 4 });
    expect(ch).toEqual([{ productId: "a", delta: -3, type: "inventario", reason: "Inventário (contagem)" }]);
  });

  it("nível de estoque respeita o mínimo do produto", () => {
    expect(stockLevelOf(prod("a", 0))).toBe("sem");
    expect(stockLevelOf(prod("a", 5))).toBe("baixo");
    expect(stockLevelOf(prod("a", 8, { minStock: 10 }))).toBe("baixo");
    expect(stockLevelOf(prod("a", 6))).toBe("ok");
  });
});
