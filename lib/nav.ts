import {
  Boxes,
  FileBarChart,
  FileSpreadsheet,
  KanbanSquare,
  LayoutDashboard,
  Package,
  Receipt,
  ShoppingBag,
  Truck,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ModuleId } from "./types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  module: ModuleId;
  tour?: string;
}

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, module: "dashboard" },
  { href: "/funil", label: "Funil de clientes", icon: KanbanSquare, module: "funil", tour: "nav-funil" },
  { href: "/vendas", label: "Vendas", icon: ShoppingBag, module: "vendas", tour: "nav-vendas" },
  { href: "/caixa", label: "Caixa", icon: Wallet, module: "caixa", tour: "nav-caixa" },
  { href: "/relatorio-vendas", label: "Relatório de Vendas", icon: FileBarChart, module: "relatorio-vendas" },
  { href: "/clientes", label: "Clientes", icon: Users, module: "clientes", tour: "nav-clientes" },
  { href: "/produtos", label: "Produtos", icon: Package, module: "produtos", tour: "nav-produtos" },
  { href: "/estoque", label: "Estoque", icon: Boxes, module: "estoque", tour: "nav-estoque" },
  { href: "/fornecedores", label: "Fornecedores", icon: Truck, module: "fornecedores" },
  { href: "/compras", label: "Compras", icon: Receipt, module: "compras" },
  { href: "/relatorio-compras", label: "Relatório de Compras", icon: FileSpreadsheet, module: "relatorio-compras" },
  { href: "/equipe", label: "Equipe", icon: UsersRound, module: "equipe", tour: "nav-equipe" },
];

export const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/funil": "Funil de clientes",
  "/vendas": "Vendas",
  "/caixa": "Caixa",
  "/relatorio-vendas": "Relatório de Vendas",
  "/clientes": "Clientes",
  "/produtos": "Produtos",
  "/estoque": "Estoque",
  "/fornecedores": "Fornecedores",
  "/compras": "Compras",
  "/relatorio-compras": "Relatório de Compras",
  "/equipe": "Equipe",
  "/planos": "Planos",
  "/configuracoes": "Configurações",
};

export const moduleForPath = (path: string) => NAV.find((n) => path === n.href || path.startsWith(n.href + "/"))?.module;

/**
 * Ordena o menu: Dashboard sempre primeiro, depois os módulos da lista de
 * prioridade (vinda do perfil do negócio), depois o resto na ordem padrão.
 */
export function orderNav(items: NavItem[], priority: ModuleId[]): NavItem[] {
  const rank = (m: ModuleId) => (m === "dashboard" ? -1 : priority.includes(m) ? priority.indexOf(m) : 100 + NAV.findIndex((n) => n.module === m));
  return [...items].sort((a, b) => rank(a.module) - rank(b.module));
}
