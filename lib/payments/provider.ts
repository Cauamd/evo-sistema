/**
 * Ponto de troca do provedor de pagamentos.
 *
 * A Evo NUNCA guarda nem repassa dinheiro: o pagamento sai da conta do próprio
 * cliente, por um gateway que ele contratou (banco ou PSP com API de Pix).
 *
 * Para ligar um provedor real:
 *  1. Crie uma classe que implemente PaymentProvider chamando o back-end
 *     (que fala com o gateway usando as credenciais do cliente, nunca no navegador).
 *  2. Troque `getPaymentProvider()` abaixo para devolver essa classe.
 *  3. Receba os webhooks do gateway no back-end e repasse o novo status com
 *     `teamApi.applyProviderStatus(ref, status)` (lib/store/team.ts).
 */

import { MockPaymentProvider } from "./mock";

export type ProviderStatus = "agendado" | "aguardando-aprovacao" | "pago" | "falhou" | "cancelado";

export interface ProviderPayment {
  /** id do pagamento na Evo (vai como referência externa no gateway) */
  id: string;
  amount: number;
  dueDate: string;
  payee: { name: string; pixKey: string };
  description: string;
}

export interface ProviderResult {
  ref: string;
  status: ProviderStatus;
  /** id do comprovante no gateway */
  receiptId?: string;
  failReason?: string;
  at: string;
}

export interface PaymentProvider {
  readonly name: string;
  /** Agenda o pagamento. Ele fica aguardando a aprovação do dono. */
  schedule(payment: ProviderPayment): Promise<ProviderResult>;
  /** Executa depois que o dono confirmou (biometria ou senha) */
  approve(ref: string): Promise<ProviderResult>;
  cancel(ref: string): Promise<ProviderResult>;
  status(ref: string): Promise<ProviderStatus>;
  /** Saldo disponível na conta do cliente */
  balance(): Promise<number>;
}

let current: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (!current) current = new MockPaymentProvider();
  return current;
}

/** Para testes ou para trocar em tempo de execução */
export function setPaymentProvider(p: PaymentProvider) {
  current = p;
}
