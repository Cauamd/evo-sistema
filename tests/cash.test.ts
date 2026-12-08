import { describe, expect, it } from "vitest";
import { cashSummary } from "@/lib/domain/cash";
import type { CashSession, Sale } from "@/lib/types";

const s = (id: string, items: Sale["items"], canceledAt?: string) => ({ id, items, canceledAt });
const sales = [
  s("s1", [{ productId: "a", name: "A", qty: 2, unitPrice: 50, unitCost: 30 }]),
  s("s2", [{ productId: "b", name: "B", qty: 1, unitPrice: 80, unitCost: 20 }]),
  s("s3", [{ productId: "a", name: "A", qty: 1, unitPrice: 50, unitCost: 30 }], "2026-12-07T15:00:00Z"),
];
const session: CashSession = {
  id: "c1",
  openedAt: "2026-12-07T08:00:00Z",
  openingAmount: 100,
  entries: [
    { id: "1", type: "venda", amount: 100, payment: "Dinheiro", note: "", date: "", saleId: "s1" },
    { id: "2", type: "venda", amount: 80, payment: "Pix", note: "", date: "", saleId: "s2" },
    { id: "3", type: "venda", amount: 50, payment: "Dinheiro", note: "", date: "", saleId: "s3" },
    { id: "4", type: "estorno", amount: 50, payment: "Dinheiro", note: "", date: "", saleId: "s3" },
    { id: "5", type: "sangria", amount: 60, payment: "Dinheiro", note: "", date: "" },
    { id: "6", type: "suprimento", amount: 20, payment: "Dinheiro", note: "", date: "" },
  ],
};

describe("fechamento de caixa", () => {
  it("esperado em dinheiro = abertura + vendas em dinheiro + suprimento − sangria − estorno", () => {
    const r = cashSummary(session, sales);
    expect(r.expectedCash).toBe(160);
    expect(r.byPayment).toEqual({ Dinheiro: 100, Pix: 80 });
    expect(r.sales).toBe(230);
    expect(r.refunds).toBe(50);
    expect(r.netTotal).toBe(240);
    expect(r.difference).toBeUndefined();
  });

  it("contado x esperado mostra a diferença (falta é negativa)", () => {
    expect(cashSummary(session, sales, 150).difference).toBe(-10);
    expect(cashSummary(session, sales, 160).difference).toBe(0);
    expect(cashSummary({ ...session, countedAmount: 175 }, sales).difference).toBe(15);
  });

  it("lucro do caixa usa o custo gravado e ignora vendas estornadas", () => {
    const r = cashSummary(session, sales);
    expect(r.profit).toMatchObject({ revenue: 180, cost: 80, profit: 100 });
  });
});
