import {
  BadgeDollarSign,
  Boxes,
  Building2,
  FileBarChart,
  FileSpreadsheet,
  Globe,
  KanbanSquare,
  LayoutDashboard,
  LifeBuoy,
  LineChart,
  Package,
  Palette,
  Receipt,
  Rocket,
  ScanLine,
  ShoppingBag,
  Smile,
  Truck,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ModuleId } from "./types";
import type { FeatureId } from "./plans";
import type { PermModule } from "./permissions";

export type NavSection = "operacao" | "financeiro" | "equipe" | "empresa";

export const NAV_SECTIONS: { id: NavSection; label: string }[] = [
  { id: "operacao", label: "Operação" },
  { id: "financeiro", label: "Financeiro" },
  { id: "equipe", label: "Equipe" },
  { id: "empresa", label: "Minha empresa" },
];

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  section: NavSection;
  /** Módulo do plano (trava pelo nível do módulo) */
  module?: ModuleId;
  /** Recurso com `minPlan` (trava pelo plano: mostra cadeado e prévia bloqueada) */
  feature?: FeatureId;
  /** Permissão que o funcionário precisa para ver o item */
  perm?: PermModule;
  /** Só o dono vê (perfil, plano, implantação) */
  ownerOnly?: boolean;
  /** Só funcionário vê (o painel dele) */
  staffOnly?: boolean;
  tour?: string;
}

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, section: "operacao", module: "dashboard", perm: "dashboard" },
  { href: "/funil", label: "Funil de clientes", icon: KanbanSquare, section: "operacao", module: "funil", perm: "funil", tour: "nav-funil" },
  { href: "/vendas", label: "Vendas", icon: ShoppingBag, section: "operacao", module: "vendas", perm: "vendas", tour: "nav-vendas" },
  { href: "/caixa", label: "Caixa", icon: Wallet, section: "operacao", module: "caixa", perm: "caixa", tour: "nav-caixa" },
  { href: "/clientes", label: "Clientes", icon: Users, section: "operacao", module: "clientes", perm: "clientes", tour: "nav-clientes" },
  { href: "/produtos", label: "Produtos", icon: Package, section: "operacao", module: "produtos", perm: "produtos", tour: "nav-produtos" },
  { href: "/estoque", label: "Estoque", icon: Boxes, section: "operacao", module: "estoque", perm: "estoque", tour: "nav-estoque" },
  { href: "/fornecedores", label: "Fornecedores", icon: Truck, section: "operacao", module: "fornecedores", perm: "fornecedores" },
  { href: "/compras", label: "Compras", icon: Receipt, section: "operacao", module: "compras", perm: "compras" },

  { href: "/cobrancas", label: "Cobranças", icon: BadgeDollarSign, section: "financeiro", feature: "cobranca", perm: "cobrancas", tour: "nav-cobrancas" },
  { href: "/conciliacao", label: "Conciliação", icon: ScanLine, section: "financeiro", feature: "conciliacao", perm: "conciliacao" },
  { href: "/financeiro", label: "DRE e fluxo de caixa", icon: LineChart, section: "financeiro", feature: "dre-fluxo", perm: "financeiro", tour: "nav-financeiro" },
  { href: "/relatorio-vendas", label: "Relatório de Vendas", icon: FileBarChart, section: "financeiro", module: "relatorio-vendas", perm: "relatorios" },
  { href: "/relatorio-compras", label: "Relatório de Compras", icon: FileSpreadsheet, section: "financeiro", module: "relatorio-compras", perm: "relatorios" },

  { href: "/meu-painel", label: "Meu painel", icon: Smile, section: "equipe", staffOnly: true },
  { href: "/equipe", label: "Equipe", icon: UsersRound, section: "equipe", module: "equipe", perm: "equipe", tour: "nav-equipe" },

  { href: "/unidades", label: "Unidades", icon: Building2, section: "empresa", feature: "filiais", perm: "unidades", tour: "nav-unidades" },
  { href: "/site", label: "Meu site", icon: Globe, section: "empresa", feature: "landing-basica", perm: "site", tour: "nav-site" },
  { href: "/perfil", label: "Perfil e marca", icon: Palette, section: "empresa", ownerOnly: true, tour: "nav-perfil" },
  { href: "/implantacao", label: "Implantação", icon: Rocket, section: "empresa", feature: "implantacao", ownerOnly: true },
  { href: "/suporte", label: "Suporte", icon: LifeBuoy, section: "empresa" },
];

export const PAGE_TITLES: Record<string, string> = {
  ...Object.fromEntries(NAV.map((n) => [n.href, n.label])),
  "/planos": "Planos",
  "/configuracoes": "Configurações",
};

export const navForPath = (path: string) => NAV.find((n) => path === n.href || path.startsWith(n.href + "/"));
export const moduleForPath = (path: string) => navForPath(path)?.module;

/**
 * Ordena o menu: Dashboard sempre primeiro, depois os módulos da lista de
 * prioridade (vinda do perfil do negócio), depois o resto na ordem padrão.
 */
export function orderNav(items: NavItem[], priority: ModuleId[]): NavItem[] {
  const rank = (n: NavItem) => {
    const m = n.module;
    if (!m) return 200 + NAV.indexOf(n);
    return m === "dashboard" ? -1 : priority.includes(m) ? priority.indexOf(m) : 100 + NAV.findIndex((x) => x.module === m);
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}
