"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, Check, RotateCcw, Trash2 } from "lucide-react";
import { EVO_BRAND, FONT_LABEL, PALETTES, useBrandStore, type Brand } from "@/lib/store/brand";
import { accessibleBrand, contrast, isHex } from "@/lib/color";
import { useAuth } from "@/lib/store/auth";
import { isValidCNPJ, isValidCPF } from "@/lib/validators";
import { maskCNPJ, maskCPF, maskPhone, onlyDigits, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Card, CardHeader, ConfirmDialog } from "@/components/ui/primitives";
import { BrandLogo, BrandPreview } from "./BrandPreview";
import { LogoUpload } from "./LogoCropper";

const hex = z.string().refine(isHex, "Use o formato #RRGGBB");
const schema = z.object({
  logo: z.string(),
  businessName: z.string().trim().max(40, "Até 40 caracteres"),
  primary: hex,
  secondary: hex,
  theme: z.enum(["evo", "claro", "escuro"]),
  font: z.enum(["evo", "serifa", "arredondada"]),
  corners: z.enum(["arredondado", "reto"]),
  density: z.enum(["confortavel", "compacta"]),
  business: z.object({
    doc: z.string().refine((v) => {
      const d = onlyDigits(v);
      return !d || (d.length === 11 ? isValidCPF(v) : d.length === 14 ? isValidCNPJ(v) : false);
    }, "CPF ou CNPJ inválido"),
    address: z.string().max(120),
    phone: z.string().refine((v) => !v || onlyDigits(v).length >= 10, "Telefone com DDD"),
    receiptFooter: z.string().max(120, "Até 120 caracteres"),
    thanks: z.string().max(160, "Até 160 caracteres"),
  }),
});

function Segmented<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-medium text-ink">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.value}
            type="button"
            role="radio"
            aria-checked={value === it.value}
            onClick={() => onChange(it.value)}
            className={cn(
              "h-9 rounded-ctl border px-3 text-[14px] transition-colors",
              value === it.value ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white text-ink hover:border-[var(--line-light-hover)]",
            )}
          >
            {it.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ColorField({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label}: seletor`} value={isHex(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-11 w-14 cursor-pointer rounded-ctl border border-[var(--line-light)] bg-white p-1" />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value.trim())} className="t-data" maxLength={7} invalid={!!error} />
      </div>
    </Field>
  );
}

export function BrandEditor() {
  const saved = useBrandStore((s) => s.brand);
  const save = useBrandStore((s) => s.save);
  const sessionBiz = useAuth((s) => s.session?.business ?? "Meu negócio");
  const [confirmReset, setConfirmReset] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Brand>({ resolver: zodResolver(schema), defaultValues: saved });
  const draft = useWatch({ control }) as Brand;
  const c = accessibleBrand(isHex(draft.primary) ? draft.primary : EVO_BRAND.primary);
  const raw = isHex(draft.primary) ? contrast(draft.primary, c.contrastText) : 0;

  const onSubmit = async (b: Brand) => {
    await new Promise((r) => setTimeout(r, 300));
    save(b);
    reset(b);
    toast.success("Marca salva", { description: "Sistema, recibos, orçamentos e site já estão com a sua cara." });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Card className="p-5 sm:p-6">
          <CardHeader title="Logo e nome" subtitle="Aparecem no menu, nos recibos, orçamentos, e-mails e no seu site." />
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <div className="flex gap-3" aria-label="Prévia do logo em fundo claro e escuro">
              <span className="flex h-20 w-20 items-center justify-center rounded-[16px] border border-[var(--line-light)] bg-white">
                <BrandLogo brand={draft} size={52} />
              </span>
              <span className="flex h-20 w-20 items-center justify-center rounded-[16px] bg-base">
                <BrandLogo brand={draft} size={52} dark />
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <LogoUpload onChange={(d) => setValue("logo", d, { shouldDirty: true })} />
              {draft.logo && (
                <Button type="button" variant="ghost" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setValue("logo", "", { shouldDirty: true })}>
                  Tirar logo
                </Button>
              )}
            </div>
          </div>
          <Field label="Nome do negócio" htmlFor="br-name" error={errors.businessName?.message} className="mt-5" hint={`Em branco, usa “${sessionBiz}”`}>
            <Input id="br-name" placeholder={sessionBiz} {...register("businessName")} invalid={!!errors.businessName} />
          </Field>
        </Card>

        <Card className="p-5 sm:p-6">
          <CardHeader title="Cores" subtitle="Escolha uma paleta pronta ou as suas cores." />
          <div className="mt-4 flex flex-wrap gap-2" role="list" aria-label="Paletas prontas">
            {PALETTES.map((p) => {
              const on = draft.primary === p.primary && draft.secondary === p.secondary;
              return (
                <button
                  key={p.name}
                  type="button"
                  role="listitem"
                  aria-pressed={on}
                  onClick={() => {
                    setValue("primary", p.primary, { shouldDirty: true, shouldValidate: true });
                    setValue("secondary", p.secondary, { shouldDirty: true, shouldValidate: true });
                  }}
                  className={cn("flex items-center gap-2 rounded-full border bg-white py-1 pl-1 pr-3 text-[13px]", on ? "border-ink" : "border-[var(--line-light)]")}
                >
                  <span className="flex">
                    <span className="h-6 w-6 rounded-full" style={{ background: p.primary }} />
                    <span className="-ml-2 h-6 w-6 rounded-full ring-2 ring-white" style={{ background: p.secondary }} />
                  </span>
                  {p.name}
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
                </button>
              );
            })}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Controller control={control} name="primary" render={({ field }) => <ColorField id="br-primary" label="Cor principal" value={field.value} onChange={field.onChange} error={errors.primary?.message} />} />
            <Controller control={control} name="secondary" render={({ field }) => <ColorField id="br-secondary" label="Cor secundária" value={field.value} onChange={field.onChange} error={errors.secondary?.message} />} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px]" aria-live="polite">
            <span className="rounded-ctl px-3 py-1.5 font-medium" style={{ background: c.brand, color: c.contrastText }}>
              Texto no botão
            </span>
            {c.adjusted ? (
              <span className="flex items-start gap-2 text-aviso-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                Essa cor fica difícil de ler (contraste {raw.toFixed(1)}:1). Ajustei um pouco o tom para {c.ratio.toFixed(1)}:1, o mínimo para todo mundo ler bem.
              </span>
            ) : (
              <span className="text-sucesso-ink">Contraste {c.ratio.toFixed(1)}:1. Leitura confortável.</span>
            )}
          </div>
        </Card>

        <Card className="space-y-5 p-5 sm:p-6">
          <CardHeader title="Jeito do sistema" />
          <Controller control={control} name="theme" render={({ field }) => <Segmented label="Tema" value={field.value} onChange={field.onChange} items={[{ value: "evo", label: "Evo" }, { value: "claro", label: "Claro" }, { value: "escuro", label: "Escuro" }]} />} />
          <Controller control={control} name="font" render={({ field }) => <Segmented label="Fonte" value={field.value} onChange={field.onChange} items={(Object.keys(FONT_LABEL) as Brand["font"][]).map((f) => ({ value: f, label: FONT_LABEL[f].label }))} />} />
          <Controller control={control} name="corners" render={({ field }) => <Segmented label="Cantos" value={field.value} onChange={field.onChange} items={[{ value: "arredondado", label: "Arredondados" }, { value: "reto", label: "Retos" }]} />} />
          <Controller control={control} name="density" render={({ field }) => <Segmented label="Densidade" value={field.value} onChange={field.onChange} items={[{ value: "confortavel", label: "Confortável" }, { value: "compacta", label: "Compacta" }]} />} />
        </Card>

        <Card className="p-5 sm:p-6">
          <CardHeader title="Dados do negócio" subtitle="Saem no rodapé dos recibos e orçamentos." />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="CPF ou CNPJ" htmlFor="br-doc" error={errors.business?.doc?.message} optional>
              <Controller
                control={control}
                name="business.doc"
                render={({ field }) => (
                  <Input id="br-doc" className="t-data" inputMode="numeric" value={field.value} onBlur={field.onBlur} invalid={!!errors.business?.doc} onChange={(e) => field.onChange(onlyDigits(e.target.value).length > 11 ? maskCNPJ(e.target.value) : maskCPF(e.target.value))} />
                )}
              />
            </Field>
            <Field label="Telefone" htmlFor="br-phone" error={errors.business?.phone?.message} optional>
              <Controller control={control} name="business.phone" render={({ field }) => <Input id="br-phone" type="tel" className="t-data" value={field.value} onBlur={field.onBlur} onChange={(e) => field.onChange(maskPhone(e.target.value))} invalid={!!errors.business?.phone} />} />
            </Field>
            <Field label="Endereço" htmlFor="br-addr" className="sm:col-span-2" optional>
              <Input id="br-addr" {...register("business.address")} />
            </Field>
            <Field label="Rodapé do recibo" htmlFor="br-foot" error={errors.business?.receiptFooter?.message}>
              <Input id="br-foot" {...register("business.receiptFooter")} />
            </Field>
            <Field label="Mensagem de agradecimento" htmlFor="br-thanks" error={errors.business?.thanks?.message}>
              <Textarea id="br-thanks" rows={2} {...register("business.thanks")} />
            </Field>
          </div>
        </Card>

        <div className="sticky bottom-3 z-10 flex flex-wrap justify-end gap-2 rounded-card border border-[var(--line-light)] bg-white/95 p-3 shadow-[var(--shadow-soft-md)] backdrop-blur">
          <Button type="button" variant="ghost" icon={<RotateCcw className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setConfirmReset(true)}>
            Restaurar padrão Evo
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
            {isDirty ? "Salvar" : "Tudo salvo"}
          </Button>
        </div>
      </form>

      <aside className="xl:sticky xl:top-4 xl:self-start" aria-label="Prévia ao vivo">
        <p className="t-h6 mb-3 text-ink">Prévia ao vivo</p>
        <BrandPreview brand={draft} fallbackName={sessionBiz} />
      </aside>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          reset(EVO_BRAND);
          useBrandStore.getState().reset();
          toast("Voltou para o padrão Evo");
        }}
        title="Voltar para o padrão Evo?"
        description="Logo, cores, fonte e dados do negócio voltam para o padrão."
        confirmLabel="Restaurar padrão"
      />
    </div>
  );
}
