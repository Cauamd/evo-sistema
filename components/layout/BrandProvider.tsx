"use client";

import { useLayoutEffect } from "react";
import { useActiveBrand } from "@/lib/store/brand";
import { BRAND_CACHE_KEY, applyBrandTokens, brandTokens } from "@/lib/brandTokens";

/**
 * Marca própria no sistema todo (dono e funcionário): escreve as variáveis CSS no <html>
 * a cada mudança da marca ou do plano. Fora do Deluxe, useActiveBrand devolve o padrão Evo.
 * O cache em localStorage é lido pelo script inline do layout raiz, para não piscar no reload.
 */
export function BrandProvider() {
  const brand = useActiveBrand();
  useLayoutEffect(() => {
    const t = brandTokens(brand);
    applyBrandTokens(document.documentElement, t);
    try {
      localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(t));
    } catch {
      /* modo privado sem storage: só não fica o cache */
    }
  }, [brand]);
  return null;
}
