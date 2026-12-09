"use client";

import { useAuth } from "./store/auth";
import { teamApi, useTeam } from "./store/team";
import { can, canSpecial, type Actor, type PermAction, type PermModule, type SpecialPerm } from "./permissions";

/** Permissões de quem está usando agora. `null` = dono (vê tudo). */
export function useActor(): Actor {
  const session = useAuth((s) => s.session);
  const cred = useTeam((s) => (session?.kind === "employee" && session.employeeId ? s.credentials[session.employeeId] : undefined));
  if (session?.kind !== "employee") return null;
  // funcionário sem acesso cadastrado não vê nada
  return cred?.perms ?? { modules: {}, special: { verLucro: false, darDesconto: false, fecharCaixa: false, verRelatorios: false } };
}

export const useIsEmployee = () => useAuth((s) => s.session?.kind === "employee");
export const useCan = (m: PermModule, a: PermAction = "ver") => can(useActor(), m, a);
export const useCanSpecial = (p: SpecialPerm) => canSpecial(useActor(), p);
/** Esconde custo e lucro (valores, colunas, gráficos e exportações) */
export const useCanSeeCost = () => canSpecial(useActor(), "verLucro");

/** Quem fez a ação (para o histórico e a auditoria) */
export function currentActor() {
  const s = useAuth.getState().session;
  if (s?.kind === "employee" && s.employeeId) return { id: s.employeeId, name: s.name };
  return { id: "owner", name: s?.name ?? "Dono" };
}

/** Registra na auditoria só o que funcionário fez (o dono não precisa se auditar) */
export function auditAction(action: string, detail?: string) {
  const s = useAuth.getState().session;
  if (s?.kind === "employee" && s.employeeId) teamApi.log(s.employeeId, s.name, action, detail);
}

/** Rotas que funcionário nunca abre (dono, plano e marca) */
export const OWNER_ONLY_ROUTES = ["/planos", "/perfil", "/configuracoes", "/implantacao"];
