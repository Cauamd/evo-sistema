/** Regras puras do perfil do negócio (sem React, sem store: dá para testar e usar no seed) */
import { z } from "zod";
import type { ModuleId, PlanId } from "./types";

/* ------------------------------------------------------------------ */
/* Opções do onboarding                                                */
/* ------------------------------------------------------------------ */

export const BUSINESS_TYPES = [
  { id: "comercio", label: "Comércio / loja", icon: "Store" },
  { id: "servicos", label: "Serviços", icon: "Briefcase" },
  { id: "alimentacao", label: "Alimentação", icon: "UtensilsCrossed" },
  { id: "beleza-saude", label: "Beleza e saúde", icon: "Scissors" },
  { id: "oficina", label: "Oficina / técnico", icon: "Wrench" },
  { id: "producao", label: "Produção / artesanato", icon: "Hammer" },
  { id: "autonomo", label: "Autônomo / freelancer", icon: "Laptop" },
  { id: "outro", label: "Outro", icon: "Sparkle" },
] as const;

export const SALES_CHANNELS = [
  { id: "balcao", label: "No balcão", hint: "O cliente vem até mim" },
  { id: "whatsapp-instagram", label: "WhatsApp / Instagram", hint: "Converso e fecho pelo celular" },
  { id: "online", label: "Online", hint: "Loja virtual, site ou marketplace" },
  { id: "encomenda", label: "Por encomenda", hint: "Faço sob pedido, com prazo" },
] as const;

export const TEAM_SIZES = [
  { id: "so-eu", label: "Só eu", hint: "Eu cuido de tudo" },
  { id: "1-3", label: "1 a 3 pessoas", hint: "Tenho ajuda" },
  { id: "4-mais", label: "4 ou mais", hint: "Já é uma equipe" },
] as const;

export const PAINS = [
  { id: "estoque", label: "Controlar estoque" },
  { id: "lucro", label: "Saber o lucro" },
  { id: "cobrar", label: "Cobrar clientes" },
  { id: "contatos", label: "Organizar contatos" },
  { id: "equipe", label: "Pagar a equipe" },
] as const;

type Ids<T extends readonly { id: string }[]> = T[number]["id"];
export type BusinessType = Ids<typeof BUSINESS_TYPES>;
export type SalesChannel = Ids<typeof SALES_CHANNELS>;
export type TeamSize = Ids<typeof TEAM_SIZES>;
export type Pain = Ids<typeof PAINS>;
export type CustomerTerm = "auto" | "cliente" | "paciente" | "aluno";

const ids = <T extends readonly { id: string }[]>(a: T) => a.map((x) => x.id) as unknown as [Ids<T>, ...Ids<T>[]];

/** Validação do wizard (Zod + react-hook-form). Nada de dado sensível. */
export const onboardingSchema = z
  .object({
    businessType: z.enum(ids(BUSINESS_TYPES), { error: "Escolha o tipo de trabalho." }),
    businessOther: z.string().trim().max(60, "Use até 60 letras."),
    salesChannels: z.array(z.enum(ids(SALES_CHANNELS))).min(1, "Marque pelo menos um jeito de vender."),
    teamSize: z.enum(ids(TEAM_SIZES), { error: "Escolha o tamanho do time." }),
    pains: z.array(z.enum(ids(PAINS))).min(1, "Marque pelo menos uma."),
  })
  .refine((v) => v.businessType !== "outro" || v.businessOther.length >= 2, {
    path: ["businessOther"],
    message: "Conte em poucas palavras o que você faz.",
  });

export type OnboardingValues = z.infer<typeof onboardingSchema>;

export interface BusinessProfile {
  businessType: BusinessType | null;
  businessOther: string;
  salesChannels: SalesChannel[];
  teamSize: TeamSize | null;
  pains: Pain[];
  customerTerm: CustomerTerm;
}

/* ------------------------------------------------------------------ */
/* Vocabulário                                                         */
/* ------------------------------------------------------------------ */

const SERVICE_TYPES: BusinessType[] = ["servicos", "beleza-saude", "autonomo"];
// começo de palavra com acento (\b do JS não entende "á", "ú"): evita "Paula" virar "aula"
const HEALTH = /(?<!\p{L})(cl[ií]nica|consult[oó]rio|odonto|dentista|fisio|psic[oó]|nutri|terap|sa[uú]de|m[eé]dic|pilates)/iu;
const SCHOOL = /(?<!\p{L})(aulas?|curso|escola|professora?|personal|ensino|idiomas?|refor[cç]o|m[uú]sica)(?!\p{L})/iu;

export function resolveCustomerTerm(p: Pick<BusinessProfile, "customerTerm" | "businessType" | "businessOther">, businessName = ""): Exclude<CustomerTerm, "auto"> {
  if (p.customerTerm !== "auto") return p.customerTerm;
  const text = `${p.businessOther} ${businessName}`;
  if (SCHOOL.test(text)) return "aluno";
  if (HEALTH.test(text)) return "paciente";
  return "cliente";
}

export function productTermFor(type: BusinessType | null): "produto" | "serviço" {
  return type && SERVICE_TYPES.includes(type) ? "serviço" : "produto";
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (s: string) => (s === "serviço" ? "serviços" : `${s}s`);

export interface Vocab {
  customer: string;
  customers: string;
  product: string;
  products: string;
  Customer: string;
  Customers: string;
  Product: string;
  Products: string;
  /** Troca "Clientes"/"Produtos" nos rótulos do menu e títulos */
  navLabel: (label: string) => string;
}

export function buildVocab(customer: string, product: string): Vocab {
  const customers = plural(customer);
  const products = plural(product);
  return {
    customer,
    customers,
    product,
    products,
    Customer: cap(customer),
    Customers: cap(customers),
    Product: cap(product),
    Products: cap(products),
    navLabel: (label) =>
      label
        .replace(/^Clientes$/, cap(customers))
        .replace("Funil de clientes", `Funil de ${customers}`)
        .replace(/^Produtos$/, cap(products)),
  };
}


/* ------------------------------------------------------------------ */
/* Categorias iniciais                                                 */
/* ------------------------------------------------------------------ */

export const CATEGORIES_BY_TYPE: Record<BusinessType, string[]> = {
  comercio: ["Mercadorias", "Embalagens", "Roupas e acessórios", "Casa e decoração", "Eletrônicos"],
  servicos: ["Serviços", "Manutenção", "Instalação", "Consultoria", "Materiais"],
  alimentacao: ["Doces", "Salgados", "Bolos e tortas", "Bebidas", "Marmitas", "Embalagens"],
  "beleza-saude": ["Cabelo", "Unhas", "Estética", "Atendimentos", "Produtos de revenda"],
  oficina: ["Mão de obra", "Peças", "Revisão", "Diagnóstico", "Acessórios"],
  producao: ["Peças prontas", "Sob encomenda", "Matéria-prima", "Kits", "Embalagens"],
  autonomo: ["Projetos", "Horas", "Pacotes", "Consultoria"],
  outro: ["Produtos", "Serviços", "Materiais"],
};

/* ------------------------------------------------------------------ */
/* Módulos recomendados, ordem do menu e plano sugerido                */
/* ------------------------------------------------------------------ */

const PAIN_MODULES: Record<Pain, ModuleId[]> = {
  estoque: ["estoque", "produtos", "compras"],
  lucro: ["caixa", "relatorio-vendas", "vendas"],
  cobrar: ["vendas", "clientes"],
  contatos: ["clientes", "funil"],
  equipe: ["equipe"],
};

const CHANNEL_MODULES: Record<SalesChannel, ModuleId[]> = {
  balcao: ["vendas", "caixa"],
  "whatsapp-instagram": ["funil", "clientes"],
  online: ["vendas", "produtos"],
  encomenda: ["funil", "vendas"],
};

/** Módulos em ordem de importância para este negócio (usado no menu e no resumo) */
export function modulePriority(p: Pick<BusinessProfile, "pains" | "salesChannels" | "teamSize">): ModuleId[] {
  const out: ModuleId[] = [];
  for (const pain of p.pains) out.push(...PAIN_MODULES[pain]);
  for (const ch of p.salesChannels) out.push(...CHANNEL_MODULES[ch]);
  if (p.teamSize && p.teamSize !== "so-eu") out.push("equipe");
  out.push("vendas", "clientes", "produtos");
  return [...new Set(out)];
}

export function recommendedModules(p: Pick<BusinessProfile, "pains" | "salesChannels" | "teamSize">, max = 6): ModuleId[] {
  return ["dashboard" as ModuleId, ...modulePriority(p)].slice(0, max);
}

export interface PlanSuggestion {
  plan: Exclude<PlanId, "teste">;
  reason: string;
}

export function recommendPlan(p: Pick<BusinessProfile, "pains" | "salesChannels" | "teamSize">): PlanSuggestion {
  if (p.teamSize === "4-mais" && p.pains.includes("equipe")) {
    return { plan: "deluxe", reason: "Com 4 pessoas ou mais, pagar a equipe por Pix com aprovação e ter usuários ilimitados evita erro e economiza tempo." };
  }
  if (p.pains.includes("equipe") || p.teamSize === "4-mais" || p.salesChannels.includes("online") || p.pains.length >= 3) {
    return { plan: "completo", reason: "Você tem gente ajudando ou vende em vários lugares: o Completo traz Equipe, 3 usuários e desconto na landing page." };
  }
  if (p.pains.some((x) => x === "estoque" || x === "lucro" || x === "cobrar") || (p.teamSize && p.teamSize !== "so-eu")) {
    return { plan: "pro", reason: "Sem limites, com Estoque e Caixa e todos os módulos no Básico." };
  }
  return { plan: "essencial", reason: "Para começar a organizar clientes e vendas, o Essencial é grátis e dá conta." };
}

/* ------------------------------------------------------------------ */
/* Widgets do dashboard                                                */
/* ------------------------------------------------------------------ */

export type WidgetId = "estoque" | "lucro" | "a-receber" | "funil" | "equipe" | "caixa";

export function dashboardWidgets(p: Pick<BusinessProfile, "pains" | "salesChannels" | "teamSize">): WidgetId[] {
  const out: WidgetId[] = [];
  const map: Record<Pain, WidgetId> = { estoque: "estoque", lucro: "lucro", cobrar: "a-receber", contatos: "funil", equipe: "equipe" };
  for (const pain of p.pains) out.push(map[pain]);
  if (p.salesChannels.includes("balcao")) out.push("caixa");
  if (p.teamSize && p.teamSize !== "so-eu") out.push("equipe");
  if (!out.length) out.push("lucro", "a-receber", "estoque");
  return [...new Set(out)].slice(0, 4);
}
