"use client";

import { useState } from "react";
import { accessibleBrand } from "@/lib/color";
import { FONT_LABEL, type Brand } from "@/lib/store/brand";
import { money, cn } from "@/lib/format";
import { Tabs } from "@/components/ui/primitives";

/** Logo da marca ou as iniciais do negócio na cor principal */
export function BrandLogo({ brand, size = 36, dark }: { brand: Brand; size?: number; dark?: boolean }) {
  const c = accessibleBrand(brand.primary);
  if (brand.logo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={brand.logo} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: brand.corners === "reto" ? 4 : size / 4 }} className={cn("object-cover", dark && "ring-1 ring-white/10")} />;
  const ini = (brand.businessName || "Evo").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span style={{ width: size, height: size, background: c.brand, color: c.contrastText, borderRadius: brand.corners === "reto" ? 4 : size / 4, fontSize: size * 0.38 }} className="inline-flex shrink-0 items-center justify-center font-semibold">
      {ini}
    </span>
  );
}

type View = "dashboard" | "recibo" | "orcamento" | "email";

/** Prévia ao vivo: muda a cada escolha, antes de salvar */
export function BrandPreview({ brand, fallbackName }: { brand: Brand; fallbackName: string }) {
  const [view, setView] = useState<View>("dashboard");
  const c = accessibleBrand(brand.primary);
  const name = brand.businessName.trim() || fallbackName;
  const r = brand.corners === "reto" ? 4 : 14;
  const pad = brand.density === "compacta" ? 12 : 18;
  const dark = brand.theme === "escuro";
  const shell = { fontFamily: FONT_LABEL[brand.font].css, borderRadius: r };
  const btn = { background: c.brand, color: c.contrastText, borderRadius: brand.corners === "reto" ? 4 : 10 };

  return (
    <div className="space-y-3">
      <Tabs
        id="brand-prev"
        value={view}
        onChange={setView}
        className="max-w-full overflow-x-auto"
        items={[
          { value: "dashboard", label: "Painel" },
          { value: "recibo", label: "Recibo" },
          { value: "orcamento", label: "Orçamento" },
          { value: "email", label: "E-mail" },
        ]}
      />
      <div aria-live="polite" className="sr-only">
        Prévia de {view} atualizada
      </div>
      {view === "dashboard" && (
        <div style={shell} className={cn("flex overflow-hidden border border-[var(--line-light)] shadow-[var(--shadow-soft-md)]", dark ? "bg-[#0d0e12]" : "bg-base")}>
          <aside className="hidden w-[118px] shrink-0 flex-col gap-2 p-3 sm:flex">
            <div className="flex items-center gap-2">
              <BrandLogo brand={brand} size={24} dark />
              <span className="truncate text-[11px] text-lav-clara">{name}</span>
            </div>
            {["Painel", "Vendas", "Clientes", "Estoque"].map((x, i) => (
              <span key={x} className="rounded-[6px] px-2 py-1 text-[11px]" style={i === 0 ? { background: c.brand, color: c.contrastText } : { color: "#c6c9e7" }}>
                {x}
              </span>
            ))}
          </aside>
          <div style={{ padding: pad, borderRadius: r }} className={cn("m-2 flex-1", brand.theme === "claro" ? "bg-white" : "bg-lav-clara")}>
            <p className="text-[12px] text-ink-soft">Bom dia!</p>
            <p className="text-[18px] font-medium text-ink">Vendas do mês</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[
                ["Faturamento", money(18240)],
                ["A receber", money(2310)],
              ].map(([l, v]) => (
                <div key={l} style={{ borderRadius: r, padding: pad / 1.5 }} className="border border-[var(--line-light)] bg-white">
                  <p className="text-[10px] text-ink-soft">{l}</p>
                  <p className="t-data text-[14px] text-ink">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex h-16 items-end gap-1.5" aria-hidden>
              {[40, 62, 35, 80, 55, 90, 70].map((h, i) => (
                <span key={i} className="flex-1" style={{ height: `${h}%`, background: i === 5 ? c.brand : brand.secondary, opacity: i === 5 ? 1 : 0.45, borderRadius: brand.corners === "reto" ? 1 : 4 }} />
              ))}
            </div>
            <button type="button" tabIndex={-1} style={btn} className="mt-3 px-3 py-1.5 text-[12px] font-medium">
              Nova venda
            </button>
          </div>
        </div>
      )}
      {(view === "recibo" || view === "orcamento") && (
        <div style={{ ...shell, padding: pad + 6 }} className="border border-[var(--line-light)] bg-white text-ink shadow-[var(--shadow-soft-md)]">
          <div className="flex items-center gap-3 border-b pb-3" style={{ borderColor: c.brand }}>
            <BrandLogo brand={brand} size={40} />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">{name}</p>
              <p className="truncate text-[11px] text-ink-soft">{[brand.business.doc, brand.business.phone].filter(Boolean).join(" · ") || "CNPJ e telefone aparecem aqui"}</p>
            </div>
            <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium" style={btn}>
              {view === "recibo" ? "RECIBO #128" : "ORÇAMENTO #42"}
            </span>
          </div>
          <table className="mt-3 w-full text-[12px]">
            <tbody>
              {[
                ["Caixa de papelão M ×20", 64],
                ["Fita adesiva ×4", 31.6],
              ].map(([l, v]) => (
                <tr key={l as string}>
                  <td className="py-1">{l}</td>
                  <td className="t-data py-1 text-right">{money(v as number)}</td>
                </tr>
              ))}
              <tr className="border-t font-semibold">
                <td className="py-1.5">Total</td>
                <td className="t-data py-1.5 text-right" style={{ color: c.brand }}>
                  {money(95.6)}
                </td>
              </tr>
            </tbody>
          </table>
          {view === "orcamento" && (
            <button type="button" tabIndex={-1} style={btn} className="mt-3 w-full py-2 text-[12px] font-medium">
              Aprovar orçamento
            </button>
          )}
          <p className="mt-3 text-center text-[11px] text-ink-soft">{view === "recibo" ? brand.business.receiptFooter : brand.business.thanks}</p>
          {brand.business.address && <p className="text-center text-[10px] text-ink-soft/80">{brand.business.address}</p>}
        </div>
      )}
      {view === "email" && (
        <div style={shell} className="overflow-hidden border border-[var(--line-light)] bg-white shadow-[var(--shadow-soft-md)]">
          <div className="flex items-center gap-2 px-4 py-3" style={{ background: c.brand, color: c.contrastText }}>
            <BrandLogo brand={brand} size={26} />
            <span className="text-[13px] font-medium">{name}</span>
          </div>
          <div className="space-y-2 p-4 text-[13px] text-ink">
            <p>Oi, Marina!</p>
            <p>Sua compra de {money(95.6)} foi confirmada. O recibo está em anexo.</p>
            <button type="button" tabIndex={-1} style={btn} className="px-3 py-1.5 text-[12px] font-medium">
              Ver recibo
            </button>
            <p className="text-[11px] text-ink-soft">{brand.business.thanks}</p>
            <p className="t-caption text-ink-soft/70">E-mail de exemplo (simulado): nenhum e-mail é enviado.</p>
          </div>
        </div>
      )}
    </div>
  );
}
