"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { addBusinessHours } from "../domain/support";

export type TicketStatus = "aberto" | "respondido" | "resolvido";

export interface Ticket {
  id: string;
  code: number;
  subject: string;
  description: string;
  /** Só o nome do arquivo (o envio do anexo é mock) */
  attachment?: string;
  status: TicketStatus;
  priority: boolean;
  createdAt: string;
  dueAt: string;
  replies: { from: "evo" | "voce"; text: string; at: string }[];
}

export type DeployStep = "dados" | "planilha" | "equipe" | "marca" | "cobranca" | "site" | "treinamento";

interface SupportState {
  tickets: Ticket[];
  counter: number;
  training?: { date: string; time: string; requestedAt: string };
  /** Passos marcados à mão (os outros marcam sozinhos pelo que já existe no sistema) */
  manualDone: DeployStep[];
}

export const useSupport = create<SupportState>()(
  persist(() => ({ tickets: [], counter: 1, manualDone: [] }) as SupportState, {
    name: "evo-support",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

/** Prazo de resposta por plano (horas úteis). Sem valor = sem prazo garantido. */
export const RESPONSE_HOURS = { prioritario: 2, whatsapp: 8, email: 24 };

export const supportApi = {
  /** hours: prazo do canal do plano (2h prioritário, 8h WhatsApp, 24h e-mail) */
  open(input: { subject: string; description: string; attachment?: string; priority: boolean }, now = new Date(), hours = input.priority ? RESPONSE_HOURS.prioritario : RESPONSE_HOURS.email) {
    const s = useSupport.getState();
    const t: Ticket = {
      ...input,
      id: `tk${Date.now().toString(36)}`,
      code: s.counter,
      status: "aberto",
      createdAt: now.toISOString(),
      dueAt: addBusinessHours(now, hours).toISOString(),
      replies: [],
    };
    useSupport.setState({ tickets: [t, ...s.tickets], counter: s.counter + 1 });
    return t;
  },
  resolve(id: string) {
    useSupport.setState((s) => ({ tickets: s.tickets.map((t) => (t.id === id ? { ...t, status: "resolvido" } : t)) }));
  },
  scheduleTraining(date: string, time: string) {
    useSupport.setState({ training: { date, time, requestedAt: new Date().toISOString() } });
  },
  toggleStep(step: DeployStep) {
    useSupport.setState((s) => ({ manualDone: s.manualDone.includes(step) ? s.manualDone.filter((x) => x !== step) : [...s.manualDone, step] }));
  },
  seed(now = new Date()) {
    const ago = (h: number) => new Date(now.getTime() - h * 3600000);
    const t1 = ago(1);
    const t2 = ago(50);
    useSupport.setState({
      counter: 3,
      tickets: [
        { id: "tk1", code: 2, subject: "Como importar meus produtos da planilha?", description: "Tenho 300 produtos no Excel e queria subir de uma vez.", status: "aberto", priority: true, createdAt: t1.toISOString(), dueAt: addBusinessHours(t1, 2).toISOString(), replies: [] },
        {
          id: "tk2",
          code: 1,
          subject: "Recibo saindo sem o logo",
          description: "Coloquei o logo na personalização mas o recibo antigo não mudou.",
          status: "resolvido",
          priority: true,
          createdAt: t2.toISOString(),
          dueAt: addBusinessHours(t2, 2).toISOString(),
          replies: [{ from: "evo", text: "Oi! Os recibos novos já saem com o logo. Os antigos podem ser reimpressos pela venda. Qualquer coisa, chama aqui.", at: ago(49).toISOString() }],
        },
      ],
    });
  },
};
