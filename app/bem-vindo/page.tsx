"use client";
import { seedDeluxeDemo } from "@/lib/demoSeed";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Briefcase, Check, Hammer, Laptop, Scissors, Sparkle, Store, UtensilsCrossed, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Cube, LogoHorizontal } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { ToneProvider } from "@/components/ui/tone";
import { sessionIsValid, useAuth } from "@/lib/store/auth";
import { useProfile } from "@/lib/store/profile";
import { useUI } from "@/lib/store/ui";
import { db } from "@/lib/store/db";
import { listsApi } from "@/lib/store/lists";
import { teamApi } from "@/lib/store/team";
import { useMounted } from "@/lib/useMounted";
import { NAV } from "@/lib/nav";
import { PLANS, PLAN_LABEL, planPriceLabel } from "@/lib/plans";
import { cn, firstName } from "@/lib/format";
import {
  BUSINESS_TYPES,
  CATEGORIES_BY_TYPE,
  PAINS,
  SALES_CHANNELS,
  TEAM_SIZES,
  buildVocab,
  onboardingSchema,
  productTermFor,
  recommendPlan,
  recommendedModules,
  resolveCustomerTerm,
  type OnboardingValues,
} from "@/lib/profile";

const ICONS: Record<string, LucideIcon> = { Store, Briefcase, UtensilsCrossed, Scissors, Wrench, Hammer, Laptop, Sparkle };
const EASE = [0.16, 1, 0.3, 1] as const;

const STEPS: { title: string; sub: string; fields: FieldPath<OnboardingValues>[] }[] = [
  { title: "Vamos conhecer seu negócio?", sub: "Com o que você trabalha?", fields: ["businessType", "businessOther"] },
  { title: "Como você vende?", sub: "Pode marcar mais de um.", fields: ["salesChannels"] },
  { title: "Quantas pessoas trabalham aí?", sub: "Contando com você.", fields: ["teamSize"] },
  { title: "O que mais tira seu sono hoje?", sub: "Marque o que você quer resolver primeiro.", fields: ["pains"] },
  { title: "Montei o seu painel assim", sub: "Dá para mudar tudo depois em Configurações.", fields: [] },
];

/** Card de opção (rádio ou checkbox) com o check desenhado */
function Choice({ on, onClick, label, hint, icon, role }: { on: boolean; onClick: () => void; label: string; hint?: string; icon?: LucideIcon; role: "radio" | "checkbox" }) {
  const Icon = icon;
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.98 }}
      className={cn(
        "relative flex w-full items-center gap-3 rounded-card border bg-white p-4 text-left transition-[border-color,box-shadow] duration-200",
        on ? "border-indigo shadow-[var(--shadow-soft-md)]" : "border-[var(--line-light)] hover:border-[var(--line-light-hover)]",
      )}
    >
      {Icon && (
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-ctl transition-colors", on ? "bg-indigo text-lav-clara" : "bg-lav-clara text-indigo")}>
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="t-h6 block text-ink">{label}</span>
        {hint && <span className="block text-[13px] leading-5 text-ink-soft">{hint}</span>}
      </span>
      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center border transition-colors", role === "radio" ? "rounded-full" : "rounded-[7px]", on ? "border-indigo bg-indigo" : "border-indigo/30 bg-white")} aria-hidden>
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5">
          <motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="#EAEDFE" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: on ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.22 }} />
        </svg>
      </span>
    </motion.button>
  );
}

function Wizard() {
  const router = useRouter();
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const session = useAuth((s) => s.session);
  const profile = useProfile();
  const setUI = useUI((s) => s.set);
  const fromSignup = profile.status === "pendente";
  const redo = params.get("refazer") === "1";
  const [[step, dir], setStep] = useState<[number, number]>([0, 1]);
  const [saving, setSaving] = useState(false);

  const { control, setValue, trigger, handleSubmit, formState } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    mode: "onChange",
    defaultValues: {
      businessType: profile.businessType ?? undefined,
      businessOther: profile.businessOther ?? "",
      salesChannels: profile.salesChannels ?? [],
      teamSize: profile.teamSize ?? undefined,
      pains: profile.pains ?? [],
    },
  });
  const v = useWatch({ control }) as Partial<OnboardingValues>;
  const errors = formState.errors;

  const go = async (to: number) => {
    if (to > step) {
      const ok = await trigger(STEPS[step].fields);
      if (!ok) return;
    }
    setStep([to, to > step ? 1 : -1]);
  };

  const finish = handleSubmit(async (values) => {
    setSaving(true);
    profile.save({ ...values, businessOther: values.businessType === "outro" ? values.businessOther : "", customerTerm: profile.customerTerm });
    if (fromSignup) {
      // conta nova: dados de exemplo com a cara do negócio escolhido
      db.resetToSample(values.businessType);
      teamApi.resetToSample(values.teamSize);
      seedDeluxeDemo();
      setUI({ tourOpen: true });
    } else {
      for (const c of CATEGORIES_BY_TYPE[values.businessType]) listsApi.ensure("categories", c);
    }
    toast.success(fromSignup ? "Painel pronto. Vou te mostrar onde fica cada coisa." : "Perfil atualizado. O menu já mudou.");
    router.replace("/dashboard");
  });

  const skip = () => {
    if (fromSignup) {
      profile.skip();
      setUI({ tourOpen: true });
      router.replace("/dashboard");
    } else {
      router.replace("/configuracoes");
    }
  };

  // Enter avança (exceto dentro do campo livre, que também avança)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      if (step < STEPS.length - 1) go(step + 1);
      else finish();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const toggle = (field: "salesChannels" | "pains", id: string) => {
    const cur = (v[field] ?? []) as string[];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setValue(field, next as never, { shouldValidate: true });
  };

  const summary = useMemo(() => {
    const p = { pains: v.pains ?? [], salesChannels: v.salesChannels ?? [], teamSize: v.teamSize ?? null };
    const vocab = buildVocab(
      resolveCustomerTerm({ customerTerm: profile.customerTerm, businessType: v.businessType ?? null, businessOther: v.businessOther ?? "" }, session?.business),
      productTermFor(v.businessType ?? null),
    );
    const mods = recommendedModules(p, 6).map((m) => NAV.find((n) => n.module === m)!).filter(Boolean);
    const sug = recommendPlan(p);
    return { vocab, mods, sug, plan: PLANS.find((x) => x.id === sug.plan)! };
  }, [v, profile.customerTerm, session?.business]);

  const s = STEPS[step];
  const variants = {
    enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 48 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -48 }),
  };
  const err = (k: keyof OnboardingValues) => errors[k]?.message as string | undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-base text-lav-clara">
      <header className="mx-auto flex w-full max-w-[880px] items-center justify-between gap-4 px-4 pt-5 sm:px-6">
        <LogoHorizontal height={28} />
        <ToneProvider value="dark">
          <Button variant="ghost" size="sm" onClick={skip} className="text-lav-suave/80">
            {fromSignup && !redo ? "Pular por agora" : "Cancelar"}
          </Button>
        </ToneProvider>
      </header>

      <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col px-4 pb-8 pt-6 sm:px-6">
        <div className="flex items-center gap-3" aria-label={`Passo ${step + 1} de ${STEPS.length}`}>
          <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
            {STEPS.map((_, i) => (
              <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                <motion.span className="block h-full rounded-full bg-lav-deco" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: reduce ? 0 : 0.4, ease: EASE }} />
              </span>
            ))}
          </div>
          <span className="t-data text-[13px] text-lav-suave">
            {step + 1}/{STEPS.length}
          </span>
        </div>

        <ToneProvider value="light">
          <div className="relative mt-6 flex-1 overflow-hidden rounded-panel bg-lav-clara p-5 text-ink shadow-[var(--shadow-lg)] sm:p-8">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.section key={step} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: reduce ? 0.12 : 0.32, ease: EASE }} aria-labelledby="wiz-title">
                {step === 0 && session && <p className="t-caption text-ink-soft">Oi, {firstName(session.name)}. Leva 1 minuto.</p>}
                <h1 id="wiz-title" className="t-h3 mt-1 text-ink [text-wrap:balance]">
                  {s.title}
                </h1>
                <p className="mt-1 text-ink-soft">{s.sub}</p>

                <div className="mt-6">
                  {step === 0 && (
                    <>
                      <div role="radiogroup" aria-label="Tipo de trabalho" className="grid gap-3 sm:grid-cols-2">
                        {BUSINESS_TYPES.map((b) => (
                          <Choice key={b.id} role="radio" on={v.businessType === b.id} onClick={() => setValue("businessType", b.id, { shouldValidate: true })} label={b.label} icon={ICONS[b.icon]} />
                        ))}
                      </div>
                      <AnimatePresence initial={false}>
                        {v.businessType === "outro" && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                            <label htmlFor="wiz-other" className="mt-4 block text-[14px] font-medium text-ink">
                              Conta em poucas palavras
                            </label>
                            <Input
                              id="wiz-other"
                              className="mt-1.5"
                              placeholder="Ex.: aulas de violão, pet shop, gráfica"
                              maxLength={60}
                              value={v.businessOther ?? ""}
                              invalid={!!err("businessOther")}
                              onChange={(e) => setValue("businessOther", e.target.value, { shouldValidate: true })}
                              autoFocus
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                  {step === 1 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {SALES_CHANNELS.map((c) => (
                        <Choice key={c.id} role="checkbox" on={!!v.salesChannels?.includes(c.id)} onClick={() => toggle("salesChannels", c.id)} label={c.label} hint={c.hint} />
                      ))}
                    </div>
                  )}
                  {step === 2 && (
                    <div role="radiogroup" aria-label="Tamanho do time" className="grid gap-3 sm:grid-cols-3">
                      {TEAM_SIZES.map((t) => (
                        <Choice key={t.id} role="radio" on={v.teamSize === t.id} onClick={() => setValue("teamSize", t.id, { shouldValidate: true })} label={t.label} hint={t.hint} />
                      ))}
                    </div>
                  )}
                  {step === 3 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {PAINS.map((p) => (
                        <Choice key={p.id} role="checkbox" on={!!v.pains?.includes(p.id)} onClick={() => toggle("pains", p.id)} label={p.label} />
                      ))}
                    </div>
                  )}
                  {step === 4 && (
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                      <div>
                        <p className="t-caption text-ink-soft">Módulos na frente do menu</p>
                        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                          {summary.mods.map((n, i) => (
                            <motion.li
                              key={n.module}
                              initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: reduce ? 0 : 0.06 * i }}
                              className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line-light)] bg-white px-3 py-2.5"
                            >
                              <n.icon className="h-[18px] w-[18px] text-indigo" strokeWidth={1.75} aria-hidden />
                              <span className="text-[14px] text-ink">{summary.vocab.navLabel(n.label)}</span>
                            </motion.li>
                          ))}
                        </ul>
                        <p className="mt-4 text-[14px] leading-[22px] text-ink-soft">
                          Vou chamar quem compra de você de <span className="font-medium text-ink">{summary.vocab.customers}</span> e o que você vende de{" "}
                          <span className="font-medium text-ink">{summary.vocab.products}</span>.
                        </p>
                      </div>
                      <div className="rounded-card bg-[linear-gradient(180deg,#1B1E4A_0%,#12143A_100%)] p-5 text-lav-clara">
                        <p className="t-caption text-lav-suave">Plano sugerido</p>
                        <p className="t-h4 mt-1">{PLAN_LABEL[summary.sug.plan]}</p>
                        <p className="t-data mt-1 text-lav-deco">{planPriceLabel(summary.plan)}</p>
                        <p className="mt-3 text-[14px] leading-[22px] text-lav-suave">{summary.sug.reason}</p>
                        <p className="t-caption mt-3 text-lav-suave/70">{fromSignup ? "No teste grátis tudo fica liberado por 14 dias." : "Veja a comparação completa em Planos."}</p>
                      </div>
                    </div>
                  )}
                </div>

                {(() => {
                  const e = s.fields.map((f) => err(f as keyof OnboardingValues)).find(Boolean);
                  return e ? (
                    <p role="alert" className="t-caption mt-3 text-erro-ink">
                      {e}
                    </p>
                  ) : null;
                })()}
              </motion.section>
            </AnimatePresence>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <ToneProvider value="dark">
              <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0} icon={<ArrowLeft className="h-4 w-4" strokeWidth={1.75} />}>
                Voltar
              </Button>
              {step < STEPS.length - 1 ? (
                <Button variant="primary" size="lg" onClick={() => go(step + 1)}>
                  Continuar <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </Button>
              ) : (
                <Button variant="primary" size="lg" onClick={() => finish()} loading={saving} icon={<Check className="h-4 w-4" strokeWidth={2.25} />}>
                  Ir para o meu painel
                </Button>
              )}
            </ToneProvider>
          </div>
          <p className="t-caption mt-4 text-center text-lav-suave/60">Só perguntamos o necessário para ajustar o sistema. Nada de documento ou dado pessoal aqui.</p>
        </ToneProvider>
      </main>
    </div>
  );
}

export default function WelcomePage() {
  const mounted = useMounted();
  const router = useRouter();
  const session = useAuth((s) => s.session);
  const valid = mounted && sessionIsValid(session);
  useEffect(() => {
    if (mounted && !sessionIsValid(session)) router.replace("/login");
  }, [mounted, session, router]);
  useEffect(() => {
    document.title = "Bem-vindo · Evo";
  }, []);
  if (!valid) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-base" role="status" aria-label="Carregando">
        <Cube size={44} className="animate-pulse" />
      </div>
    );
  }
  return (
    <Suspense>
      <Wizard />
    </Suspense>
  );
}
