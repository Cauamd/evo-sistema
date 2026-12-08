import { describe, expect, it } from "vitest";
import { productProfitPercent, profitPercent, sumProfit, sumSalesProfit, unitProfit } from "@/lib/profit";

describe("lucro", () => {
  it("lucro por unidade em R$ e % sobre o custo", () => {
    expect(unitProfit(8, 5)).toBe(3);
    expect(productProfitPercent(8, 5)).toBeCloseTo(60);
    expect(profitPercent(3, 0, 8)).toBe(0);
  });

  it("usa o unitCost gravado em cada item, não o custo atual", () => {
    const old = { qty: 10, unitPrice: 2, unitCost: 1 };
    const recent = { qty: 5, unitPrice: 2, unitCost: 1.5 };
    expect(sumProfit([old, recent])).toEqual({ revenue: 30, cost: 17.5, profit: 12.5, percent: (12.5 / 17.5) * 100 });
  });

  it("soma várias vendas e marca prejuízo", () => {
    const r = sumSalesProfit([{ items: [{ qty: 1, unitPrice: 10, unitCost: 12 }] }, { items: [{ qty: 3, unitPrice: 0.1, unitCost: 0.05 }] }]);
    expect(r.profit).toBe(-1.85);
    expect(r.revenue).toBe(10.3);
  });
});

import { resolveCustomerTerm } from "@/lib/business";

describe("vocabulário do negócio", () => {
  const base = { customerTerm: "auto" as const, businessType: "beleza-saude" as const, businessOther: "" };
  it("não confunde nome próprio com palavra-chave", () => {
    expect(resolveCustomerTerm(base, "Salão da Paula")).toBe("cliente");
  });
  it("detecta aluno e paciente pelo nome ou descrição", () => {
    expect(resolveCustomerTerm(base, "Escola de Música Sol")).toBe("aluno");
    expect(resolveCustomerTerm({ ...base, businessOther: "aulas de violão" })).toBe("aluno");
    expect(resolveCustomerTerm(base, "Clínica Bem Estar")).toBe("paciente");
    expect(resolveCustomerTerm({ ...base, customerTerm: "aluno" }, "Clínica")).toBe("aluno");
  });
});
