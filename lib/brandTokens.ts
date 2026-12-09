/**
 * Tokens da marca própria → variáveis CSS no <html>.
 *
 * Os valores padrão (marca Evo) ficam em app/globals.css. Aqui só calculamos o que
 * muda quando o negócio escolhe a própria cor: tudo derivado da cor principal já
 * ajustada para contraste AA. O cubo da logo Evo e o coral do CTA principal NUNCA
 * passam por aqui: são da identidade Evo.
 */

import { accessibleBrand, contrast, mix, shade } from "./color";
import { EVO_BRAND, FONT_LABEL, type Brand } from "./store/brand";
import { BRAND_CACHE_KEY } from "./brandBoot";

export { BRAND_CACHE_KEY };

const SURFACE_DARK = "#12143a";
const SQUARE_RADII = { "--radius-ctl": "4px", "--radius-dd": "6px", "--radius-card": "6px", "--radius-panel": "10px" };

/** Todas as variáveis que podemos escrever: limpamos as que não vierem na próxima aplicação */
export const BRAND_VAR_KEYS = [
  "--brand",
  "--brand-contrast",
  "--brand-soft",
  "--brand-muted",
  "--brand-hover",
  "--brand-secondary",
  "--brand-solid",
  "--brand-solid-contrast",
  "--brand-nav",
  "--brand-on-dark",
  "--ring",
  "--brand-chart-dark",
  "--radius-ui",
  "--font-ui",
  "--font-sans",
  ...Object.keys(SQUARE_RADII),
] as const;

export interface BrandTokens {
  vars: Partial<Record<(typeof BRAND_VAR_KEYS)[number], string>>;
  theme: Brand["theme"];
  density: Brand["density"];
}

/** Clareia até ter 4,5:1 sobre a casca escura (ícone ativo da barra lateral) */
function onDark(hex: string) {
  let c = hex;
  for (let i = 1; i <= 20 && contrast(c, SURFACE_DARK) < 4.5; i++) c = shade(hex, -i * 0.05);
  return c;
}

export function brandTokens(brand: Brand): BrandTokens {
  const vars: BrandTokens["vars"] = {};
  const custom = brand.primary.toLowerCase() !== EVO_BRAND.primary;
  if (custom) {
    const c = accessibleBrand(brand.primary);
    Object.assign(vars, {
      "--brand": c.brand,
      "--brand-contrast": c.contrastText,
      "--brand-soft": mix(c.brand, "#ffffff", 0.14),
      "--brand-muted": mix(c.brand, "#ffffff", 0.35),
      "--brand-hover": mix(c.brand, "#ffffff", 0.6),
      "--brand-secondary": brand.secondary,
      "--brand-solid": c.brand,
      "--brand-solid-contrast": c.contrastText,
      "--brand-nav": mix(c.brand, SURFACE_DARK, 0.35),
      "--brand-on-dark": onDark(c.brand),
      "--ring": c.brand,
      "--brand-chart-dark": onDark(c.brand),
    });
  }
  if (brand.font !== "evo") {
    vars["--font-sans"] = FONT_LABEL[brand.font].css;
    vars["--font-ui"] = FONT_LABEL[brand.font].css;
  }
  if (brand.corners === "reto") Object.assign(vars, SQUARE_RADII, { "--radius-ui": SQUARE_RADII["--radius-ctl"] });
  return { vars, theme: brand.theme, density: brand.density };
}

/** Escreve no elemento (normalmente document.documentElement) e limpa o que sobrou da marca anterior */
export function applyBrandTokens(root: HTMLElement, t: BrandTokens) {
  for (const k of BRAND_VAR_KEYS) {
    const v = t.vars[k];
    if (v) root.style.setProperty(k, v);
    else root.style.removeProperty(k);
  }
  root.dataset.theme = t.theme;
  root.dataset.density = t.density;
}
