import { describe, expect, it } from "vitest";
import { MockPaymentProvider } from "@/lib/payments/mock";

const kv = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const pay = (amount: number) => ({ id: "p1", amount, dueDate: "", payee: { name: "Ana", pixKey: "x" }, description: "" });

describe("MockPaymentProvider", () => {
  it("agenda aguardando aprovação e só paga ao aprovar, descontando o saldo", async () => {
    const p = new MockPaymentProvider({ latency: 0, failRate: 0, initialBalance: 1000, storage: kv() });
    const s = await p.schedule(pay(300));
    expect(s.status).toBe("aguardando-aprovacao");
    expect(await p.balance()).toBe(1000);
    const a = await p.approve(s.ref);
    expect(a.status).toBe("pago");
    expect(await p.balance()).toBe(700);
  });

  it("falha sem saldo ou quando o banco recusa", async () => {
    const p = new MockPaymentProvider({ latency: 0, failRate: 0, initialBalance: 100, storage: kv() });
    expect((await p.approve((await p.schedule(pay(300))).ref)).failReason).toMatch(/Saldo/);
    const q = new MockPaymentProvider({ latency: 0, failRate: 1, initialBalance: 1000, storage: kv(), random: () => 0.5 });
    expect((await q.approve((await q.schedule(pay(10))).ref)).status).toBe("falhou");
  });
});
