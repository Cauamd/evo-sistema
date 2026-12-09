/** Cores da marca própria: contraste WCAG e ajuste automático para AA. */

export const isHex = (v: string) => /^#([0-9a-f]{6})$/i.test(v);

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function rgbToHex([r, g, b]: [number, number, number]) {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Texto que fica legível em cima da cor: branco ou quase preto, o que der mais contraste */
export function contrastText(bg: string) {
  return contrast(bg, "#ffffff") >= contrast(bg, "#0a0b1e") ? "#ffffff" : "#0a0b1e";
}

/** Mistura a cor "a" sobre "b": t = 1 é só "a", t = 0 é só "b" */
export function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((c, i) => y[i] + (c - y[i]) * t) as [number, number, number]);
}

/** Mistura com preto (amount > 0) ou branco (amount < 0) */
export function shade(hex: string, amount: number) {
  const target = amount > 0 ? 0 : 255;
  const t = Math.abs(amount);
  return rgbToHex(hexToRgb(hex).map((c) => c + (target - c) * t) as [number, number, number]);
}

export interface BrandColors {
  /** Cor usada em botões e destaques (já ajustada para AA quando precisa) */
  brand: string;
  /** Texto sobre a cor da marca */
  contrastText: string;
  /** Contraste final entre brand e contrastText */
  ratio: number;
  /** A cor original não passava em AA e foi escurecida/clareada */
  adjusted: boolean;
  /** Mesmo ajustada, ficou abaixo de 4,5:1 (quase impossível, mas avisamos) */
  illegible: boolean;
}

/** Garante contraste AA (4,5:1) entre a cor da marca e o texto em cima dela */
export function accessibleBrand(hex: string): BrandColors {
  const base = isHex(hex) ? hex : "#5f63f2";
  let brand = base;
  let text = contrastText(brand);
  let ratio = contrast(brand, text);
  let step = 0;
  while (ratio < 4.5 && step < 20) {
    step++;
    // escurece quando o texto é branco, clareia quando é escuro
    brand = shade(base, text === "#ffffff" ? step * 0.05 : -step * 0.05);
    text = contrastText(brand);
    ratio = contrast(brand, text);
  }
  return { brand, contrastText: text, ratio: Math.round(ratio * 100) / 100, adjusted: brand !== base, illegible: ratio < 4.5 };
}
