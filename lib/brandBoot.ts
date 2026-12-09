/** Sem imports: usado no layout raiz (servidor) como texto do script inline. */

/** Chave do cache lido pelo script inline do layout (aplica antes da primeira pintura) */
export const BRAND_CACHE_KEY = "evo-brand-vars";

/**
 * Script inline do <head>: lê o cache e aplica as variáveis antes do React hidratar,
 * para a cor da marca não "piscar" no reload. Sem cache, fica o padrão Evo do CSS.
 */
export const BRAND_BOOT_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("${BRAND_CACHE_KEY}")||"null");if(t){var r=document.documentElement;for(var k in t.vars)r.style.setProperty(k,t.vars[k]);r.dataset.theme=t.theme;r.dataset.density=t.density}}catch(e){}`;
