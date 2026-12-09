"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Globe, ImagePlus, Lock, Monitor, Rocket, Smartphone, Trash2 } from "lucide-react";
import { LANDING_LABEL, LANDING_MODELS, type LandingLevel } from "@/lib/plans";
import { MAX_GALLERY, SITE_CHANGES_PER_MONTH, SiteError, publishesThisMonth, siteAllows, siteApi, siteLevel, slugify, useSite } from "@/lib/store/site";
import { useActiveBrand } from "@/lib/store/brand";
import { useUI } from "@/lib/store/ui";
import { useProducts } from "@/lib/store/products";
import { useAuth } from "@/lib/store/auth";
import { dateTimeBR, maskPhone, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, PageHeader, PageSkeleton, SectionTag, Tabs, useSimulatedLoading } from "@/components/ui/primitives";
import { FeaturePreview, useLockModal } from "@/components/layout/LockedModuleModal";
import { CopyField } from "@/components/features/charges/ChargeParts";
import { SitePreview } from "@/components/features/site/SitePreview";

/** Item acima do nível do plano: aparece, com cadeado */
function SiteLock({ need, have, children, title }: { need: LandingLevel; have: LandingLevel | null; children: React.ReactNode; title: string }) {
  const openFeature = useLockModal((s) => s.openFeature);
  if (siteAllows(have, need)) return <>{children}</>;
  return (
    <button
      type="button"
      onClick={() => (need === "completa" ? toast("Landing Completa é contratada à parte", { description: "Fale com a Evo em Suporte para incluir vitrine, pedido no WhatsApp e link de pagamento." }) : openFeature("landing-dominio"))}
      className="flex w-full items-center gap-3 rounded-ctl border border-dashed border-[var(--line-light-hover)] bg-lav-clara/50 p-4 text-left"
    >
      <Lock className="h-4 w-4 shrink-0 text-ink-soft" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-ink">{title}</span>
        <span className="t-caption text-ink-soft">Disponível na landing {LANDING_LABEL[need]}. Toque para ver como liberar.</span>
      </span>
    </button>
  );
}

function SiteInner() {
  const plan = useUI((s) => s.plan);
  const level = siteLevel(plan) ?? "basica";
  const site = useSite();
  const c = site.content;
  const brand = useActiveBrand();
  const products = useProducts();
  const business = useAuth((s) => s.session?.business ?? "");
  const [tab, setTab] = useState<"modelo" | "conteudo" | "dominio" | "seo" | "contatos">("modelo");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [busy, setBusy] = useState(false);
  const [domain, setDomain] = useState(site.domain.name);
  const gallery = useRef<HTMLInputElement>(null);
  const used = publishesThisMonth(site.publishes);
  const limit = SITE_CHANGES_PER_MONTH[level];
  const left = site.publishedAt ? Math.max(0, limit - used) : limit;
  const flags = { gallery: siteAllows(level, "intermediaria"), map: siteAllows(level, "intermediaria"), form: siteAllows(level, "intermediaria"), storefront: siteAllows(level, "completa") && c.storefront };
  const url = `https://evo.app/${site.slug || slugify(c.name || business)}`;

  const publish = async () => {
    setBusy(true);
    try {
      if (!c.name) siteApi.setContent({ name: business });
      const u = await siteApi.publish(level);
      toast.success(site.publishedAt ? "Site atualizado" : "Seu site está no ar!", { description: `${u} (simulação)` });
    } catch (e) {
      toast.error(e instanceof SiteError ? e.message : "Não deu para publicar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Minha empresa</SectionTag>}
        first="Seu site."
        second="Uma página bonita para mandar no WhatsApp e aparecer no Google."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="lavanda">Landing {LANDING_LABEL[level]}</Badge>
            <Button variant="primary" loading={busy} icon={<Rocket className="h-4 w-4" strokeWidth={1.75} />} onClick={publish} disabled={!!site.publishedAt && left === 0}>
              {site.publishedAt ? "Publicar alterações" : "Publicar site"}
            </Button>
          </div>
        }
      />
      <Callout tone={left === 0 ? "aviso" : "info"} title={site.publishedAt ? `No ar em ${url}` : "Ainda não publicado."}>
        {site.publishedAt ? `Última publicação: ${dateTimeBR(site.publishedAt)}. ` : "A primeira publicação não conta. "}
        Alterações publicadas este mês: <strong className="t-data">{used}</strong> de <strong className="t-data">{limit}</strong>
        {left === 0 ? ". Renova no dia 1º." : "."}
      </Callout>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Tabs
            id="site-tab"
            value={tab}
            onChange={setTab}
            className="max-w-full overflow-x-auto"
            items={[
              { value: "modelo", label: "Modelo" },
              { value: "conteudo", label: "Conteúdo" },
              { value: "dominio", label: "Domínio" },
              { value: "seo", label: "SEO" },
              { value: "contatos", label: `Contatos (${site.leads.length})` },
            ]}
          />

          {tab === "modelo" && (
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Modelo do site">
              {LANDING_MODELS.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={site.model === m.id} onClick={() => siteApi.setModel(m.id)} className={cn("overflow-hidden rounded-card border-2 bg-white text-left transition-colors", site.model === m.id ? "border-ink" : "border-transparent hover:border-[var(--line-light-hover)]")}>
                  <div className="relative h-24 p-3" style={{ background: m.colors[0] }} aria-hidden>
                    <div className="h-2 w-16 rounded-full" style={{ background: m.colors[1] }} />
                    <div className="mt-2 h-2 w-24 rounded-full opacity-40" style={{ background: m.colors[1] }} />
                    <div className="mt-4 h-5 w-14 rounded-full" style={{ background: m.colors[1] }} />
                    {site.model === m.id && <Check className="absolute right-2 top-2 h-5 w-5 rounded-full bg-brand-solid p-1 text-brand-solid-contrast" strokeWidth={2.5} />}
                  </div>
                  <div className="p-3">
                    <p className="text-[14px] font-medium text-ink">{m.name}</p>
                    <p className="t-caption text-ink-soft">{m.vibe}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === "conteudo" && (
            <Card className="space-y-4 p-5">
              <Field label="Nome do negócio" htmlFor="st-name">
                <Input id="st-name" value={c.name} placeholder={business} onChange={(e) => siteApi.setContent({ name: e.target.value })} />
              </Field>
              <Field label="Slogan" htmlFor="st-slogan">
                <Input id="st-slogan" maxLength={80} value={c.slogan} onChange={(e) => siteApi.setContent({ slogan: e.target.value })} />
              </Field>
              <Field label="Sobre" htmlFor="st-about">
                <Textarea id="st-about" rows={3} maxLength={400} value={c.about} onChange={(e) => siteApi.setContent({ about: e.target.value })} />
              </Field>
              <Field label="WhatsApp do botão" htmlFor="st-wa">
                <Input id="st-wa" type="tel" className="t-data" value={c.whatsapp} onChange={(e) => siteApi.setContent({ whatsapp: maskPhone(e.target.value) })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Horário" htmlFor="st-h">
                  <Input id="st-h" value={c.hours} onChange={(e) => siteApi.setContent({ hours: e.target.value })} />
                </Field>
                <Field label="Endereço" htmlFor="st-a">
                  <Input id="st-a" value={c.address} onChange={(e) => siteApi.setContent({ address: e.target.value })} />
                </Field>
              </div>
              <fieldset>
                <legend className="mb-2 text-[14px] font-medium text-ink">Produtos em destaque (do módulo Produtos)</legend>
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
              <SiteLock need="intermediaria" have={level} title="Galeria, mapa e formulário de contato">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[14px] font-medium text-ink">
                      Galeria <span className="t-data text-ink-soft">({c.gallery.length}/{MAX_GALLERY})</span>
                    </p>
                    <Button size="sm" variant="secondary" icon={<ImagePlus className="h-4 w-4" strokeWidth={1.75} />} disabled={c.gallery.length >= MAX_GALLERY} onClick={() => gallery.current?.click()}>
                      Adicionar fotos
                    </Button>
                    <input
                      ref={gallery}
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      aria-label="Fotos da galeria"
                      onChange={async (e) => {
                        const files = [...(e.target.files ?? [])].slice(0, MAX_GALLERY - c.gallery.length);
                        e.target.value = "";
                        const urls = await Promise.all(files.filter((f) => f.size < 2 * 1024 * 1024).map((f) => new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsDataURL(f); })));
                        if (urls.length < files.length) toast("Algumas fotos passaram de 2 MB e ficaram de fora.");
                        siteApi.setContent({ gallery: [...c.gallery, ...urls] });
                      }}
                    />
                  </div>
                  {c.gallery.length > 0 && (
                    <ul className="grid grid-cols-4 gap-2">
                      {c.gallery.map((g, i) => (
                        <li key={i} className="group relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={g} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-[8px] object-cover" />
                          <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => siteApi.setContent({ gallery: c.gallery.filter((_, j) => j !== i) })} className="absolute right-1 top-1 rounded-full bg-ink/80 p-1 text-white">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <label className="flex items-center gap-3 text-[14px] text-ink">
                    <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={c.showMap} onChange={(e) => siteApi.setContent({ showMap: e.target.checked })} /> Mostrar mapa
                  </label>
                  <label className="flex items-center gap-3 text-[14px] text-ink">
                    <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={c.contactForm} onChange={(e) => siteApi.setContent({ contactForm: e.target.checked })} /> Formulário de contato
                  </label>
                </div>
              </SiteLock>
              <SiteLock need="completa" have={level} title="Vitrine com pedido no WhatsApp e link de pagamento">
                <label className="flex items-center gap-3 text-[14px] text-ink">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={c.storefront} onChange={(e) => siteApi.setContent({ storefront: e.target.checked })} /> Vitrine ligada aos produtos
                </label>
              </SiteLock>
              <p className="t-caption text-ink-soft">As cores vêm da sua marca (Perfil → Personalização).</p>
            </Card>
          )}

          {tab === "dominio" && (
            <Card className="space-y-4 p-5">
              <CopyField id="st-url" label="Endereço Evo" value={url} />
              <SiteLock need="intermediaria" have={level} title="Domínio próprio (www.seunegocio.com.br)">
                {site.domain.status === "nenhum" ? (
                  <div className="space-y-3">
                    <Field label="Seu domínio" htmlFor="st-dom" hint="Compre no Registro.br ou outro provedor e digite aqui.">
                      <Input id="st-dom" className="t-data" placeholder="www.minhaloja.com.br" value={domain} onChange={(e) => setDomain(e.target.value)} />
                    </Field>
                    <Button variant="primary" icon={<Globe className="h-4 w-4" strokeWidth={1.75} />} disabled={!/\.[a-z]{2,}/i.test(domain)} onClick={() => siteApi.setDomain(domain)}>
                      Continuar
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <span className="t-data text-[15px] text-ink">{site.domain.name}</span>
                      <Badge tone={site.domain.status === "ativo" ? "sucesso" : "aviso"}>{site.domain.status === "ativo" ? "Ativo" : "Aguardando DNS"}</Badge>
                    </div>
                    {site.domain.status !== "ativo" && (
                      <>
                        <ol className="list-decimal space-y-1 pl-5 text-[14px] text-ink-soft">
                          <li>Entre no painel onde você comprou o domínio.</li>
                          <li>Abra a parte de DNS e crie os dois registros abaixo.</li>
                          <li>Volte aqui e toque em “Verificar”. Pode levar algumas horas.</li>
                        </ol>
                        <CopyField id="dns-a" label="Registro A (@)" value="76.76.21.21" />
                        <CopyField id="dns-c" label="Registro CNAME (www)" value="sites.evo.app" />
                      </>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="primary"
                        loading={busy}
                        onClick={async () => {
                          setBusy(true);
                          const s = await siteApi.verifyDomain();
                          setBusy(false);
                          if (s === "ativo") toast.success("Domínio ativo!", { description: "Seu site já abre nele (simulação)." });
                          else toast("Ainda não propagou", { description: "Isso é normal. Tente de novo daqui a pouco." });
                        }}
                      >
                        Verificar
                      </Button>
                      <Button variant="ghost" onClick={() => (siteApi.removeDomain(), setDomain(""))}>
                        Trocar domínio
                      </Button>
                    </div>
                    {site.domain.checkedAt && <p className="t-caption text-ink-soft">Última verificação: {dateTimeBR(site.domain.checkedAt)}</p>}
                  </div>
                )}
              </SiteLock>
            </Card>
          )}

          {tab === "seo" && (
            <Card className="space-y-4 p-5">
              <SiteLock need="intermediaria" have={level} title="SEO: como o site aparece no Google e no WhatsApp">
                <div className="space-y-4">
                  <Field label="Título" htmlFor="seo-t" hint={`${(c.seo.title || c.name).length}/60`}>
                    <Input id="seo-t" maxLength={60} placeholder={c.name || business} value={c.seo.title} onChange={(e) => siteApi.setContent({ seo: { ...c.seo, title: e.target.value } })} />
                  </Field>
                  <Field label="Descrição" htmlFor="seo-d" hint={`${c.seo.description.length}/160`}>
                    <Textarea id="seo-d" rows={2} maxLength={160} value={c.seo.description} onChange={(e) => siteApi.setContent({ seo: { ...c.seo, description: e.target.value } })} />
                  </Field>
                  <Field label="Imagem de compartilhamento (URL)" htmlFor="seo-i" optional>
                    <Input id="seo-i" value={c.seo.image} onChange={(e) => siteApi.setContent({ seo: { ...c.seo, image: e.target.value } })} />
                  </Field>
                  <div className="rounded-ctl border border-[var(--line-light)] bg-white p-3" aria-label="Prévia no Google">
                    <p className="t-data truncate text-[12px] text-[#1a7f37]">{url}</p>
                    <p className="truncate text-[16px] text-[#1a0dab]">{c.seo.title || c.name || business}</p>
                    <p className="line-clamp-2 text-[13px] text-ink-soft">{c.seo.description || c.about}</p>
                  </div>
                </div>
              </SiteLock>
            </Card>
          )}

          {tab === "contatos" && (
            <Card className="p-5">
              <CardHeader title="Mensagens do formulário" subtitle="Quem escreveu pelo site (simulação)." />
              {site.leads.length === 0 ? (
                <p className="mt-3 text-[14px] text-ink-soft">Ninguém escreveu ainda.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--line-light)]">
                  {site.leads.map((l) => (
                    <li key={l.id} className="py-3 text-[14px]">
                      <p className="text-ink">
                        <strong>{l.name}</strong> · <span className="t-data">{l.phone}</span>
                      </p>
                      <p className="text-ink-soft">{l.message}</p>
                      <p className="t-caption text-ink-soft">{dateTimeBR(l.at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
          <div className="flex items-center justify-between">
            <p className="t-h6 text-ink">Prévia ao vivo</p>
            <div className="flex gap-1" role="radiogroup" aria-label="Tamanho da prévia">
              <Button size="sm" variant={device === "mobile" ? "dark" : "ghost"} role="radio" aria-checked={device === "mobile"} icon={<Smartphone className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDevice("mobile")}>
                Celular
              </Button>
              <Button size="sm" variant={device === "desktop" ? "dark" : "ghost"} role="radio" aria-checked={device === "desktop"} icon={<Monitor className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDevice("desktop")}>
                Computador
              </Button>
            </div>
          </div>
          <SitePreview content={{ ...c, name: c.name || business }} modelId={site.model} brand={brand} products={products} device={device} flags={flags} />
          {site.publishedAt && (
            <p className="t-caption flex items-center gap-1 text-ink-soft">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Publicação simulada: o endereço {url} é ilustrativo.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SitePage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton />;
  return (
    <FeaturePreview feature="landing-basica">
      <SiteInner />
    </FeaturePreview>
  );
}
