"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Customer, ID } from "../types";
import { DEFAULT_RULES, DEFAULT_TEMPLATES, fillTemplate, reminderSchedule, type ReminderKind, type ReminderRules, type ReminderTemplates } from "../domain/reminders";
import { getMessageProvider, type MessageStatus } from "../integrations/messages";
import { chargeStatus, type Charge } from "./charges";
import { dateBR, money } from "../format";

export interface QueuedReminder {
  id: ID;
  chargeId: ID;
  customerId: ID;
  kind: ReminderKind;
  scheduledFor: string;
  status: MessageStatus;
  text: string;
  to: string;
  providerRef?: string;
  sentAt?: string;
}

interface ReminderState {
  rules: ReminderRules;
  templates: ReminderTemplates;
  queue: QueuedReminder[];
  /** Clientes com lembretes pausados */
  paused: ID[];
}

export const KIND_LABEL: Record<ReminderKind, string> = { antes: "Antes do vencimento", "no-dia": "No dia", depois: "Depois do vencimento" };

export const useReminders = create<ReminderState>()(
  persist(() => ({ rules: DEFAULT_RULES, templates: DEFAULT_TEMPLATES, queue: [], paused: [] }) as ReminderState, {
    name: "evo-reminders",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const get = () => useReminders.getState();
const set = (fn: (s: ReminderState) => Partial<ReminderState>) => useReminders.setState((s) => fn(s));

export const remindersApi = {
  setRules(patch: Partial<ReminderRules>) {
    set((s) => ({ rules: { ...s.rules, ...patch } }));
  },
  setTemplate(kind: ReminderKind, text: string) {
    set((s) => ({ templates: { ...s.templates, [kind]: text } }));
  },
  togglePause(customerId: ID) {
    set((s) => ({ paused: s.paused.includes(customerId) ? s.paused.filter((x) => x !== customerId) : [...s.paused, customerId] }));
  },
  /**
   * Refaz a fila a partir das cobranças: agenda o que falta, cancela o que não faz mais sentido
   * (cobrança paga/cancelada ou cliente pausado). O que já foi enviado fica no histórico.
   */
  sync(charges: Charge[], customers: Customer[], now = new Date()) {
    const { rules, templates, paused, queue } = get();
    const keep = queue.filter((q) => q.status !== "agendado");
    const next: QueuedReminder[] = [];
    for (const c of charges) {
      const st = chargeStatus(c, now);
      if (st === "paga" || st === "cancelada" || paused.includes(c.customerId)) continue;
      const customer = customers.find((x) => x.id === c.customerId);
      if (!customer) continue;
      for (const s of reminderSchedule(c.dueDate, rules)) {
        const id = `rm_${c.id}_${s.kind}`;
        if (keep.some((q) => q.id === id)) continue;
        // não agenda no passado: o que passou vira "envio agora" só se for o lembrete de hoje
        if (s.at.getTime() < now.getTime() - 86400000) continue;
        next.push({
          id,
          chargeId: c.id,
          customerId: c.customerId,
          kind: s.kind,
          scheduledFor: s.at.toISOString(),
          status: "agendado",
          to: customer.phone,
          text: fillTemplate(templates[s.kind], { cliente: customer.name.split(" ")[0], valor: money(c.amount), vencimento: dateBR(c.dueDate), link: c.link }),
        });
      }
    }
    set(() => ({ queue: [...keep, ...next].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor)) }));
  },
  /** Processa a fila: entrega ao provedor o que já chegou a hora (mock: não envia nada de verdade) */
  async process(now = new Date()) {
    const due = get().queue.filter((q) => q.status === "agendado" && new Date(q.scheduledFor).getTime() <= now.getTime());
    const p = getMessageProvider();
    for (const q of due) {
      const r = await p.schedule({ to: q.to, text: q.text, sendAt: q.scheduledFor });
      const status = await p.status(r.ref);
      set((s) => ({ queue: s.queue.map((x) => (x.id === q.id ? { ...x, providerRef: r.ref, status, sentAt: status === "enviado" ? now.toISOString() : undefined } : x)) }));
    }
    return due.length;
  },
  retry(id: ID) {
    set((s) => ({ queue: s.queue.map((q) => (q.id === id && q.status === "falhou" ? { ...q, status: "agendado", scheduledFor: new Date().toISOString() } : q)) }));
  },
  /** Exemplo: alguns já enviados e um que falhou (cliente sem telefone) */
  seedHistory(charges: Charge[], customers: Customer[], now = new Date()) {
    const sample = charges.slice(0, 2);
    const hist: QueuedReminder[] = sample.map((c, i) => {
      const customer = customers.find((x) => x.id === c.customerId);
      return {
        id: `rm_hist_${i}`,
        chargeId: c.id,
        customerId: c.customerId,
        kind: i ? "depois" : "antes",
        scheduledFor: new Date(now.getTime() - (i + 1) * 86400000).toISOString(),
        status: i ? "falhou" : "enviado",
        to: i ? "" : (customer?.phone ?? ""),
        sentAt: i ? undefined : new Date(now.getTime() - 86400000).toISOString(),
        text: fillTemplate(DEFAULT_TEMPLATES[i ? "depois" : "antes"], { cliente: customer?.name.split(" ")[0] ?? "cliente", valor: money(c.amount), vencimento: dateBR(c.dueDate), link: c.link }),
      };
    });
    useReminders.setState({ queue: hist, paused: [] });
  },
};
