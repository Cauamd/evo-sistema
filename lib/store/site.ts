"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LandingLevel } from "../plans";

/**
 * Pedido de landing page. A Evo monta a página junto com o cliente pelo WhatsApp:
 * aqui ficam só o modelo escolhido e as informações básicas do negócio.
 */
export interface SiteContent {
  name: string;
  /** O que o negócio faz ou vende */
  segment: string;
  slogan: string;
  about: string;
  featured: string[];
  hours: string;
  address: string;
  whatsapp: string;
  instagram: string;
  /** Observações livres para a Evo */
  notes: string;
}

interface SiteState {
  level: LandingLevel;
  model: string;
  content: SiteContent;
  /** Quando o cliente chamou a Evo no WhatsApp pela última vez */
  requestedAt?: string;
}

const EMPTY: SiteContent = {
  name: "",
  segment: "",
  slogan: "",
  about: "",
  featured: [],
  hours: "",
  address: "",
  whatsapp: "",
  instagram: "",
  notes: "",
};

export const useSite = create<SiteState>()(
  persist(() => ({ level: "basica", model: "aurora", content: EMPTY }) as SiteState, {
    name: "evo-site",
    storage: createJSONStorage(() => localStorage),
    version: 2,
    // v1 tinha publicação, domínio e SEO: aproveita só o que ainda existe
    migrate: (old) => {
      const o = (old ?? {}) as Partial<SiteState> & { content?: Partial<SiteContent> };
      const content = Object.fromEntries(Object.keys(EMPTY).map((k) => [k, o.content?.[k as keyof SiteContent] ?? EMPTY[k as keyof SiteContent]])) as unknown as SiteContent;
      return { level: "basica", model: o.model ?? "aurora", content } as SiteState;
    },
  }),
);

export const siteApi = {
  setContent(p: Partial<SiteContent>) {
    useSite.setState((s) => ({ content: { ...s.content, ...p } }));
  },
  setModel(model: string) {
    useSite.setState({ model });
  },
  setLevel(level: LandingLevel) {
    useSite.setState({ level });
  },
  markRequested() {
    useSite.setState({ requestedAt: new Date().toISOString() });
  },
};
