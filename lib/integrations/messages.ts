/**
 * Envio de mensagens (lembretes de cobrança no WhatsApp). Deluxe.
 *
 * PONTO DE TROCA: implemente MessageProvider no back-end com a API oficial do WhatsApp
 * (Cloud API / BSP) e registre com setMessageProvider(). O mock não envia nada.
 */
export type MessageStatus = "agendado" | "enviado" | "falhou" | "cancelado";

export interface OutgoingMessage {
  to: string;
  text: string;
  sendAt: string;
}

export interface MessageProvider {
  readonly name: string;
  schedule(msg: OutgoingMessage): Promise<{ ref: string; status: MessageStatus }>;
  cancel(ref: string): Promise<void>;
  status(ref: string): Promise<MessageStatus>;
}

/** MOCK: "envia" quando chega a hora; telefone sem DDD válido falha. Nenhuma mensagem sai. */
export class MockMessageProvider implements MessageProvider {
  readonly name = "WhatsApp simulado";
  private msgs = new Map<string, { msg: OutgoingMessage; status: MessageStatus }>();
  async schedule(msg: OutgoingMessage) {
    const ref = `msg_${Math.random().toString(36).slice(2, 10)}`;
    this.msgs.set(ref, { msg, status: "agendado" });
    return { ref, status: "agendado" as const };
  }
  async cancel(ref: string) {
    const m = this.msgs.get(ref);
    if (m) m.status = "cancelado";
  }
  async status(ref: string): Promise<MessageStatus> {
    const m = this.msgs.get(ref);
    if (!m) return "enviado";
    if (m.status !== "agendado") return m.status;
    if (new Date(m.msg.sendAt).getTime() > Date.now()) return "agendado";
    m.status = m.msg.to.replace(/\D/g, "").length >= 10 ? "enviado" : "falhou";
    return m.status;
  }
}

let provider: MessageProvider = new MockMessageProvider();
export const getMessageProvider = () => provider;
export const setMessageProvider = (p: MessageProvider) => {
  provider = p;
};
