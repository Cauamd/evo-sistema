/**
 * Cobrança de clientes (Pix, boleto, cartão) com baixa automática. Deluxe.
 *
 * PONTO DE TROCA: implemente ChargeProvider no back-end com o gateway do PRÓPRIO cliente
 * (ex.: Asaas, com a chave da conta dele guardada no servidor) e registre com
 * setChargeProvider(). O webhook "pagamento confirmado" do gateway chama
 * chargesApi.applyPaid(ref) (lib/store/charges.ts). A Evo não recebe nem repassa dinheiro.
 */
export type ChargeMethod = "pix" | "boleto" | "cartao";
export type ProviderChargeStatus = "pendente" | "paga" | "cancelada";

export interface ChargeRequest {
  amount: number;
  method: ChargeMethod;
  dueDate: string;
  customer: { name: string; doc?: string; phone?: string };
  description: string;
}

export interface ProviderCharge {
  ref: string;
  status: ProviderChargeStatus;
  /** Pix copia-e-cola */
  pixCode?: string;
  /** Linha digitável do boleto */
  barcode?: string;
  /** Link de pagamento (cartão ou página do gateway) */
  link: string;
}

export interface ChargeProvider {
  readonly name: string;
  create(input: ChargeRequest): Promise<ProviderCharge>;
  cancel(ref: string): Promise<void>;
  status(ref: string): Promise<ProviderChargeStatus>;
}

const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");

/** MOCK: gera códigos de mentira, guarda só em memória. Não cobra ninguém. */
export class MockChargeProvider implements ChargeProvider {
  readonly name = "Cobrança simulada";
  private charges = new Map<string, ProviderChargeStatus>();
  async create(input: ChargeRequest): Promise<ProviderCharge> {
    const ref = `pay_${Math.random().toString(36).slice(2, 12)}`;
    this.charges.set(ref, "pendente");
    const cents = String(Math.round(input.amount * 100)).padStart(10, "0");
    return {
      ref,
      status: "pendente",
      pixCode: input.method === "pix" ? `00020126SIMULADO0014BR.GOV.BCB.PIX0136${ref}5204000053039865406${input.amount.toFixed(2)}5802BR6304${digits(4)}` : undefined,
      barcode: input.method === "boleto" ? `23793.${digits(5)} ${digits(5)}.${digits(6)} ${digits(5)}.${digits(6)} ${digits(1)} ${digits(4)}${cents}` : undefined,
      link: `https://pagar.exemplo/simulado/${ref}`,
    };
  }
  async cancel(ref: string) {
    this.charges.set(ref, "cancelada");
  }
  async status(ref: string) {
    return this.charges.get(ref) ?? "pendente";
  }
}

let provider: ChargeProvider = new MockChargeProvider();
export const getChargeProvider = () => provider;
export const setChargeProvider = (p: ChargeProvider) => {
  provider = p;
};
