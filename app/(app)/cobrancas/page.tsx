"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, MessageCircle, Pause, Play, Plus, RotateCw, Send } from "lucide-react";
import { STATUS_LABEL, chargeStatus, receivables, useCharges, type Charge, type ChargeStatus } from "@/lib/store/charges";
import { KIND_LABEL, remindersApi, useReminders } from "@/lib/store/reminders";
import { TEMPLATE_VARS, fillTemplate, type ReminderKind } from "@/lib/domain/reminders";
import { useCustomers } from "@/lib/store/customers";
import { useDB } from "@/lib/store/db";
import { useQueryParam } from "@/lib/useQuery";
import { MONTHS, dateBR, dateTimeBR, money, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, SectionTag, Tabs, useSimulatedLoading } from "@/components/ui/primitives";
import { FilterChips, SearchInput, TableShell, Th, matches, tdClass, trClass } from "@/components/ui/Table";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";
import { ChargeBadge, ChargeDetail, ChargeModal } from "@/components/features/charges/ChargeParts";
import { METHOD_LABEL } from "@/lib/store/charges";

function ChargesList({ onOpen }: { onOpen: (c: Charge) => void }) {
  const charges = useCharges((s) => s.charges);
  const customers = useCustomers();
  const [q, setQ] = useState("");
  const [f, setF] = useState<ChargeStatus | "todas">("todas");
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Cliente removido";
  const counts = useMemo(() => {
    const r: Record<string, number> = { todas: charges.length };
    for (const c of charges) r[chargeStatus(c)] = (r[chargeStatus(c)] ?? 0) + 1;
    return r;
  }, [charges]);
  const rows = charges.filter((c) => (f === "todas" || chargeStatus(c) === f) && matches(q, name(c.customerId), c.description, String(c.code)));
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 p-5">
        <FilterChips
          value={f}
          onChange={setF}
          label="Filtrar por status"
          items={(["todas", "pendente", "vencida", "paga", "cancelada"] as const).map((s) => ({ value: s, label: s === "todas" ? "Todas" : STATUS_LABEL[s], count: counts[s] ?? 0 }))}
        />
        <SearchInput id="ch-busca" value={q} onChange={setQ} placeholder="Buscar cliente ou nº" className="ml-auto w-full sm:w-64" />
      </div>
      {rows.length === 0 ? (
        <EmptyState illustration="receipt" title={charges.length ? "Nada com esse filtro" : "Nenhuma cobrança ainda"} description={charges.length ? undefined : "Em Vendas, use “Cobrar” numa venda a receber. Ou crie uma avulsa aqui."} className="py-10" />
      ) : (
        <TableShell minWidth={720}>
          <thead>
            <tr>
              <Th className="pl-5">Nº</Th>
              <Th>Cliente</Th>
              <Th>Forma</Th>
              <Th>Vencimento</Th>
              <Th>Status</Th>
              <Th align="right" className="pr-5">
                Valor
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className={cn(trClass, "cursor-pointer")} onClick={() => onOpen(c)}>
                <td className={cn(tdClass, "t-data pl-5")}>
                  <button className="underline-offset-2 hover:underline" onClick={() => onOpen(c)} aria-label={`Abrir cobrança ${c.code}`}>
                    #{c.code}
                  </button>
                </td>
                <td className={tdClass}>
                  <span className="block text-ink">{name(c.customerId)}</span>
                  <span className="t-caption text-ink-soft">{c.description}</span>
                </td>
                <td className={tdClass}>{METHOD_LABEL[c.method]}</td>
                <td className={cn(tdClass, "t-data text-[13px]")}>{dateBR(c.dueDate)}</td>
                <td className={tdClass}>
                  <ChargeBadge charge={c} />
                </td>
                <td className={cn(tdClass, "t-data pr-5 text-right font-medium")}>{money(c.amount)}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </Card>
  );
}

function Receivables({ onOpen }: { onOpen: (id: string) => void }) {
  const charges = useCharges((s) => s.charges);
  const sales = useDB((s) => s.sales);
  const customers = useCustomers();
  const list = useMemo(() => receivables(charges, sales), [charges, sales]);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState<number | null>(null);
  const overdue = list.filter((r) => r.overdue);
  const first = new Date(ym.y, ym.m, 1);
  const daysIn = new Date(ym.y, ym.m + 1, 0).getDate();
  const byDay = new Map<number, typeof list>();
  for (const r of list) {
    const d = new Date(r.dueDate);
    if (d.getFullYear() === ym.y && d.getMonth() === ym.m) byDay.set(d.getDate(), [...(byDay.get(d.getDate()) ?? []), r]);
  }
  const shown = day ? (byDay.get(day) ?? []) : list.filter((r) => new Date(r.dueDate).getMonth() === ym.m && new Date(r.dueDate).getFullYear() === ym.y);
  const move = (d: number) => {
    setDay(null);
    setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  };
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Cliente";

  return (
    <div className="space-y-5">
      {overdue.length > 0 && (
        <Callout tone="erro" title={`${overdue.length} ${overdue.length === 1 ? "conta vencida" : "contas vencidas"}: ${money(overdue.reduce((a, r) => a + r.amount, 0))}.`}>
          Os lembretes de WhatsApp já estão cuidando disso. Se quiser, abra a cobrança e mande o link de novo.
        </Callout>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <Button size="sm" variant="ghost" aria-label="Mês anterior" icon={<ChevronLeft className="h-4 w-4" strokeWidth={1.75} />} onClick={() => move(-1)} />
            <p className="t-h6 text-ink" aria-live="polite">
              {MONTHS[ym.m]} {ym.y}
            </p>
            <Button size="sm" variant="ghost" aria-label="Próximo mês" icon={<ChevronRight className="h-4 w-4" strokeWidth={1.75} />} onClick={() => move(1)} />
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[12px] text-ink-soft" aria-hidden>
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label="Calendário de recebimentos">
            {Array.from({ length: first.getDay() }, (_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: daysIn }, (_, i) => {
              const d = i + 1;
              const items = byDay.get(d) ?? [];
              const total = items.reduce((a, r) => a + r.amount, 0);
              const late = items.some((r) => r.overdue);
              const today = d === now.getDate() && ym.m === now.getMonth() && ym.y === now.getFullYear();
              return (
                <button
                  key={d}
                  role="gridcell"
                  aria-selected={day === d}
                  aria-label={`${d} de ${MONTHS[ym.m]}${items.length ? `: ${items.length} a receber, ${money(total)}` : ""}`}
                  onClick={() => setDay(day === d ? null : d)}
                  className={cn(
                    "flex min-h-[54px] flex-col items-start rounded-[10px] border p-1.5 text-left text-[12px] transition-colors",
                    day === d ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white hover:border-[var(--line-light-hover)]",
                    today && day !== d && "ring-2 ring-indigo/40",
                  )}
                >
                  <span className="t-data">{d}</span>
                  {items.length > 0 && <span className={cn("t-data mt-auto truncate text-[10px] font-medium", day === d ? "text-lav-clara" : late ? "text-erro-ink" : "text-sucesso-ink")}>{money(total).replace("R$", "").trim()}</span>}
                </button>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={day ? `Dia ${day}` : `A receber em ${MONTHS[ym.m]}`} subtitle={money(shown.reduce((a, r) => a + r.amount, 0))} />
          {shown.length === 0 ? (
            <p className="mt-4 text-[14px] text-ink-soft">Nada para receber {day ? "nesse dia" : "nesse mês"}.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line-light)]">
              {shown.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ink">{name(r.customerId)}</span>
                    <span className="t-caption text-ink-soft">
                      {r.label} · {dateBR(r.dueDate)}
                    </span>
                  </span>
                  {r.overdue && <Badge tone="erro">Vencida</Badge>}
                  <span className="t-data text-[14px]">{money(r.amount)}</span>
                  {r.chargeId && (
                    <Button size="sm" variant="ghost" onClick={() => onOpen(r.chargeId!)}>
                      Abrir
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function WhatsPreview({ text }: { text: string }) {
  return (
    <div className="rounded-[16px] bg-[#E9E2D8] p-4" aria-label="Prévia da mensagem no WhatsApp">
      <div className="ml-auto max-w-[88%] rounded-[10px] rounded-tr-none bg-[#D9FDD3] px-3 py-2 text-[14px] leading-5 text-[#111b21] shadow-sm">
        <p className="whitespace-pre-wrap">{text}</p>
        <p className="mt-1 text-right text-[11px] text-[#667781]">09:00 ✓✓</p>
      </div>
    </div>
  );
}

function Reminders() {
  const rules = useReminders((s) => s.rules);
  const templates = useReminders((s) => s.templates);
  const queue = useReminders((s) => s.queue);
  const paused = useReminders((s) => s.paused);
  const charges = useCharges((s) => s.charges);
  const customers = useCustomers();
  const [kind, setKind] = useState<ReminderKind>("antes");
  const sample = { cliente: "Marina", valor: money(180), vencimento: dateBR(new Date().toISOString()), link: "https://pagar.exemplo/abc" };
  useEffect(() => {
    remindersApi.sync(charges, customers);
  }, [charges, customers, rules, templates, paused]);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Cliente";
  const withCharges = [...new Set(charges.filter((c) => c.status === "pendente").map((c) => c.customerId))];
  const tone = { agendado: "info", enviado: "sucesso", falhou: "erro", cancelado: "neutral" } as const;

  return (
    <div className="space-y-5">
      <Callout tone="info" title="Nenhuma mensagem sai de verdade nesta versão.">
        A fila simula o envio. Em produção, o envio é feito pela API oficial do WhatsApp Business, no número do seu negócio.
      </Callout>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="space-y-4 p-5 sm:p-6">
          <CardHeader title="Quando avisar" />
          <label className="flex items-center gap-3 text-[15px] text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={rules.enabled} onChange={(e) => remindersApi.setRules({ enabled: e.target.checked })} />
            Lembretes automáticos ligados
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Dias antes" htmlFor="rm-b">
              <Input id="rm-b" type="number" min={0} max={30} className="t-data" value={rules.daysBefore} onChange={(e) => remindersApi.setRules({ daysBefore: Math.max(0, Number(e.target.value)) })} />
            </Field>
            <Field label="Dias depois" htmlFor="rm-a">
              <Input id="rm-a" type="number" min={0} max={30} className="t-data" value={rules.daysAfter} onChange={(e) => remindersApi.setRules({ daysAfter: Math.max(0, Number(e.target.value)) })} />
            </Field>
            <Field label="Horário" htmlFor="rm-t">
              <Input id="rm-t" type="time" className="t-data" value={rules.sendAt} onChange={(e) => remindersApi.setRules({ sendAt: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center gap-3 text-[15px] text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={rules.onDueDate} onChange={(e) => remindersApi.setRules({ onDueDate: e.target.checked })} />
            Avisar também no dia do vencimento
          </label>
          {withCharges.length > 0 && (
            <div>
              <p className="mb-2 text-[14px] font-medium text-ink">Pausar por cliente</p>
              <ul className="flex flex-wrap gap-2">
                {withCharges.map((id) => {
                  const off = paused.includes(id);
                  return (
                    <li key={id}>
                      <Button size="sm" variant={off ? "secondary" : "ghost"} aria-pressed={off} icon={off ? <Play className="h-3.5 w-3.5" strokeWidth={1.75} /> : <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />} onClick={() => remindersApi.togglePause(id)}>
                        {name(id).split(" ")[0]} {off ? "(pausado)" : ""}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Card>
        <Card className="space-y-4 p-5 sm:p-6">
          <CardHeader title="Mensagens" subtitle={`Variáveis: ${TEMPLATE_VARS.join(" ")}`} />
          <Tabs id="rm-kind" value={kind} onChange={setKind} items={(Object.keys(KIND_LABEL) as ReminderKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
          <Field label={`Modelo: ${KIND_LABEL[kind].toLowerCase()}`} htmlFor="rm-tpl">
            <Textarea id="rm-tpl" rows={4} value={templates[kind]} onChange={(e) => remindersApi.setTemplate(kind, e.target.value)} />
          </Field>
          <WhatsPreview text={fillTemplate(templates[kind], sample)} />
        </Card>
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <CardHeader icon={<MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Fila de envios" subtitle={`${queue.filter((q) => q.status === "agendado").length} agendados`} />
          <Button
            size="sm"
            variant="secondary"
            icon={<Send className="h-4 w-4" strokeWidth={1.75} />}
            onClick={async () => {
              const n = await remindersApi.process(new Date(Date.now() + 7 * 86400000));
              toast(n ? `${n} lembretes processados (simulação)` : "Nada para enviar agora");
            }}
          >
            Simular próximos 7 dias
          </Button>
        </div>
        {queue.length === 0 ? (
          <EmptyState illustration="receipt" title="Fila vazia" description="Quando houver cobrança pendente, os lembretes aparecem aqui." className="py-8" />
        ) : (
          <TableShell minWidth={640}>
            <thead>
              <tr>
                <Th className="pl-5">Quando</Th>
                <Th>Cliente</Th>
                <Th>Tipo</Th>
                <Th>Status</Th>
                <Th className="pr-5">
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {queue.slice(0, 40).map((q) => (
                <tr key={q.id} className={trClass}>
                  <td className={cn(tdClass, "t-data pl-5 text-[13px]")}>{dateTimeBR(q.sentAt ?? q.scheduledFor)}</td>
                  <td className={tdClass}>
                    <span className="block text-ink">{name(q.customerId)}</span>
                    <span className="t-caption block max-w-[320px] truncate text-ink-soft" title={q.text}>
                      {q.text}
                    </span>
                  </td>
                  <td className={tdClass}>{KIND_LABEL[q.kind]}</td>
                  <td className={tdClass}>
                    <Badge tone={tone[q.status]}>{q.status === "falhou" ? "Falhou" : q.status === "enviado" ? "Enviado" : q.status === "agendado" ? "Agendado" : "Cancelado"}</Badge>
                  </td>
                  <td className={cn(tdClass, "pr-5 text-right")}>
                    {q.status === "falhou" && (
                      <Button size="sm" variant="ghost" icon={<RotateCw className="h-4 w-4" strokeWidth={1.75} />} onClick={() => remindersApi.retry(q.id)}>
                        Tentar de novo
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </Card>
    </div>
  );
}

function ChargesInner() {
  const [aba] = useQueryParam("aba");
  const [tab, setTab] = useState<"lista" | "receber" | "lembretes">(aba === "receber" ? "receber" : aba === "lembretes" ? "lembretes" : "lista");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const charges = useCharges((s) => s.charges);
  const opened = charges.find((c) => c.id === openId);
  const pend = charges.filter((c) => c.status === "pendente");
  const late = pend.filter((c) => chargeStatus(c) === "vencida");
  const paidMonth = charges.filter((c) => c.status === "paga" && c.paidAt && new Date(c.paidAt).getMonth() === new Date().getMonth());
  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Financeiro</SectionTag>}
        first="Cobranças."
        second="Pix, boleto e cartão, com baixa automática."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={() => setCreating(true)}>
            Nova cobrança
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { l: "Em aberto", v: pend.reduce((a, c) => a + c.amount, 0), s: `${pend.length} cobranças` },
          { l: "Vencidas", v: late.reduce((a, c) => a + c.amount, 0), s: `${late.length} cobranças`, bad: late.length > 0 },
          { l: "Recebido no mês", v: paidMonth.reduce((a, c) => a + c.amount, 0), s: `${paidMonth.length} pagas` },
        ].map((k) => (
          <Card key={k.l} className="p-5">
            <p className="text-[14px] text-ink-soft">{k.l}</p>
            <p className={cn("t-kpi mt-1", k.bad && "text-erro-ink")}>{money(k.v)}</p>
            <p className="t-caption text-ink-soft">{k.s}</p>
          </Card>
        ))}
      </div>
      <Tabs
        id="ch-tab"
        value={tab}
        onChange={setTab}
        items={[
          { value: "lista", label: "Cobranças" },
          { value: "receber", label: "A receber" },
          { value: "lembretes", label: "Lembretes no WhatsApp" },
        ]}
      />
      {tab === "lista" && <ChargesList onOpen={(c) => setOpenId(c.id)} />}
      {tab === "receber" && <Receivables onOpen={setOpenId} />}
      {tab === "lembretes" && (
        <FeaturePreview feature="lembretes-whatsapp">
          <Reminders />
        </FeaturePreview>
      )}
      <p className="t-caption text-ink-soft">O dinheiro vai direto para a sua conta. A Evo não recebe nem repassa valores.</p>
      <ChargeModal open={creating} onClose={() => setCreating(false)} />
      {opened && <ChargeDetail charge={opened} onClose={() => setOpenId(null)} />}
    </div>
  );
}

export default function ChargesPage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton />;
  return (
    <FeaturePreview feature="cobranca">
      <Suspense fallback={<PageSkeleton />}>
        <ChargesInner />
      </Suspense>
    </FeaturePreview>
  );
}
