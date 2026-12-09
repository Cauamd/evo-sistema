/**
 * Perfis de acesso dos funcionários (dono vê tudo, sempre).
 * Módulo = uma área do menu. Ação = ver, criar, editar, excluir.
 * Especiais: ver lucro e custo, dar desconto, fechar caixa, ver relatórios.
 */

export type PermModule =
  | "dashboard"
  | "funil"
  | "vendas"
  | "caixa"
  | "clientes"
  | "produtos"
  | "estoque"
  | "fornecedores"
  | "compras"
  | "relatorios"
  | "cobrancas"
  | "conciliacao"
  | "financeiro"
  | "equipe"
  | "unidades"
  | "site";

export type PermAction = "ver" | "criar" | "editar" | "excluir";
export type SpecialPerm = "verLucro" | "darDesconto" | "fecharCaixa" | "verRelatorios";

export const PERM_MODULES: { id: PermModule; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "funil", label: "Funil" },
  { id: "vendas", label: "Vendas" },
  { id: "caixa", label: "Caixa" },
  { id: "clientes", label: "Clientes" },
  { id: "produtos", label: "Produtos" },
  { id: "estoque", label: "Estoque" },
  { id: "fornecedores", label: "Fornecedores" },
  { id: "compras", label: "Compras" },
  { id: "relatorios", label: "Relatórios" },
  { id: "cobrancas", label: "Cobranças" },
  { id: "conciliacao", label: "Conciliação" },
  { id: "financeiro", label: "DRE e fluxo" },
  { id: "equipe", label: "Equipe" },
  { id: "unidades", label: "Unidades" },
  { id: "site", label: "Site" },
];

export const PERM_ACTIONS: { id: PermAction; label: string }[] = [
  { id: "ver", label: "Ver" },
  { id: "criar", label: "Criar" },
  { id: "editar", label: "Editar" },
  { id: "excluir", label: "Excluir" },
];

export const SPECIAL_PERMS: { id: SpecialPerm; label: string; hint: string }[] = [
  { id: "verLucro", label: "Ver lucro e custo", hint: "Sem isso, custo e lucro somem de telas, gráficos e exportações." },
  { id: "darDesconto", label: "Dar desconto", hint: "Pode vender abaixo do preço cadastrado." },
  { id: "fecharCaixa", label: "Fechar caixa", hint: "Pode conferir e fechar o caixa do dia." },
  { id: "verRelatorios", label: "Ver relatórios", hint: "Acesso aos relatórios de vendas e compras." },
];

export type AccessProfile = "gerente" | "vendedor" | "caixa" | "estoquista" | "personalizado";

export const PROFILE_LABEL: Record<AccessProfile, string> = {
  gerente: "Gerente",
  vendedor: "Vendedor",
  caixa: "Caixa",
  estoquista: "Estoquista",
  personalizado: "Personalizado",
};

export interface Permissions {
  modules: Partial<Record<PermModule, PermAction[]>>;
  special: Record<SpecialPerm, boolean>;
}

const ALL: PermAction[] = ["ver", "criar", "editar", "excluir"];
const RW: PermAction[] = ["ver", "criar", "editar"];
const R: PermAction[] = ["ver"];

export const PROFILE_PRESETS: Record<Exclude<AccessProfile, "personalizado">, Permissions> = {
  gerente: {
    modules: Object.fromEntries(PERM_MODULES.filter((m) => m.id !== "equipe").map((m) => [m.id, ALL])) as Permissions["modules"],
    special: { verLucro: true, darDesconto: true, fecharCaixa: true, verRelatorios: true },
  },
  vendedor: {
    modules: { dashboard: R, funil: RW, vendas: RW, clientes: RW, produtos: R },
    special: { verLucro: false, darDesconto: true, fecharCaixa: false, verRelatorios: false },
  },
  caixa: {
    modules: { dashboard: R, vendas: RW, caixa: RW, clientes: RW, produtos: R, cobrancas: R },
    special: { verLucro: false, darDesconto: false, fecharCaixa: true, verRelatorios: false },
  },
  estoquista: {
    modules: { produtos: RW, estoque: RW, fornecedores: RW, compras: RW },
    special: { verLucro: true, darDesconto: false, fecharCaixa: false, verRelatorios: false },
  },
};

export function presetFor(profile: AccessProfile): Permissions {
  const base = profile === "personalizado" ? PROFILE_PRESETS.vendedor : PROFILE_PRESETS[profile];
  return structuredClone(base);
}

/** `null` = dono (pode tudo) */
export type Actor = Permissions | null;

export function can(actor: Actor, module: PermModule, action: PermAction = "ver") {
  if (!actor) return true;
  if (module === "relatorios" && !actor.special.verRelatorios) return false;
  return actor.modules[module]?.includes(action) ?? false;
}

export function canSpecial(actor: Actor, p: SpecialPerm) {
  return !actor || actor.special[p];
}

/** Remove campos de custo e lucro de uma linha (exportações e gráficos) */
export function stripCost<T extends object>(actor: Actor, row: T, keys: (keyof T)[]): T {
  if (canSpecial(actor, "verLucro")) return row;
  const copy = { ...row };
  for (const k of keys) delete copy[k];
  return copy;
}

/** Filtra colunas de exportação: tira as marcadas como custo/lucro quando não há permissão */
export function exportColumns<C extends { cost?: boolean }>(actor: Actor, cols: C[]): C[] {
  return canSpecial(actor, "verLucro") ? cols : cols.filter((c) => !c.cost);
}
