"use client";

/**
 * Ponto de troca da autenticação dos FUNCIONÁRIOS.
 *
 * Hoje: LocalAuthProvider confere usuário e hash PBKDF2 guardados no navegador (teamStore).
 * Produção: troque por um provider que chame o Supabase Auth (signInWithPassword,
 * updateUser, signOut). A senha nunca deve ser conferida no navegador em produção.
 */

import { useAuth, type Session } from "../store/auth";
import { teamApi, AccessError } from "../store/team";
import { delay } from "../store/db";

export interface AuthProvider {
  readonly name: string;
  login(username: string, password: string): Promise<Session>;
  logout(): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
}

export class LocalAuthProvider implements AuthProvider {
  readonly name = "Local (navegador) · produção usa Supabase Auth";

  async login(username: string, password: string) {
    await delay(500);
    const { employee, credential } = await teamApi.checkLogin(username, password);
    const ses = teamApi.startSession(employee.id);
    const session: Session = {
      name: employee.name,
      business: useAuth.getState().session?.business ?? "",
      email: credential.username,
      phone: employee.phone,
      ephemeral: true,
      createdAt: new Date().toISOString(),
      kind: "employee",
      employeeId: employee.id,
      staffSessionId: ses.id,
      mustChangePassword: credential.mustChange,
    };
    useAuth.getState().setSession(session);
    teamApi.log(employee.id, employee.name, "Entrou no sistema");
    return session;
  }

  async logout() {
    const s = useAuth.getState().session;
    if (s?.kind === "employee") {
      if (s.staffSessionId) teamApi.endSession(s.staffSessionId);
      teamApi.log(s.employeeId!, s.name, "Saiu do sistema");
    }
    useAuth.getState().logout();
  }

  async changePassword(current: string, next: string) {
    const s = useAuth.getState().session;
    if (s?.kind !== "employee" || !s.employeeId) throw new AccessError("Só funcionários trocam a senha por aqui.");
    await teamApi.changeOwnPassword(s.employeeId, current, next);
    useAuth.getState().setSession({ ...s, mustChangePassword: false });
    teamApi.log(s.employeeId, s.name, "Trocou a própria senha");
  }
}

let provider: AuthProvider = new LocalAuthProvider();
export const getAuthProvider = () => provider;
export const setAuthProvider = (p: AuthProvider) => {
  provider = p;
};
