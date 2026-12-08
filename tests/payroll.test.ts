import { describe, expect, it } from "vitest";
import { commissionFor, computePayment, dueDateFor, paymentReminders, sellerSales, type Adjustment, type Employee } from "@/lib/domain/payroll";

const sale = (id: string, total: number, date: string, sellerId?: string, canceledAt?: string) => ({ id, total, date, sellerId, canceledAt });
const emp = (e: Partial<Employee>): Employee => ({
  id: "e1", name: "Ana Souza", role: "Atendente", cpf: "", phone: "", pixKey: "", payType: "mensal", amount: 2000, commissionPct: 0, payDay: 5, active: true, createdAt: "", ...e,
});

describe("cálculo de comissão", () => {
  const sales = [
    sale("1", 1000, "2026-12-03T12:00:00"),
    sale("2", 500, "2026-12-20T12:00:00", "e1"),
    sale("3", 250.5, "2026-12-28T12:00:00", "e1"),
    sale("4", 900, "2026-12-10T12:00:00", "e1", "2026-12-11T00:00:00"),
    sale("5", 300, "2026-11-30T12:00:00", "e1"),
    sale("6", 700, "2026-12-15T12:00:00", "e2"),
  ];

  it("só conta vendas do vendedor, do mês e não canceladas", () => {
    expect(sellerSales(sales, "e1", "2026-12").map((s) => s.id)).toEqual(["2", "3"]);
  });

  it("aplica o percentual sobre o total e arredonda em centavos", () => {
    expect(commissionFor(sellerSales(sales, "e1", "2026-12"), 5)).toEqual({ salesTotal: 750.5, commission: 37.53 });
    expect(commissionFor([], 10)).toEqual({ salesTotal: 0, commission: 0 });
  });

  it("o total do mês entra no pagamento junto com base, vales e descontos", () => {
    const adj: Adjustment[] = [
      { id: "a1", employeeId: "e1", type: "vale", amount: 200, note: "", date: "2026-12-10T10:00:00" },
      { id: "a2", employeeId: "e1", type: "desconto", amount: 50, note: "", date: "2026-12-12T10:00:00" },
      { id: "a3", employeeId: "e1", type: "vale", amount: 999, note: "", date: "2027-01-02T10:00:00" },
      { id: "a4", employeeId: "e1", type: "vale", amount: 80, note: "", date: "2026-12-01T10:00:00", paymentId: "old" },
    ];
    const b = computePayment({ employee: emp({ commissionPct: 5 }), sales, adjustments: adj, period: "2026-12" });
    expect(b).toMatchObject({ base: 2000, commission: 37.53, advances: 200, discounts: 50, total: 1787.53, adjustmentIds: ["a1", "a2"] });
  });

  it("diária multiplica pelos dias; só comissão não tem base; nunca negativo", () => {
    expect(computePayment({ employee: emp({ payType: "diaria", amount: 120 }), sales: [], adjustments: [], period: "2026-12", days: 18 }).total).toBe(2160);
    expect(computePayment({ employee: emp({ payType: "comissao", amount: 0, commissionPct: 10 }), sales, adjustments: [], period: "2026-12" }).total).toBe(75.05);
    const neg = computePayment({ employee: emp({ amount: 100 }), sales: [], adjustments: [{ id: "x", employeeId: "e1", type: "vale", amount: 500, note: "", date: "2026-12-01" }], period: "2026-12" });
    expect(neg.total).toBe(0);
  });

  it("dia 31 vira o último dia em mês curto e o lembrete sai na véspera", () => {
    expect(dueDateFor("2027-02", 31).getDate()).toBe(28);
    const r = paymentReminders([emp({ payDay: 8 })], [], new Date(2026, 11, 7, 9));
    expect(r).toEqual([expect.objectContaining({ when: "amanha", period: "2026-12" })]);
    expect(paymentReminders([emp({ payDay: 8 })], [{ employeeId: "e1", period: "2026-12", status: "agendado" }], new Date(2026, 11, 7, 9))).toEqual([]);
  });
});
