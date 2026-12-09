"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useUI } from "./ui";
import { hasFeature } from "../plans";

export type BrandFont = "evo" | "serifa" | "arredondada";
export type BrandCorners = "arredondado" | "reto";
export type BrandDensity = "confortavel" | "compacta";
export type BrandTheme = "evo" | "claro" | "escuro";

export interface BusinessData {
  doc: string;
  address: string;
  phone: string;
  receiptFooter: string;
  thanks: string;
}

export interface Brand {
  /** Logo em data URL (já recortado em quadrado). Vazio = logo Evo. */
  logo: string;
  businessName: string;
  primary: string;
  secondary: string;
  theme: BrandTheme;
  font: BrandFont;
  corners: BrandCorners;
  density: BrandDensity;
  business: BusinessData;
}

export const EVO_BRAND: Brand = {
  logo: "",
  businessName: "",
  primary: "#5f63f2",
  secondary: "#ff8a4c",
  theme: "evo",
  font: "evo",
  corners: "arredondado",
  density: "confortavel",
  business: { doc: "", address: "", phone: "", receiptFooter: "Obrigado pela preferência!", thanks: "Foi um prazer te atender. Volte sempre!" },
};

export const PALETTES: { name: string; primary: string; secondary: string }[] = [
  { name: "Evo", primary: "#5f63f2", secondary: "#ff8a4c" },
  { name: "Floresta", primary: "#1f7a4d", secondary: "#e0b341" },
  { name: "Oceano", primary: "#0e6ba8", secondary: "#22c1c3" },
  { name: "Terracota", primary: "#b4532a", secondary: "#f2c57c" },
  { name: "Ameixa", primary: "#7a2e6b", secondary: "#f28fad" },
  { name: "Grafite", primary: "#2d3748", secondary: "#f6ad55" },
];

export const FONT_LABEL: Record<BrandFont, { label: string; css: string }> = {
  evo: { label: "Evo (moderna)", css: "var(--font-evo), Inter, ui-sans-serif, system-ui, sans-serif" },
  serifa: { label: "Clássica (serifada)", css: "Georgia, 'Times New Roman', ui-serif, serif" },
  arredondada: { label: "Amigável (arredondada)", css: "'Trebuchet MS', 'Segoe UI', ui-rounded, system-ui, sans-serif" },
};

interface BrandState {
  brand: Brand;
  savedAt?: string;
  save: (b: Brand) => void;
  reset: () => void;
}

export const useBrandStore = create<BrandState>()(
  persist(
    (set) => ({
      brand: EVO_BRAND,
      save: (brand) => set({ brand, savedAt: new Date().toISOString() }),
      reset: () => set({ brand: EVO_BRAND, savedAt: new Date().toISOString() }),
    }),
    { name: "evo-brand", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);

/** Marca em uso: só vale com o recurso "marca-propria" liberado. Fora dele, padrão Evo. */
export function useActiveBrand(): Brand {
  const brand = useBrandStore((s) => s.brand);
  const ok = useUI((s) => hasFeature(s.plan, "marca-propria"));
  return ok ? brand : EVO_BRAND;
}

/** Nome do negócio para recibos e site: marca > sessão */
export const brandName = (b: Brand, fallback: string) => b.businessName.trim() || fallback;
