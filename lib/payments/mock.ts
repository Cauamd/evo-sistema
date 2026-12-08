import type { PaymentProvider, ProviderPayment, ProviderResult, ProviderStatus } from "./provider";

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

interface MockState {
  balance: number;
  payments: Record<string, { payment: ProviderPayment; status: ProviderStatus }>;
}

const KEY = "evo-mock-gateway";
const memory = new Map<string, string>();
const memoryKV: KV = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };

/**
 * Gateway de mentira, salvo no localStorage. Simula saldo, sucesso e falha.
 * Não move dinheiro nenhum.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "Simulador (sem dinheiro real)";

  constructor(
    private opts: { failRate?: number; initialBalance?: number; latency?: number; storage?: KV; random?: () => number } = {},
  ) {}

  private get kv(): KV {
    if (this.opts.storage) return this.opts.storage;
    return typeof localStorage !== "undefined" ? localStorage : memoryKV;
  }

  private read(): MockState {
    try {
      const raw = this.kv.getItem(KEY);
      if (raw) return JSON.parse(raw) as MockState;
    } catch {
      /* estado corrompido: recomeça */
    }
    return { balance: this.opts.initialBalance ?? 15000, payments: {} };
  }

  private write(s: MockState) {
    this.kv.setItem(KEY, JSON.stringify(s));
  }

  private wait() {
    const ms = this.opts.latency ?? 700;
    return ms ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  private result(ref: string, status: ProviderStatus, extra: Partial<ProviderResult> = {}): ProviderResult {
    return { ref, status, at: new Date().toISOString(), ...extra };
  }

  async schedule(payment: ProviderPayment) {
    await this.wait();
    const s = this.read();
    const ref = `mock_${payment.id}_${Date.now().toString(36)}`;
    s.payments[ref] = { payment, status: "aguardando-aprovacao" };
    this.write(s);
    return this.result(ref, "aguardando-aprovacao");
  }

  async approve(ref: string) {
    await this.wait();
    const s = this.read();
    const p = s.payments[ref];
    if (!p) return this.result(ref, "falhou", { failReason: "Pagamento não encontrado no gateway." });
    if (p.status !== "aguardando-aprovacao") return this.result(ref, p.status);
    const rnd = (this.opts.random ?? Math.random)();
    let out: ProviderResult;
    if (p.payment.amount > s.balance) {
      p.status = "falhou";
      out = this.result(ref, "falhou", { failReason: "Saldo insuficiente na conta." });
    } else if (rnd < (this.opts.failRate ?? 0.1)) {
      p.status = "falhou";
      out = this.result(ref, "falhou", { failReason: "O banco recusou a transferência. Confira a chave Pix e tente de novo." });
    } else {
      p.status = "pago";
      s.balance = Math.round((s.balance - p.payment.amount) * 100) / 100;
      out = this.result(ref, "pago", { receiptId: `E${Date.now()}${Math.floor(rnd * 1e6)}` });
    }
    this.write(s);
    return out;
  }

  async cancel(ref: string) {
    await this.wait();
    const s = this.read();
    const p = s.payments[ref];
    if (p && p.status !== "pago") p.status = "cancelado";
    this.write(s);
    return this.result(ref, p?.status ?? "cancelado");
  }

  async status(ref: string) {
    return this.read().payments[ref]?.status ?? "cancelado";
  }

  async balance() {
    return this.read().balance;
  }
}
