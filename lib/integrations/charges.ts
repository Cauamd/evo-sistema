/** Cobrança de clientes (Pix, boleto, cartão) com baixa automática. Deluxe. */
export type ChargeMethod = "pix" | "boleto" | "cartao";
export type ChargeStatus = "aberta" | "paga" | "vencida" | "cancelada";

export interface Charge {
  id: string;
  saleId: string;
  amount: number;
  method: ChargeMethod;
  dueDate: string;
  status: ChargeStatus;
  /** Copia-e-cola, linha digitável ou link de pagamento */
  paymentCode: string;
}

export interface ChargeProvider {
  readonly name: string;
  create(input: Omit<Charge, "id" | "status" | "paymentCode">): Promise<Charge>;
  status(id: string): Promise<ChargeStatus>;
  cancel(id: string): Promise<void>;
  /** Lembrete ao cliente (WhatsApp). O provedor real usa a API oficial do WhatsApp. */
  remind(id: string, phone: string): Promise<void>;
}

/** MOCK: gera códigos falsos e guarda só em memória. Não cobra ninguém. */
export class MockChargeProvider implements ChargeProvider {
  readonly name = "Cobrança simulada";
  private charges = new Map<string, Charge>();
  async create(input: Omit<Charge, "id" | "status" | "paymentCode">) {
    const id = `ch_${Math.random().toString(36).slice(2, 10)}`;
    const c: Charge = { ...input, id, status: "aberta", paymentCode: `SIMULADO-${input.method.toUpperCase()}-${id}` };
    this.charges.set(id, c);
    return c;
  }
  async status(id: string) {
    return this.charges.get(id)?.status ?? "cancelada";
  }
  async cancel(id: string) {
    const c = this.charges.get(id);
    if (c) this.charges.set(id, { ...c, status: "cancelada" });
  }
  async remind() {
    // sem envio real
  }
}

let provider: ChargeProvider = new MockChargeProvider();
export const getChargeProvider = () => provider;
export const setChargeProvider = (p: ChargeProvider) => {
  provider = p;
};
