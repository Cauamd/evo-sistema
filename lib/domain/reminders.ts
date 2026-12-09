/** Lembretes de cobrança: regras, modelos com variáveis e a fila de envios. */

export type ReminderKind = "antes" | "no-dia" | "depois";

export interface ReminderRules {
  enabled: boolean;
  /** Avisar X dias antes do vencimento (0 = não avisa antes) */
  daysBefore: number;
  onDueDate: boolean;
  /** Avisar Y dias depois do vencimento (0 = não avisa) */
  daysAfter: number;
  /** "09:00" */
  sendAt: string;
}

export type ReminderTemplates = Record<ReminderKind, string>;

export const DEFAULT_RULES: ReminderRules = { enabled: true, daysBefore: 2, onDueDate: true, daysAfter: 3, sendAt: "09:00" };

export const DEFAULT_TEMPLATES: ReminderTemplates = {
  antes: "Oi, {cliente}! Passando para lembrar que sua conta de {valor} vence em {vencimento}. Se quiser adiantar, é só pagar por aqui: {link}",
  "no-dia": "Oi, {cliente}! Hoje vence sua conta de {valor}. Dá para pagar rapidinho pelo link: {link}",
  depois: "Oi, {cliente}, tudo bem? A conta de {valor} venceu em {vencimento} e ainda não apareceu aqui. Se já pagou, desconsidere. Link: {link}",
};

export const TEMPLATE_VARS = ["{cliente}", "{valor}", "{vencimento}", "{link}"] as const;

export function fillTemplate(t: string, v: { cliente: string; valor: string; vencimento: string; link: string }) {
  return t.replace(/\{cliente\}/g, v.cliente).replace(/\{valor\}/g, v.valor).replace(/\{vencimento\}/g, v.vencimento).replace(/\{link\}/g, v.link);
}

/** Quando cada lembrete sai, para uma data de vencimento */
export function reminderSchedule(dueDate: string, rules: ReminderRules): { kind: ReminderKind; at: Date }[] {
  if (!rules.enabled) return [];
  const [h, m] = rules.sendAt.split(":").map(Number);
  const at = (offset: number) => {
    const d = new Date(dueDate);
    d.setDate(d.getDate() + offset);
    d.setHours(h || 0, m || 0, 0, 0);
    return d;
  };
  const out: { kind: ReminderKind; at: Date }[] = [];
  if (rules.daysBefore > 0) out.push({ kind: "antes", at: at(-rules.daysBefore) });
  if (rules.onDueDate) out.push({ kind: "no-dia", at: at(0) });
  if (rules.daysAfter > 0) out.push({ kind: "depois", at: at(rules.daysAfter) });
  return out;
}
