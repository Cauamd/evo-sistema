"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PlanId } from "../types";
import { hasFeature, type LandingLevel } from "../plans";

/**
 * Landing page como módulo. Publicação e domínio são MOCK.
 * PONTO DE TROCA: implemente SitePublisher (deploy da página + verificação de DNS no servidor)
 * e registre com setSitePublisher().
 */
export interface SitePublisher {
  readonly name: string;
  publish(slug: string, html: string): Promise<{ url: string }>;
  verifyDomain(domain: string): Promise<"pendente" | "ativo">;
}

class MockSitePublisher implements SitePublisher {
  readonly name = "Publicação simulada";
  private checks = new Map<string, number>();
  async publish(slug: string) {
    await new Promise((r) => setTimeout(r, 700));
    return { url: `https://evo.app/${slug}` };
  }
  /** 1ª verificação: pendente (DNS propagando). Da 2ª em diante: ativo. */
  async verifyDomain(domain: string) {
    await new Promise((r) => setTimeout(r, 900));
    const n = (this.checks.get(domain) ?? 0) + 1;
    this.checks.set(domain, n);
    return n >= 2 ? "ativo" : "pendente";
  }
}

let publisher: SitePublisher = new MockSitePublisher();
export const getSitePublisher = () => publisher;
export const setSitePublisher = (p: SitePublisher) => {
  publisher = p;
};

export interface SiteContent {
  name: string;
  slogan: string;
  about: string;
  featured: string[];
  gallery: string[];
  hours: string;
  address: string;
  whatsapp: string;
  contactForm: boolean;
  showMap: boolean;
  /** Completa: vitrine, pedido pelo WhatsApp e link de pagamento */
  storefront: boolean;
  seo: { title: string; description: string; image: string };
}

export interface SiteLead {
  id: string;
  name: string;
  phone: string;
  message: string;
  at: string;
}

interface SiteState {
  model: string;
  content: SiteContent;
  slug: string;
  publishedAt?: string;
  /** Datas de cada publicação (para o limite de alterações por mês) */
  publishes: string[];
  domain: { name: string; status: "nenhum" | "pendente" | "ativo"; checkedAt?: string };
  leads: SiteLead[];
}

export const SITE_CHANGES_PER_MONTH: Record<LandingLevel, number> = { basica: 1, intermediaria: 2, completa: 4 };
export const MAX_GALLERY = 12;

/** Nível do site pelo plano. "Completa" é contratada à parte (não vem em nenhum plano). */
export function siteLevel(plan: PlanId): LandingLevel | null {
  if (hasFeature(plan, "landing-dominio")) return "intermediaria";
  if (hasFeature(plan, "landing-basica")) return "basica";
  return null;
}
const RANK: Record<LandingLevel, number> = { basica: 1, intermediaria: 2, completa: 3 };
export const siteAllows = (have: LandingLevel | null, need: LandingLevel) => !!have && RANK[have] >= RANK[need];

export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "meu-negocio";

export const useSite = create<SiteState>()(
  persist(
    () =>
      ({
        model: "aurora",
        content: {
          name: "",
          slogan: "Embalagens bonitas para quem vende com carinho",
          about: "Somos uma loja de embalagens em Bauru. Atendemos quem vende pela internet, confeitarias e lojas do bairro, com entrega rápida e preço justo.",
          featured: [],
          gallery: [],
          hours: "Seg a sex, 8h às 18h · Sáb, 8h às 12h",
          address: "Rua Batista de Carvalho, 400 · Centro · Bauru/SP",
          whatsapp: "",
          contactForm: true,
          showMap: true,
          storefront: false,
          seo: { title: "", description: "", image: "" },
        },
        slug: "",
        publishes: [],
        domain: { name: "", status: "nenhum" },
        leads: [
          { id: "ld1", name: "Marina", phone: "(14) 99777-1200", message: "Vocês fazem caixa personalizada com logo?", at: new Date(Date.now() - 86400000).toISOString() },
        ],
      }) as SiteState,
    { name: "evo-site", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);

export const publishesThisMonth = (publishes: string[], now = new Date()) => publishes.filter((p) => new Date(p).getMonth() === now.getMonth() && new Date(p).getFullYear() === now.getFullYear()).length;

export class SiteError extends Error {}

export const siteApi = {
  setContent(p: Partial<SiteContent>) {
    useSite.setState((s) => ({ content: { ...s.content, ...p } }));
  },
  setModel(model: string) {
    useSite.setState({ model });
  },
  async publish(level: LandingLevel, now = new Date()) {
    const s = useSite.getState();
    const used = publishesThisMonth(s.publishes, now);
    const limit = SITE_CHANGES_PER_MONTH[level];
    // a primeira publicação não conta como alteração
    if (s.publishedAt && used >= limit) throw new SiteError(`Você já usou as ${limit} alterações deste mês. Renova no dia 1º.`);
    const slug = s.slug || slugify(s.content.name);
    const { url } = await getSitePublisher().publish(slug, "");
    useSite.setState({ slug, publishedAt: now.toISOString(), publishes: s.publishedAt ? [...s.publishes, now.toISOString()] : s.publishes });
    return url;
  },
  setDomain(name: string) {
    useSite.setState({ domain: { name: name.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""), status: "pendente" } });
  },
  async verifyDomain() {
    const d = useSite.getState().domain;
    if (!d.name) return "nenhum" as const;
    const status = await getSitePublisher().verifyDomain(d.name);
    useSite.setState({ domain: { ...d, status, checkedAt: new Date().toISOString() } });
    return status;
  },
  removeDomain() {
    useSite.setState({ domain: { name: "", status: "nenhum" } });
  },
  addLead(l: Omit<SiteLead, "id" | "at">) {
    useSite.setState((s) => ({ leads: [{ ...l, id: `ld${Date.now().toString(36)}`, at: new Date().toISOString() }, ...s.leads] }));
  },
};
