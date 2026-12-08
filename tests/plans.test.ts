import { describe, expect, it } from "vitest";
import {
  FEATURES,
  PLANS,
  PLAN_ORDER,
  checkLimit,
  freeMonths,
  hasFeature,
  hasModule,
  minPlanFor,
  minPlanForFeature,
  monthlyOnAnnual,
  planById,
  planPriceLabel,
  yearlySavings,
} from "@/lib/plans";
import { canCreate, usageOf } from "@/lib/domain/limits";

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));

describe("limites do Essencial", () => {
  it("20 produtos, 10 clientes, 15 vendas por mês e 1 usuário", () => {
    expect(planById("essencial").limits).toEqual({ produtos: 20, clientes: 10, vendasMes: 15, usuarios: 1 });
  });

  it("deixa criar até o limite e bloqueia o próximo", () => {
    expect(checkLimit("essencial", "produtos", 19)).toMatchObject({ ok: true, remaining: 1 });
    expect(checkLimit("essencial", "produtos", 20)).toMatchObject({ ok: false, remaining: 0, limit: 20 });
    expect(checkLimit("essencial", "clientes", 10).ok).toBe(false);
  });

  it("vendas contam só no mês corrente e sem as canceladas", () => {
    const now = new Date(2026, 11, 8, 12);
    const sales = [
      ...Array.from({ length: 14 }, () => ({ date: "2026-12-03T10:00:00" })),
      { date: "2026-12-05T10:00:00", canceledAt: "2026-12-05T11:00:00" },
      { date: "2026-11-30T10:00:00" },
    ];
    const data = { products: [], customers: [], sales };
    expect(usageOf("vendasMes", data, now)).toBe(14);
    expect(canCreate("essencial", "vendasMes", data, now).ok).toBe(true);
    expect(canCreate("essencial", "vendasMes", { ...data, sales: [...sales, { date: "2026-12-07T10:00:00" }] }, now).ok).toBe(false);
  });

  it("planos pagos e o teste grátis não têm limite de cadastro", () => {
    for (const p of ["pro", "completo", "deluxe", "teste"] as const) {
      expect(canCreate(p, "produtos", { products: items(500), customers: [], sales: [] }).ok).toBe(true);
    }
  });

  it("usuários: 1 no Pro, 3 no Completo, ilimitado no Deluxe", () => {
    expect(planById("pro").limits.usuarios).toBe(1);
    expect(planById("completo").limits.usuarios).toBe(3);
    expect(planById("deluxe").limits.usuarios).toBeNull();
  });
});

describe("preço anual", () => {
  it("valores da tabela", () => {
    expect(PLANS.map((p) => [p.id, p.price.mensal, p.price.anual])).toEqual([
      ["essencial", 0, 0],
      ["pro", 49.9, 499],
      ["completo", 109.9, 1099],
      ["deluxe", 189.9, 1899],
    ]);
  });

  it("anual = 2 meses grátis em todos os planos pagos", () => {
    for (const p of PLANS.filter((x) => x.price.mensal > 0)) expect(freeMonths(p)).toBe(2);
    expect(yearlySavings(planById("pro"))).toBe(99.8);
    expect(yearlySavings(planById("deluxe"))).toBe(379.8);
  });

  it("equivalente mensal do anual e rótulos", () => {
    expect(monthlyOnAnnual(planById("pro"))).toBe(41.58);
    expect(planPriceLabel(planById("completo"), "anual")).toBe("R$ 1.099/ano");
    expect(planPriceLabel(planById("deluxe"))).toBe("R$ 189,90/mês");
    expect(planPriceLabel(planById("essencial"))).toBe("Grátis");
  });
});

describe("minPlan por recurso", () => {
  it("cada recurso tem um plano mínimo válido", () => {
    for (const f of FEATURES) expect(PLAN_ORDER).toContain(f.minPlan);
  });

  it("exclusivos do Deluxe", () => {
    for (const id of ["cobranca", "conciliacao", "pagamento-equipe-pix", "dre-fluxo", "filiais", "marca-propria", "lembretes-whatsapp", "suporte-prioritario"] as const) {
      expect(minPlanForFeature(id).id).toBe("deluxe");
      expect(hasFeature("completo", id)).toBe(false);
      expect(hasFeature("deluxe", id)).toBe(true);
    }
  });

  it("quem libera um recurso libera para os planos acima", () => {
    expect(minPlanForFeature("exportar-excel").id).toBe("pro");
    expect(minPlanForFeature("exportar-pdf").id).toBe("completo");
    expect(hasFeature("essencial", "exportar-excel")).toBe(false);
    expect(hasFeature("completo", "exportar-excel")).toBe(true);
    expect(hasFeature("teste", "cobranca")).toBe(true);
  });

  it("módulos e níveis: Equipe começa no Completo, Avançado só no Deluxe", () => {
    expect(minPlanFor("equipe").id).toBe("completo");
    expect(minPlanFor("estoque").id).toBe("pro");
    expect(minPlanFor("vendas", "intermediario").id).toBe("completo");
    expect(minPlanFor("equipe", "avancado").id).toBe("deluxe");
    expect(hasModule("pro", "equipe")).toBe(false);
    expect(hasModule("essencial", "funil")).toBe(false);
  });
});
