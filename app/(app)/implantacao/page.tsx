"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, Check, ChevronRight, MessageCircle } from "lucide-react";
import { supportApi, useSupport, type DeployStep } from "@/lib/store/support";
import { EVO_BRAND, useBrandStore } from "@/lib/store/brand";
import { useTeam } from "@/lib/store/team";
import { useCharges } from "@/lib/store/charges";
import { useSite } from "@/lib/store/site";
import { useDB } from "@/lib/store/db";
import { useAuth } from "@/lib/store/auth";
import { evoWhatsApp, EVO_CONTACT } from "@/lib/plans";
import { isBusinessDay } from "@/lib/domain/support";
import { cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, PageHeader, PageSkeleton, ProgressBar, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";

const STEPS: { id: DeployStep; title: string; desc: string; href: string; cta: string }[] = [
  { id: "dados", title: "Dados do negócio", desc: "CPF/CNPJ, endereço e telefone para os recibos.", href: "/perfil?aba=personalizacao", cta: "Preencher" },
  { id: "planilha", title: "Produtos e clientes", desc: "Importe pela planilha ou cadastre os principais.", href: "/produtos", cta: "Importar" },
  { id: "equipe", title: "Equipe e acessos", desc: "Cada funcionário com o próprio login e permissões.", href: "/equipe?aba=acessos", cta: "Configurar" },
  { id: "marca", title: "Sua marca", desc: "Logo e cores no sistema, recibos e site.", href: "/perfil?aba=personalizacao", cta: "Personalizar" },
  { id: "cobranca", title: "Cobrança", desc: "Conecte a conta do gateway para Pix e boleto.", href: "/configuracoes?aba=cobranca", cta: "Conectar" },
  { id: "site", title: "Seu site", desc: "Escolha o modelo e chame a Evo no WhatsApp.", href: "/site", cta: "Montar site" },
  { id: "treinamento", title: "Treinamento de 1h", desc: "Uma chamada com a Evo para tirar todas as dúvidas.", href: "#treinamento", cta: "Agendar" },
];
const SLOTS = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"];

function useAutoDone(): Record<DeployStep, boolean> {
  const brand = useBrandStore((s) => s.brand);
  const creds = useTeam((s) => Object.keys(s.credentials).length);
  const connected = useCharges((s) => s.gateway.connected);
  const published = useSite((s) => !!s.requestedAt);
  const products = useDB((s) => s.products.length);
  const training = useSupport((s) => !!s.training);
  return { dados: !!brand.business.doc && !!brand.business.phone, planilha: products >= 10, equipe: creds > 0, marca: !!brand.logo || brand.primary.toLowerCase() !== EVO_BRAND.primary, cobranca: connected, site: published, treinamento: training };
}

function Training() {
  const training = useSupport((s) => s.training);
  const session = useAuth((s) => s.session);
  const days = useMemo(() => {
    const out: Date[] = [];
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    while (out.length < 10) {
      d.setDate(d.getDate() + 1);
      if (isBusinessDay(d)) out.push(new Date(d));
    }
    return out;
  }, []);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<string | null>(null);
  const label = (d: Date) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
  const msg = slot ? `Oi, Evo! Sou ${session?.name ?? ""} da ${session?.business ?? ""} (plano Deluxe). Quero confirmar o treinamento de 1h em ${days[day].toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })} às ${slot}.` : "";
  return (
    <Card id="treinamento" className="scroll-mt-4 p-5 sm:p-6">
      <CardHeader icon={<CalendarCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Agendar treinamento de 1h" subtitle="Escolha o dia e o horário. A confirmação é pelo WhatsApp da Evo." />
      {training && (
        <p className="mt-4 rounded-ctl bg-[#ECFBF4] px-4 py-3 text-[14px] text-ink">
          Pedido enviado para <strong>{new Date(training.date).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}</strong> às <strong>{training.time}</strong>. A Evo confirma pelo WhatsApp.
        </p>
      )}
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Dia do treinamento">
        {days.map((d, i) => (
          <button key={i} type="button" role="radio" aria-checked={day === i} onClick={() => setDay(i)} className={cn("min-w-[88px] shrink-0 rounded-ctl border px-3 py-2 text-[13px] capitalize", day === i ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white text-ink")}>
            {label(d)}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Horário do treinamento">
        {SLOTS.map((s, i) => {
          const busy = (day + i) % 4 === 0; // agenda mock: alguns horários ocupados
          return (
            <button key={s} type="button" role="radio" aria-checked={slot === s} disabled={busy} onClick={() => setSlot(s)} className={cn("t-data h-10 rounded-ctl border px-4 text-[14px]", slot === s ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white text-ink", busy && "cursor-not-allowed line-through opacity-40")}>
              {s}
              {busy && <span className="sr-only"> (ocupado)</span>}
            </button>
          );
        })}
      </div>
      <Button
        className="mt-4"
        variant="primary"
        disabled={!slot}
        icon={<MessageCircle className="h-4 w-4" strokeWidth={1.75} />}
        href={slot ? evoWhatsApp(msg) : undefined}
        external
        onClick={() => {
          if (!slot) return;
          supportApi.scheduleTraining(days[day].toISOString(), slot);
          toast.success("Abrimos o WhatsApp com a mensagem pronta", { description: `Número da Evo: ${EVO_CONTACT.whatsappLabel}` });
        }}
      >
        Confirmar pelo WhatsApp
      </Button>
    </Card>
  );
}

function DeployInner() {
  const auto = useAutoDone();
  const manual = useSupport((s) => s.manualDone);
  const done = (id: DeployStep) => auto[id] || manual.includes(id);
  const n = STEPS.filter((s) => done(s.id)).length;
  return (
    <div className="space-y-5">
      <PageHeader tag={<SectionTag>Minha empresa</SectionTag>} first="Implantação." second="O caminho para deixar tudo rodando, com a Evo do seu lado." />
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="t-h6 text-ink">{n === STEPS.length ? "Tudo pronto. Agora é só vender!" : `${n} de ${STEPS.length} passos feitos`}</p>
          <span className="t-data text-[14px] text-ink-soft">{Math.round((n / STEPS.length) * 100)}%</span>
        </div>
        <div role="progressbar" aria-label="Progresso da implantação" aria-valuenow={n} aria-valuemin={0} aria-valuemax={STEPS.length}>
          <ProgressBar value={n} max={STEPS.length} className="mt-3" />
        </div>
        <ol className="mt-5 divide-y divide-[var(--line-light)]">
          {STEPS.map((s, i) => {
            const ok = done(s.id);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <button
                  type="button"
                  onClick={() => !auto[s.id] && supportApi.toggleStep(s.id)}
                  aria-pressed={ok}
                  aria-label={`${s.title}: ${ok ? "feito" : "marcar como feito"}`}
                  disabled={auto[s.id]}
                  className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[13px]", ok ? "border-sucesso bg-sucesso text-white" : "border-[var(--line-light-hover)] text-ink-soft")}
                >
                  {ok ? <Check className="h-4 w-4" strokeWidth={2.5} /> : i + 1}
                </button>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[15px]", ok ? "text-ink-soft line-through" : "text-ink")}>{s.title}</span>
                  <span className="t-caption text-ink-soft">{s.desc}</span>
                </span>
                {!ok && (
                  <Button size="sm" variant="secondary" href={s.href} icon={<ChevronRight className="h-4 w-4" strokeWidth={1.75} />}>
                    {s.cta}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
      <Training />
    </div>
  );
}

export default function DeployPage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton />;
  return (
    <FeaturePreview feature="implantacao">
      <DeployInner />
    </FeaturePreview>
  );
}
