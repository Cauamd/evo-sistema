"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID } from "../types";
import type { TeamSize } from "../business";
import { uid } from "../format";
import { completeCPF } from "../validators";
import { computePayment, dueDateFor, periodOf, type Adjustment, type AdjustmentType, type Employee, type Period } from "../domain/payroll";
import { getPaymentProvider, type ProviderStatus } from "../payments/provider";
import { db } from "./db";
import { useUI } from "./ui";
import { hashPassword, isLocked, minutesLeft, registerFailure, registerSuccess, verifyPassword, type LockState } from "../auth/password";
import { presetFor, type AccessProfile, type Permissions } from "../permissions";

export type PaymentStatus = ProviderStatus;
export type PaymentMethod = "manual" | "conta";

export interface TeamPayment {
  id: ID;
  code: number;
  employeeId: ID;
  /** Nome na hora do pagamento (o recibo não muda se o cadastro mudar) */
  employeeName: string;
  period: Period;
  dueDate: string;
  base: number;
  days?: number;
  salesTotal: number;
  commission: number;
  advances: number;
  discounts: number;
  total: number;
  status: PaymentStatus;
  method: PaymentMethod;
  adjustmentIds: ID[];
  providerRef?: string;
  receiptId?: string;
  failReason?: string;
  paidAt?: string;
  createdAt: string;
}

export interface TeamSettings {
  /** Limite diário para pagamentos pela conta (R$) */
  dailyLimit: number;
}

/** Acesso do funcionário ao sistema. Só o hash da senha fica salvo. */
export interface Credential extends LockState {
  username: string;
  hash: string;
  salt: string;
  iterations: number;
  /** Pede uma senha nova no primeiro acesso (depois que o dono definiu ou redefiniu) */
  mustChange: boolean;
  profile: AccessProfile;
  perms: Permissions;
  lastLoginAt?: string;
  /** O dono bloqueou o acesso (o login fica guardado, só não entra) */
  blocked?: boolean;
  /** Criado pelos dados de exemplo (senha de demonstração conhecida) */
  demo?: boolean;
}

/** Sessão aberta de um funcionário (o dono vê quem está online e pode derrubar) */
export interface StaffSession {
  id: ID;
  employeeId: ID;
  startedAt: string;
  lastSeenAt: string;
}

export interface AuditEntry {
  id: ID;
  at: string;
  /** "owner" ou id do funcionário */
  actorId: string;
  actorName: string;
  action: string;
  detail?: string;
}

export interface StaffTask {
  id: ID;
  employeeId: ID;
  title: string;
  done: boolean;
  createdAt: string;
}

interface TeamState {
  employees: Employee[];
  adjustments: Adjustment[];
  payments: TeamPayment[];
  settings: TeamSettings;
  counter: number;
  credentials: Record<ID, Credential>;
  sessions: StaffSession[];
  audit: AuditEntry[];
  tasks: StaffTask[];
}

const EXTRA = { credentials: {}, sessions: [], audit: [], tasks: [] };

export const useTeam = create<TeamState>()(
  persist(() => ({ employees: [], adjustments: [], payments: [], settings: { dailyLimit: 5000 }, counter: 1, ...EXTRA }) as TeamState, {
    name: "evo-team",
    storage: createJSONStorage(() => localStorage),
    version: 2,
    // v1 → v2: entram acessos, sessões, auditoria e tarefas (vazios, sem perder nada)
    migrate: (persisted) => ({ ...EXTRA, ...(persisted as object) }) as unknown as TeamState,
  }),
);

/** Sessão parada há mais de 5 min não conta como online */
export const ONLINE_WINDOW_MS = 5 * 60000;
export const isOnline = (s: StaffSession, now = Date.now()) => now - new Date(s.lastSeenAt).getTime() < ONLINE_WINDOW_MS;

export type LoginErrorCode = "sem-funcionarios" | "usuario" | "senha" | "bloqueado" | "desativado";

export class AccessError extends Error {
  constructor(
    message: string,
    readonly code?: LoginErrorCode,
  ) {
    super(message);
  }
}

/** Usuário: sem espaços nas pontas, minúsculas e sem acentos ("Joana Sá" vira "joana sa") */
export const normUser = (u: string) => u.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Em produção o login não diz qual campo errou; em desenvolvimento mostra o detalhe */
const DETAILED_ERRORS = process.env.NODE_ENV !== "production";
const GENERIC_LOGIN_ERROR = "Usuário ou senha inválidos.";

function loginError(code: LoginErrorCode, detail: string): AccessError {
  if (DETAILED_ERRORS) console.debug(`[login funcionário] ${code}: ${detail}`);
  const hide = !DETAILED_ERRORS && (code === "usuario" || code === "senha");
  return new AccessError(hide ? GENERIC_LOGIN_ERROR : detail, code);
}

/** Espera o persist do Zustand ler o localStorage antes de conferir o login */
async function teamHydrated() {
  // sem storage (testes/SSR) o persist não existe: não há o que esperar
  if (!useTeam.persist || useTeam.persist.hasHydrated()) return;
  await new Promise<void>((resolve) => {
    const off = useTeam.persist.onFinishHydration(() => {
      off();
      resolve();
    });
    void useTeam.persist.rehydrate();
  });
}

const get = () => useTeam.getState();
const set = (fn: (s: TeamState) => Partial<TeamState>) => useTeam.setState((s) => fn(s));

export type EmployeeInput = Omit<Employee, "id" | "createdAt">;

export class PaymentError extends Error {}

const sameDay = (a: string, b: Date) => new Date(a).toDateString() === b.toDateString();

export const teamApi = {
  /* ---------- funcionários ---------- */
  createEmployee(input: EmployeeInput) {
    const e: Employee = { ...input, id: uid("e"), createdAt: new Date().toISOString() };
    set((s) => ({ employees: [...s.employees, e] }));
    useUI.getState().markStep("funcionario");
    return e;
  },
  updateEmployee(id: ID, patch: Partial<EmployeeInput>) {
    set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  },
  removeEmployee(id: ID) {
    const e = get().employees.find((x) => x.id === id);
    set((s) => {
      const credentials = { ...s.credentials };
      delete credentials[id];
      return { employees: s.employees.filter((x) => x.id !== id), credentials, sessions: s.sessions.filter((x) => x.employeeId !== id) };
    });
    return e;
  },

  /* ---------- acesso ao sistema ---------- */
  usernameTaken(username: string, exceptId?: ID) {
    const u = normUser(username);
    return Object.entries(get().credentials).some(([id, c]) => id !== exceptId && c.username === u);
  },
  /** Cria ou atualiza o acesso. Sem `password`, mantém a senha atual. */
  async setAccess(employeeId: ID, input: { username: string; password?: string; profile: AccessProfile; perms?: Permissions; mustChange?: boolean }) {
    const username = normUser(input.username);
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new AccessError("Use de 3 a 30 letras, números, ponto, hífen ou _.");
    if (teamApi.usernameTaken(username, employeeId)) throw new AccessError("Esse nome de usuário já é de outra pessoa.");
    const prev = get().credentials[employeeId];
    if (!prev && !input.password) throw new AccessError("Defina uma senha para o primeiro acesso.");
    const h = input.password ? await hashPassword(input.password) : prev!;
    const c: Credential = {
      username,
      hash: h.hash,
      salt: h.salt,
      iterations: h.iterations,
      mustChange: input.password ? (input.mustChange ?? true) : prev!.mustChange,
      profile: input.profile,
      perms: input.perms ?? presetFor(input.profile),
      failed: 0,
      lastLoginAt: prev?.lastLoginAt,
      blocked: prev?.blocked,
    };
    set((s) => ({ credentials: { ...s.credentials, [employeeId]: c } }));
    return c;
  },
  /** Dono define uma senha nova (o funcionário troca no próximo acesso) */
  async resetPassword(employeeId: ID, password: string) {
    const prev = get().credentials[employeeId];
    if (!prev) throw new AccessError("Esse funcionário ainda não tem acesso.");
    const h = await hashPassword(password);
    set((s) => ({ credentials: { ...s.credentials, [employeeId]: { ...prev, ...h, mustChange: true, failed: 0, lockedUntil: undefined } } }));
    teamApi.revokeEmployee(employeeId);
  },
  /** Bloqueia (true) ou libera (false) o login sem apagar usuário e senha. Bloquear derruba a sessão. */
  setBlocked(employeeId: ID, blocked: boolean) {
    const prev = get().credentials[employeeId];
    if (!prev) return;
    set((s) => ({ credentials: { ...s.credentials, [employeeId]: { ...prev, blocked, failed: 0, lockedUntil: undefined } } }));
    if (blocked) teamApi.revokeEmployee(employeeId);
  },
  /** Sugere um usuário livre a partir do nome: "Ana Souza" vira "ana.souza" (ou "ana.souza2") */
  suggestUsername(name: string, exceptId?: ID) {
    const parts = normUser(name).replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean);
    const base = (parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : (parts[0] ?? "")).slice(0, 26);
    if (base.length < 3) return "";
    let u = base;
    for (let i = 2; teamApi.usernameTaken(u, exceptId); i++) u = `${base}${i}`;
    return u;
  },
  removeAccess(employeeId: ID) {
    set((s) => {
      const credentials = { ...s.credentials };
      delete credentials[employeeId];
      return { credentials, sessions: s.sessions.filter((x) => x.employeeId !== employeeId) };
    });
  },
  /** Confere usuário e senha. Erra 5 vezes seguidas: bloqueia por 5 minutos. */
  async checkLogin(username: string, password: string, now = new Date()) {
    await teamHydrated();
    const all = Object.entries(get().credentials);
    if (all.length === 0) throw loginError("sem-funcionarios", "Nenhum funcionário cadastrado ainda. Peça para o dono criar o seu acesso em Equipe.");
    const u = normUser(username);
    const entry = all.find(([, c]) => c.username === u);
    if (!entry) throw loginError("usuario", "Usuário não encontrado. Confira como o dono cadastrou.");
    const [employeeId, c] = entry;
    const employee = get().employees.find((e) => e.id === employeeId);
    if (!employee?.active || c.blocked) throw loginError("desativado", "Conta desativada. Fale com o dono do negócio.");
    if (isLocked(c, now)) throw loginError("bloqueado", `Conta bloqueada por 5 min depois de muitas tentativas. Tente de novo em ${minutesLeft(c, now)} min.`);
    const ok = await verifyPassword(password, c);
    const lock = ok ? registerSuccess() : registerFailure(c, now);
    set((s) => ({
      credentials: { ...s.credentials, [employeeId]: { ...s.credentials[employeeId], failed: lock.failed, lockedUntil: lock.lockedUntil, ...(ok ? { lastLoginAt: now.toISOString() } : {}) } },
    }));
    if (!ok) {
      if (lock.lockedUntil) throw loginError("bloqueado", "Senha errada 5 vezes. Conta bloqueada por 5 min.");
      const left = 5 - lock.failed;
      throw loginError("senha", `Senha incorreta (${left === 1 ? "resta 1 tentativa" : `restam ${left} tentativas`}).`);
    }
    return { employee, credential: get().credentials[employeeId] };
  },
  async changeOwnPassword(employeeId: ID, current: string, next: string) {
    const c = get().credentials[employeeId];
    if (!c || !(await verifyPassword(current, c))) throw new AccessError("A senha atual não confere.");
    const h = await hashPassword(next);
    set((s) => ({ credentials: { ...s.credentials, [employeeId]: { ...c, ...h, mustChange: false } } }));
  },
  setPerms(employeeId: ID, profile: AccessProfile, perms: Permissions) {
    const c = get().credentials[employeeId];
    if (c) set((s) => ({ credentials: { ...s.credentials, [employeeId]: { ...c, profile, perms } } }));
  },

  /* ---------- sessões ---------- */
  startSession(employeeId: ID) {
    const now = new Date().toISOString();
    const ses: StaffSession = { id: uid("ss"), employeeId, startedAt: now, lastSeenAt: now };
    set((s) => ({ sessions: [...s.sessions.filter((x) => isOnline(x)), ses] }));
    return ses;
  },
  touchSession(id: ID) {
    set((s) => ({ sessions: s.sessions.map((x) => (x.id === id ? { ...x, lastSeenAt: new Date().toISOString() } : x)) }));
  },
  endSession(id: ID) {
    set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) }));
  },
  /** Derruba todas as sessões do funcionário (ele volta para o login) */
  revokeEmployee(employeeId: ID) {
    set((s) => ({ sessions: s.sessions.filter((x) => x.employeeId !== employeeId) }));
  },
  sessionAlive: (id: ID) => get().sessions.some((x) => x.id === id),

  /* ---------- auditoria e tarefas ---------- */
  log(actorId: string, actorName: string, action: string, detail?: string) {
    const e: AuditEntry = { id: uid("au"), at: new Date().toISOString(), actorId, actorName, action, detail };
    set((s) => ({ audit: [e, ...s.audit].slice(0, 500) }));
  },
  addTask(employeeId: ID, title: string) {
    const t: StaffTask = { id: uid("tk"), employeeId, title: title.trim(), done: false, createdAt: new Date().toISOString() };
    set((s) => ({ tasks: [...s.tasks, t] }));
  },
  toggleTask(id: ID) {
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }));
  },
  restoreEmployee(e?: Employee) {
    if (e) set((s) => ({ employees: [...s.employees, e] }));
  },

  /* ---------- vales e descontos ---------- */
  addAdjustment(employeeId: ID, type: AdjustmentType, amount: number, note: string, date = new Date().toISOString()) {
    const a: Adjustment = { id: uid("aj"), employeeId, type, amount: Math.round(amount * 100) / 100, note: note.trim(), date };
    set((s) => ({ adjustments: [...s.adjustments, a] }));
    return a;
  },
  removeAdjustment(id: ID) {
    set((s) => ({ adjustments: s.adjustments.filter((a) => a.id !== id || !!a.paymentId) }));
  },

  /* ---------- pagamentos ---------- */
  /** Calcula salário/diárias + comissão − vales/descontos do período (sem salvar) */
  preview(employeeId: ID, period: Period, days?: number) {
    const employee = get().employees.find((e) => e.id === employeeId);
    if (!employee) throw new PaymentError("Funcionário não encontrado.");
    return computePayment({ employee, sales: db.get().sales, adjustments: get().adjustments, period, days });
  },
  /** Prepara (agenda) o pagamento do período. Os vales e descontos em aberto ficam presos a ele. */
  prepare(employeeId: ID, period: Period, days?: number): TeamPayment {
    const employee = get().employees.find((e) => e.id === employeeId);
    if (!employee) throw new PaymentError("Funcionário não encontrado.");
    const dup = get().payments.find((p) => p.employeeId === employeeId && p.period === period && p.status !== "cancelado" && p.status !== "falhou");
    if (dup) throw new PaymentError(`O pagamento de ${employee.name} deste mês já está na agenda.`);
    const b = teamApi.preview(employeeId, period, days);
    const code = get().counter;
    const p: TeamPayment = {
      id: uid("pg"),
      code,
      employeeId,
      employeeName: employee.name,
      period,
      dueDate: dueDateFor(period, employee.payDay).toISOString(),
      ...b,
      status: "agendado",
      method: "manual",
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      payments: [...s.payments, p],
      counter: code + 1,
      adjustments: s.adjustments.map((a) => (b.adjustmentIds.includes(a.id) ? { ...a, paymentId: p.id } : a)),
    }));
    return p;
  },
  /** Nível Básico: o dono pagou por fora e marca como pago */
  markPaid(id: ID) {
    set((s) => ({ payments: s.payments.map((p) => (p.id === id ? { ...p, status: "pago", method: "manual", paidAt: new Date().toISOString() } : p)) }));
  },
  /** Cancela e devolve os vales/descontos para "em aberto" */
  async cancel(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    if (!p || p.status === "pago") return;
    if (p.providerRef) await getPaymentProvider().cancel(p.providerRef);
    set((s) => ({
      payments: s.payments.map((x) => (x.id === id ? { ...x, status: "cancelado" } : x)),
      adjustments: s.adjustments.map((a) => (a.paymentId === id ? { ...a, paymentId: undefined } : a)),
    }));
  },
  /** Já pago pela conta hoje (para o limite diário) */
  paidToday(today = new Date()) {
    return get()
      .payments.filter((p) => p.method === "conta" && p.status === "pago" && p.paidAt && sameDay(p.paidAt, today))
      .reduce((s, p) => s + p.total, 0);
  },
  /**
   * Nível Avançado: envia ao provedor (fica aguardando aprovação).
   * Só chame `approve` depois de o dono confirmar com biometria ou senha.
   */
  async requestApproval(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    const e = p && get().employees.find((x) => x.id === p.employeeId);
    if (!p || !e) throw new PaymentError("Pagamento não encontrado.");
    if (p.providerRef && p.status === "aguardando-aprovacao") return p;
    if (!e.pixKey.trim()) throw new PaymentError(`${e.name} não tem chave Pix. Cadastre a chave antes de pagar pela conta.`);
    const r = await getPaymentProvider().schedule({
      id: p.id,
      amount: p.total,
      dueDate: p.dueDate,
      payee: { name: e.name, pixKey: e.pixKey },
      description: `Pagamento ${p.period} · ${e.name}`,
    });
    teamApi.applyProviderStatus(r.ref, r.status, { method: "conta", paymentId: id });
    return get().payments.find((x) => x.id === id)!;
  },
  async approve(id: ID) {
    const p = get().payments.find((x) => x.id === id);
    if (!p?.providerRef) throw new PaymentError("Envie para aprovação antes.");
    const { dailyLimit } = get().settings;
    if (teamApi.paidToday() + p.total > dailyLimit) {
      throw new PaymentError(`Passa do limite diário de ${dailyLimit.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}. Pague amanhã ou aumente o limite.`);
    }
    const r = await getPaymentProvider().approve(p.providerRef);
    teamApi.applyProviderStatus(r.ref, r.status, { receiptId: r.receiptId, failReason: r.failReason });
    return get().payments.find((x) => x.id === id)!;
  },
  /** Ponto de entrada dos webhooks do provedor real (e do simulador) */
  applyProviderStatus(ref: string, status: ProviderStatus, extra: { method?: PaymentMethod; paymentId?: ID; receiptId?: string; failReason?: string } = {}) {
    set((s) => ({
      payments: s.payments.map((p) =>
        p.providerRef === ref || p.id === extra.paymentId
          ? {
              ...p,
              providerRef: ref,
              status,
              method: extra.method ?? p.method,
              receiptId: extra.receiptId ?? p.receiptId,
              failReason: status === "falhou" ? extra.failReason : undefined,
              paidAt: status === "pago" ? new Date().toISOString() : p.paidAt,
            }
          : p,
      ),
    }));
  },
  /** Depois de uma falha: volta para a agenda para tentar de novo */
  retry(id: ID) {
    set((s) => ({ payments: s.payments.map((p) => (p.id === id && p.status === "falhou" ? { ...p, status: "agendado", providerRef: undefined, failReason: undefined } : p)) }));
  },
  setDailyLimit(v: number) {
    set((s) => ({ settings: { ...s.settings, dailyLimit: Math.max(0, Math.round(v * 100) / 100) } }));
  },

  /* ---------- dados de exemplo ---------- */
  resetToSample(teamSize: TeamSize | null) {
    const n = teamSize === "so-eu" ? 0 : teamSize === "4-mais" ? 4 : 3;
    const now = new Date();
    const people: Omit<Employee, "createdAt">[] = [
      { id: "e1", name: "Ana Souza", role: "Atendente", cpf: fmtCPF(completeCPF("529982247")), phone: "(14) 99701-2231", pixKey: "ana.souza@gmail.com", payType: "mensal", amount: 1850, commissionPct: 2, payDay: 5, active: true, unitId: "u1", goal: 6000 },
      { id: "e2", name: "Bruno Lima", role: "Vendedor", cpf: fmtCPF(completeCPF("111444777")), phone: "(14) 99655-8120", pixKey: "(14) 99655-8120", payType: "comissao", amount: 0, commissionPct: 8, payDay: 10, active: true, unitId: "u2", goal: 9000 },
      { id: "e3", name: "Carla Mendes", role: "Estoquista", cpf: fmtCPF(completeCPF("390533447")), phone: "(14) 99812-4410", pixKey: "", payType: "diaria", amount: 120, commissionPct: 0, payDay: 15, active: true, unitId: "u1" },
      { id: "e4", name: "Diego Rocha", role: "Entregador", cpf: fmtCPF(completeCPF("853513468")), phone: "(14) 99133-0098", pixKey: "8f1c2a7e-4b6d-4c0a-9e3f-2d5b7a1c9e40", payType: "diaria", amount: 90, commissionPct: 0, payDay: 20, active: true, unitId: "u2" },
    ];
    const employees: Employee[] = people.slice(0, n).map((p) => ({ ...p, createdAt: new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString() }));
    useTeam.setState({ employees, adjustments: [], payments: [], counter: 1, settings: { dailyLimit: 5000 }, ...EXTRA });
    if (!employees.length) return;
    void teamApi.seedAccess(employees);
    // vendas dos últimos 90 dias ganham um vendedor (para a comissão ter o que calcular)
    const sellers = employees.filter((e) => e.commissionPct > 0).map((e) => e.id);
    if (!sellers.length) return;
    const limit = Date.now() - 90 * 86400000;
    db.set((s) => ({ sales: s.sales.map((x, i) => (new Date(x.date).getTime() > limit && i % 3 !== 2 ? { ...x, sellerId: sellers[i % sellers.length] } : x)) }));
    // mês passado pago, um vale em aberto neste mês
    const last = periodOf(new Date(now.getFullYear(), now.getMonth() - 1, 15));
    for (const e of employees) {
      const p = teamApi.prepare(e.id, last, e.payType === "diaria" ? 18 : undefined);
      teamApi.markPaid(p.id);
    }
    teamApi.addAdjustment("e1", "vale", 200, "Adiantamento", new Date(now.getFullYear(), now.getMonth(), 1, 10).toISOString());
  },
  /** Acessos de demonstração: usuário = primeiro nome, senha DEMO_STAFF_PASSWORD (só hash é salvo) */
  async seedAccess(employees: Employee[]) {
    const profiles: AccessProfile[] = ["caixa", "vendedor", "estoquista", "personalizado"];
    for (const [i, e] of employees.slice(0, 3).entries()) {
      await teamApi.setAccess(e.id, { username: firstNameOf(e.name), password: DEMO_STAFF_PASSWORD, profile: profiles[i], mustChange: false });
      useTeam.setState((s) => ({ credentials: { ...s.credentials, [e.id]: { ...s.credentials[e.id], demo: true } } }));
    }
    const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
    const first = employees[0];
    useTeam.setState((s) => ({
      sessions: first ? [{ id: "ss-demo", employeeId: first.id, startedAt: ago(40), lastSeenAt: ago(1) }] : [],
      tasks: employees.slice(0, 2).flatMap((e, i) => [
        { id: `tk${i}a`, employeeId: e.id, title: i ? "Ligar para os clientes do funil" : "Conferir o troco do caixa", done: false, createdAt: ago(600) },
        { id: `tk${i}b`, employeeId: e.id, title: "Repor a vitrine", done: true, createdAt: ago(1200) },
      ]),
      audit: [
        { id: "au1", at: ago(35), actorId: first?.id ?? "owner", actorName: first?.name ?? "Dono", action: "Registrou uma venda", detail: "Venda de balcão" },
        { id: "au2", at: ago(40), actorId: first?.id ?? "owner", actorName: first?.name ?? "Dono", action: "Entrou no sistema" },
        ...s.audit,
      ],
    }));
  },
  resetToEmpty() {
    useTeam.setState({ employees: [], adjustments: [], payments: [], counter: 1, ...EXTRA });
  },
};

/** Senha dos acessos de demonstração (aparece na tela de login, aba "Sou funcionário") */
export const DEMO_STAFF_PASSWORD = "Equipe@2026";

const firstNameOf = (name: string) =>
  name
    .split(" ")[0]
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function fmtCPF(d: string) {
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export const useEmployees = () => useTeam((s) => s.employees);
export const useTeamPayments = () => useTeam((s) => s.payments);
export const useAdjustments = () => useTeam((s) => s.adjustments);
