"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, MessageCircle, Monitor, Smartphone } from "lucide-react";
import { LANDING_LABEL, LANDING_MODELS, LANDING_OFFER, PLAN_LABEL, evoWhatsApp, landingDiscount, type LandingLevel } from "@/lib/plans";
import { siteApi, useSite, type SiteContent } from "@/lib/store/site";
import { useActiveBrand } from "@/lib/store/brand";
import { useUI } from "@/lib/store/ui";
import { useProducts } from "@/lib/store/products";
import { useAuth } from "@/lib/store/auth";
import { dateTimeBR, maskPhone, cn } from "@/lib/format";
import type { PlanId, Product } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, PageHeader, PageSkeleton, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";
import { SitePreview } from "@/components/features/site/SitePreview";

const LEVELS = Object.keys(LANDING_LABEL) as LandingLevel[];

/** Mensagem do WhatsApp com tudo o que foi respondido no formulário */
function requestMessage({ plan, level, model, c, products }: { plan: PlanId; level: LandingLevel; model: string; c: SiteContent; products: Product[] }) {
  const m = LANDING_MODELS.find((x) => x.id === model) ?? LANDING_MODELS[0];
  const off = landingDiscount(plan, level);
  const featured = products.filter((p) => c.featured.includes(p.id)).map((p) => p.name);
  const rows: [string, string][] = [
    ["Plano", PLAN_LABEL[plan]],
    ["Landing", `${LANDING_LABEL[level]}${off ? ` (${off}% de desconto pelo plano)` : ""}`],
    ["Modelo", `${m.name} (${m.vibe})`],
    ["Nome do negócio", c.name],
    ["O que faz / vende", c.segment],
    ["Slogan", c.slogan],
    ["Sobre", c.about],
    ["WhatsApp do botão", c.whatsapp],
    ["Instagram", c.instagram],
    ["Horário", c.hours],
    ["Endereço", c.address],
    ["Produtos em destaque", featured.join(", ")],
    ["Observações", c.notes],
  ];
  const body = rows
    .filter(([, v]) => v.trim())
    .map(([k, v]) => `*${k}:* ${v.trim()}`)
    .join("\n");
  return `Olá! Quero montar minha landing page com a Evo.\n\n${body}`;
}

function SiteInner() {
  const plan = useUI((s) => s.plan);
  const { level, model, content: c, requestedAt } = useSite();
  const brand = useActiveBrand();
  const products = useProducts();
  const business = useAuth((s) => s.session?.business ?? "");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [tried, setTried] = useState(false);
  const content = { ...c, name: c.name || business };
  const missing = { name: !content.name.trim(), segment: !c.segment.trim(), whatsapp: c.whatsapp.replace(/\D/g, "").length < 10 };
  const anyDiscount = LEVELS.some((l) => landingDiscount(plan, l) > 0);

  const send = () => {
    setTried(true);
    if (Object.values(missing).some(Boolean)) {
      toast.error("Preencha nome, o que você faz e o WhatsApp.");
      return;
    }
    window.open(evoWhatsApp(requestMessage({ plan, level, model, c: content, products })), "_blank", "noopener,noreferrer");
    siteApi.markRequested();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Minha empresa</SectionTag>}
        first="Seu site."
        second="Escolha o modelo, conte sobre o negócio e a Evo monta a página com você."
        actions={
          <Button variant="primary" icon={<MessageCircle className="h-4 w-4" strokeWidth={1.75} />} onClick={send}>
            Montar com a Evo no WhatsApp
          </Button>
        }
      />
      <Callout tone="info" title={requestedAt ? `Você chamou a Evo em ${dateTimeBR(requestedAt)}.` : "Como funciona"}>
        Você envia as informações abaixo pelo WhatsApp e a gente monta a página junto com você. Fotos e logo você manda direto na conversa.
        {!anyDiscount && " Nos planos Completo e Deluxe a landing sai com desconto."}
      </Callout>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <CardHeader title="1. Tipo de landing" />
            <div role="radiogroup" aria-label="Tipo de landing" className="space-y-2">
              {LEVELS.map((l) => {
                const off = landingDiscount(plan, l);
                const on = level === l;
                return (
                  <button key={l} type="button" role="radio" aria-checked={on} onClick={() => siteApi.setLevel(l)} className={cn("flex w-full items-start gap-3 rounded-ctl border-2 bg-white p-3 text-left transition-colors", on ? "border-ink" : "border-[var(--line-light)] hover:border-[var(--line-light-hover)]")}>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-medium text-ink">{LANDING_LABEL[l]}</span>
                        {off > 0 && <Badge tone="sucesso">{off}% off no seu plano</Badge>}
                      </span>
                      <span className="t-caption block text-ink-soft">{LANDING_OFFER.levels[l]}</span>
                    </span>
                    {on && <Check className="h-5 w-5 shrink-0 rounded-full bg-brand-solid p-1 text-brand-solid-contrast" strokeWidth={2.5} aria-hidden />}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <CardHeader title="2. Modelo" />
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Modelo do site">
              {LANDING_MODELS.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={model === m.id} onClick={() => siteApi.setModel(m.id)} className={cn("overflow-hidden rounded-card border-2 bg-white text-left transition-colors", model === m.id ? "border-ink" : "border-transparent hover:border-[var(--line-light-hover)]")}>
                  <div className="relative h-24 p-3" style={{ background: m.colors[0] }} aria-hidden>
                    <div className="h-2 w-16 rounded-full" style={{ background: m.colors[1] }} />
                    <div className="mt-2 h-2 w-24 rounded-full opacity-40" style={{ background: m.colors[1] }} />
                    <div className="mt-4 h-5 w-14 rounded-full" style={{ background: m.colors[1] }} />
                    {model === m.id && <Check className="absolute right-2 top-2 h-5 w-5 rounded-full bg-brand-solid p-1 text-brand-solid-contrast" strokeWidth={2.5} />}
                  </div>
                  <div className="p-3">
                    <p className="text-[14px] font-medium text-ink">{m.name}</p>
                    <p className="t-caption text-ink-soft">{m.vibe}</p>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-4 p-5">
            <CardHeader title="3. Seu negócio" />
            <Field label="Nome do negócio" htmlFor="st-name" error={tried && missing.name ? "Informe o nome." : undefined}>
              <Input id="st-name" value={c.name} placeholder={business} onChange={(e) => siteApi.setContent({ name: e.target.value })} />
            </Field>
            <Field label="O que você faz ou vende" htmlFor="st-seg" error={tried && missing.segment ? "Conte em poucas palavras." : undefined}>
              <Input id="st-seg" maxLength={120} placeholder="Ex.: embalagens para confeitaria" value={c.segment} onChange={(e) => siteApi.setContent({ segment: e.target.value })} />
            </Field>
            <Field label="Slogan" htmlFor="st-slogan" optional>
              <Input id="st-slogan" maxLength={80} value={c.slogan} onChange={(e) => siteApi.setContent({ slogan: e.target.value })} />
            </Field>
            <Field label="Sobre" htmlFor="st-about" optional>
              <Textarea id="st-about" rows={3} maxLength={400} value={c.about} onChange={(e) => siteApi.setContent({ about: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp do botão" htmlFor="st-wa" error={tried && missing.whatsapp ? "Informe um WhatsApp com DDD." : undefined}>
                <Input id="st-wa" type="tel" className="t-data" value={c.whatsapp} onChange={(e) => siteApi.setContent({ whatsapp: maskPhone(e.target.value) })} />
              </Field>
              <Field label="Instagram" htmlFor="st-ig" optional>
                <Input id="st-ig" placeholder="@seunegocio" value={c.instagram} onChange={(e) => siteApi.setContent({ instagram: e.target.value })} />
              </Field>
              <Field label="Horário" htmlFor="st-h" optional>
                <Input id="st-h" value={c.hours} onChange={(e) => siteApi.setContent({ hours: e.target.value })} />
              </Field>
              <Field label="Endereço" htmlFor="st-a" optional>
                <Input id="st-a" value={c.address} onChange={(e) => siteApi.setContent({ address: e.target.value })} />
              </Field>
            </div>
            {products.length > 0 && (
              <fieldset>
                <legend className="mb-2 text-[14px] font-medium text-ink">Produtos em destaque (opcional)</legend>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {products.slice(0, 40).map((p) => {
                    const on = c.featured.includes(p.id);
                    return (
                      <button key={p.id} type="button" aria-pressed={on} onClick={() => siteApi.setContent({ featured: on ? c.featured.filter((x) => x !== p.id) : [...c.featured, p.id].slice(0, 8) })} className={cn("rounded-full border px-3 py-1 text-[13px]", on ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white text-ink")}>
                        {p.name}
                      </button>
                    );
                  })}
                </div>
                <p className="t-caption mt-1 text-ink-soft">Até 8.</p>
              </fieldset>
            )}
            <Field label="Algo mais que a gente deve saber?" htmlFor="st-notes" optional>
              <Textarea id="st-notes" rows={2} maxLength={400} value={c.notes} onChange={(e) => siteApi.setContent({ notes: e.target.value })} />
            </Field>
            <Button variant="primary" className="w-full" icon={<MessageCircle className="h-4 w-4" strokeWidth={1.75} />} onClick={send}>
              Montar com a Evo no WhatsApp
            </Button>
          </Card>
        </div>

        <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
          <div className="flex items-center justify-between">
            <p className="t-h6 text-ink">Prévia</p>
            <div className="flex gap-1" role="radiogroup" aria-label="Tamanho da prévia">
              <Button size="sm" variant={device === "mobile" ? "dark" : "ghost"} role="radio" aria-checked={device === "mobile"} icon={<Smartphone className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDevice("mobile")}>
                Celular
              </Button>
              <Button size="sm" variant={device === "desktop" ? "dark" : "ghost"} role="radio" aria-checked={device === "desktop"} icon={<Monitor className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDevice("desktop")}>
                Computador
              </Button>
            </div>
          </div>
          <SitePreview content={content} modelId={model} brand={brand} products={products} device={device} level={level} />
          <p className="t-caption text-ink-soft">Prévia ilustrativa. A página final é montada pela Evo com você.</p>
        </div>
      </div>
    </div>
  );
}

export default function SitePage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton />;
  return <SiteInner />;
}
