"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { delay } from "./db";
import { hashPassword, verifyPassword as checkHash, type PasswordHash } from "../auth/password";

export interface Session {
  name: string;
  business: string;
  email: string;
  phone: string;
  ephemeral: boolean; // "Lembrar de mim" desmarcado: some ao fechar o navegador
  createdAt: string;
  /** Quem entrou: o dono (padrão) ou um funcionário (aba "Sou funcionário") */
  kind?: "owner" | "employee";
  employeeId?: string;
  /** Sessão no teamStore: se o dono derrubar, o funcionário volta para o login */
  staffSessionId?: string;
  /** Senha definida pelo dono: o funcionário precisa trocar antes de usar */
  mustChangePassword?: boolean;
}

interface Account {
  name: string;
  business: string;
  email: string;
  phone: string;
  /** Só o hash (PBKDF2). Em produção a senha nem passa pelo navegador: fica no Supabase Auth. */
  passwordHash?: PasswordHash;
  /** @deprecated contas antigas, convertidas para hash no próximo login */
  password?: string;
}

export const DEMO = { email: "demo@evo.com.br", password: "evo12345", name: "Cauã Delarco", business: "Delarco Embalagens", phone: "(14) 99112-1573" };

interface AuthState {
  session: Session | null;
  accounts: Account[];
  login: (email: string, password: string, remember: boolean) => Promise<Session>;
  signup: (a: Omit<Account, "passwordHash"> & { password: string }) => Promise<Session>;
  updateProfile: (patch: Partial<Pick<Session, "name" | "business" | "phone" | "email">>) => void;
  /** Usado pelo AuthProvider para abrir a sessão de um funcionário */
  setSession: (s: Session | null) => void;
  logout: () => void;
  /** Confirma a senha do dono logado (aprovação de pagamentos, backup) */
  verifyPassword: (password: string) => Promise<boolean>;
}

export class AuthError extends Error {}

export const TAB_KEY = "evo-tab";

async function accountMatches(a: Account, password: string) {
  if (a.passwordHash) return checkHash(password, a.passwordHash);
  return a.password === password;
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      accounts: [],
      async login(email, password, remember) {
        await delay(900);
        const e = email.trim().toLowerCase();
        let acc: Omit<Account, "password" | "passwordHash"> | undefined;
        if (e === DEMO.email && password === DEMO.password) acc = DEMO;
        else {
          const found = get().accounts.find((a) => a.email === e);
          if (found && (await accountMatches(found, password))) {
            acc = found;
            // conta antiga com senha em texto: converte para hash agora
            if (!found.passwordHash) {
              const passwordHash = await hashPassword(password);
              set({ accounts: get().accounts.map((a) => (a.email === e ? { name: a.name, business: a.business, email: a.email, phone: a.phone, passwordHash } : a)) });
            }
          }
        }
        if (!acc) {
          const exists = e === DEMO.email || get().accounts.some((a) => a.email === e);
          throw new AuthError(
            exists ? "Senha incorreta. Confira e tente de novo, ou use “Esqueci a senha”." : "Não achamos uma conta com esse e-mail. Confira ou crie sua conta.",
          );
        }
        const session: Session = {
          name: acc.name,
          business: acc.business,
          email: acc.email,
          phone: acc.phone,
          ephemeral: !remember,
          createdAt: new Date().toISOString(),
          kind: "owner",
        };
        sessionStorage.setItem(TAB_KEY, "1");
        set({ session });
        return session;
      },
      async signup(a) {
        await delay(900);
        const email = a.email.trim().toLowerCase();
        if (email === DEMO.email || get().accounts.some((x) => x.email === email)) {
          throw new AuthError("Esse e-mail já tem conta. Entre com ele ou use outro.");
        }
        const passwordHash = await hashPassword(a.password);
        const account: Account = { name: a.name, business: a.business, email, phone: a.phone, passwordHash };
        const session: Session = {
          name: a.name,
          business: a.business,
          email,
          phone: a.phone,
          ephemeral: false,
          createdAt: new Date().toISOString(),
          kind: "owner",
        };
        sessionStorage.setItem(TAB_KEY, "1");
        set((s) => ({ accounts: [...s.accounts, account], session }));
        return session;
      },
      updateProfile(patch) {
        const s = get().session;
        if (!s || s.kind === "employee") return;
        set({
          session: { ...s, ...patch },
          accounts: get().accounts.map((a) => (a.email === s.email ? { ...a, ...patch } : a)),
        });
      },
      setSession(session) {
        if (session) sessionStorage.setItem(TAB_KEY, "1");
        set({ session });
      },
      logout() {
        sessionStorage.removeItem(TAB_KEY);
        set({ session: null });
      },
      async verifyPassword(password) {
        await delay(500);
        const s = get().session;
        if (!s || s.kind === "employee") return false;
        if (s.email === DEMO.email) return password === DEMO.password;
        const acc = get().accounts.find((a) => a.email === s.email);
        return !!acc && accountMatches(acc, password);
      },
    }),
    { name: "evo-auth", storage: createJSONStorage(() => localStorage) },
  ),
);

/** Sessão sem "lembrar de mim" só vale enquanto o navegador estiver aberto */
export function sessionIsValid(s: Session | null) {
  if (!s) return false;
  if (s.ephemeral && typeof window !== "undefined" && !sessionStorage.getItem(TAB_KEY)) return false;
  return true;
}

export const isEmployeeSession = (s: Session | null) => s?.kind === "employee";
