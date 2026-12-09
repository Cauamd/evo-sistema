"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BellRing, CalendarDays, Eye, EyeOff, FileText, HandCoins, List, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PROFILE_LABEL } from "@/lib/permissions";
import { isLocked } from "@/lib/auth/password";
import { PaymentError, teamApi, useAdjustments, useEmployees, useTeam, useTeamPayments, type PaymentStatus, type TeamPayment } from "@/lib/store/team";
import { useSales } from "@/lib/store/sales";
import { useHasModule } from "@/lib/store/ui";
import { commissionFor, maskCPFView, maskPixView, paymentReminders, periodLabel, periodOf, sellerSales, type Employee } from "@/lib/domain/payroll";
import { getPaymentProvider } from "@/lib/payments/provider";
import { useQueryParam } from "@/lib/useQuery";
import { dateBR, firstName, money, cn, relativeDays } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Avatar, Badge, Callout, Card, ConfirmDialog, EmptyState, PageHeader, PageSkeleton, SectionTag, Tabs, useSimulatedLoading } from "@/components/ui/primitives";
import { FilterChips } from "@/components/ui/Table";
import { LevelGate } from "@/components/layout/LockedModuleModal";
import { EmployeeForm } from "@/components/features/team/EmployeeForm";
import { ApprovalModal } from "@/components/features/team/ApprovalModal";
import { AccessTab, AuditTab } from "@/components/features/team/AccessTab";

const STATUS_LABEL: Record<PaymentStatus, string> = {
  agendado: "Agendado",
  "aguardando-aprovacao": "Aguardando aprovação",
  pago: "Pago",
  falhou: "Falhou",
  cancelado: "Cancelado",
};
const STATUS_TONE: Record<PaymentStatus, "info" | "aviso" | "sucesso" | "erro" | "neutral"> = {
  agendado: "info",
  "aguardando-aprovacao": "aviso",
  pago: "sucesso",
  falhou: "erro",
  cancelado: "neutral",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const PAY_TYPE: Record<Employee["payType"], string> = { mensal: "Fixo mensal", diaria: "Diária", comissao: "Comissão" };

/* ───────────── Preparar pagamento ───────────── */
function PrepareModal({ open, onClose, employeeId, period }: { open: boolean; onClose: () => void; employeeId?: string; period?: string }) {
  const employees = useEmployees().filter((e) => e.active);
  const [eid, setEid] = useState(employeeId ?? employees[0]?.id ?? "");
  const [per, setPer] = useState(period ?? periodOf(new Date()));
  const [days, setDays] = useState(22);
  const [error, setError] = useState("");
  const e = employees.find((x) => x.id === eid);
  // recalcula a cada render: depende de vendas e vales que podem mudar
  let b = null;
  try {
    b = e ? teamApi.preview(e.id, per, days) : null;
  } catch {
    b = null;
  }
  const save = () => {
    try {
      const p = teamApi.prepare(eid, per, e?.payType === "diaria" ? days : undefined);
      toast.success(`Pagamento de ${firstName(p.employeeName)} na agenda`, { description: `${money(p.total)} para ${dateBR(p.dueDate)}` });
      onClose();
    } catch (err) {
      setError(err instanceof PaymentError ? err.message : "Não deu para agendar.");
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Preparar pagamento"
      description="Eu somo salário ou diárias, comissão do mês e tiro vales e descontos em aberto."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!b}>
            Colocar na agenda
          </Button>
        </>
      }
    >
      {employees.length === 0 ? (
        <p className="text-[14px] text-ink-soft">Cadastre um funcionário ativo primeiro.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Funcionário" htmlFor="pp-emp">
              <Select id="pp-emp" value={eid} onChange={(ev) => setEid(ev.target.value)} data-autofocus>
                {employees.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mês de referência" htmlFor="pp-period">
              <Input id="pp-period" type="month" className="t-data" value={per} onChange={(ev) => setPer(ev.target.value)} />
            </Field>
            {e?.payType === "diaria" && (
              <Field label="Dias trabalhados" htmlFor="pp-days" hint={`${money(e.amount)} por dia`}>
                <Input id="pp-days" type="number" min={0} max={31} step={1} className="t-data" value={days} onChange={(ev) => setDays(Number(ev.target.value))} />
              </Field>
            )}
          </div>
          {b && (
            <dl className="divide-y divide-[var(--line-light)] rounded-[14px] border border-[var(--line-light)] bg-white text-[14px]">
              {[
                [e?.payType === "diaria" ? `Diárias (${b.days ?? 0})` : e?.payType === "mensal" ? "Salário" : "Base", b.base, 1],
                [`Comissão (${e?.commissionPct ?? 0}% de ${money(b.salesTotal)})`, b.commission, 1],
                ["Vales em aberto", b.advances, -1],
                ["Descontos", b.discounts, -1],
              ].map(([k, v, sign]) => (
                <div key={k as string} className="flex justify-between gap-3 px-4 py-2.5">
                  <dt className="text-ink-soft">{k}</dt>
                  <dd className={cn("t-data", (sign as number) < 0 && (v as number) > 0 ? "text-erro-ink" : "text-ink")}>
                    {(sign as number) < 0 && (v as number) > 0 ? "−" : ""}
                    {money(v as number)}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 bg-lav-clara/60 px-4 py-3">
                <dt className="font-medium text-ink">A pagar</dt>
                <dd className="t-data text-[18px] text-ink">{money(b.total)}</dd>
              </div>
            </dl>
          )}
          {error && (
            <p role="alert" className="t-caption animate-shake text-erro-ink">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ───────────── Calendário do mês ───────────── */
function MonthCalendar({ payments }: { payments: TeamPayment[] }) {
  const now = new Date();
  const [cursor, setCursor] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const byDay = (d: number) => payments.filter((p) => {
    const x = new Date(p.dueDate);
    return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d && p.status !== "cancelado";
  });
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <Button size="sm" variant="ghost" onClick={() => setCursor(new Date(y, m - 1, 1))} aria-label="Mês anterior">
          ‹
        </Button>
        <p className="t-h6 capitalize text-ink">{cursor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p>
        <Button size="sm" variant="ghost" onClick={() => setCursor(new Date(y, m + 1, 1))} aria-label="Próximo mês">
          ›
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] text-ink-soft" aria-hidden>
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const ps = byDay(d);
          const today = d === now.getDate() && m === now.getMonth() && y === now.getFullYear();
          return (
            <div key={i} className={cn("min-h-[64px] rounded-[10px] border p-1.5 text-left", today ? "border-indigo" : "border-[var(--line-light)]", ps.length ? "bg-white" : "bg-white/50")}>
              <span className={cn("t-data text-[12px]", today ? "font-semibold text-indigo" : "text-ink-soft")}>{d}</span>
              {ps.map((p) => (
                <span key={p.id} className="mt-0.5 block truncate rounded-[6px] px-1 text-[11px] leading-4" title={`${p.employeeName} · ${money(p.total)} · ${STATUS_LABEL[p.status]}`}>
                  <Badge tone={STATUS_TONE[p.status]} className="max-w-full truncate px-1 text-[10px]">
                    {firstName(p.employeeName)}
                  </Badge>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── Agenda ───────────── */
function Agenda({ onPrepare, onApprove }: { onPrepare: () => void; onApprove: (p: TeamPayment) => void }) {
  const payments = useTeamPayments();
  const advanced = useHasModule("equipe", "avancado");
  const [view, setView] = useState<"lista" | "calendario">("lista");
  const [status, setStatus] = useState<"todos" | PaymentStatus>("todos");
  const [busy, setBusy] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<TeamPayment | null>(null);
  const reduce = useReducedMotion();
  const sorted = useMemo(() => [...payments].sort((a, b) => b.dueDate.localeCompare(a.dueDate)), [payments]);
  const shown = sorted.filter((p) => status === "todos" || p.status === status);
  const count = (s: PaymentStatus) => payments.filter((p) => p.status === s).length;

  const sendToApproval = async (p: TeamPayment) => {
    setBusy(p.id);
    try {
      const r = await teamApi.requestApproval(p.id);
      onApprove(r);
    } catch (e) {
      toast.error(e instanceof PaymentError ? e.message : "Não deu para enviar.");
    } finally {
      setBusy(null);
    }
  };

  if (!payments.length) {
    return (
      <EmptyState
        illustration="receipt"
        title="Nenhum pagamento na agenda"
        description="Prepare o pagamento do mês: eu calculo salário, comissão e vales."
        action={
          <Button variant="primary" onClick={onPrepare} icon={<Plus className="h-4 w-4" strokeWidth={2} />}>
            Preparar pagamento
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          label="Status"
          value={status}
          onChange={setStatus}
          items={[
            { value: "todos", label: "Todos", count: payments.length },
            { value: "agendado", label: "Agendados", count: count("agendado") },
            { value: "aguardando-aprovacao", label: "Aguardando", count: count("aguardando-aprovacao") },
            { value: "pago", label: "Pagos", count: count("pago") },
            { value: "falhou", label: "Falharam", count: count("falhou") },
          ]}
        />
        <Tabs
          id="agenda-view"
          value={view}
          onChange={setView}
          items={[
            { value: "lista", label: <span className="inline-flex items-center gap-1.5"><List className="h-4 w-4" aria-hidden /> Lista</span> },
            { value: "calendario", label: <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden /> Calendário</span> },
          ]}
        />
      </div>

      {view === "calendario" ? (
        <MonthCalendar payments={payments} />
      ) : shown.length === 0 ? (
        <EmptyState illustration="search" title="Nenhum pagamento com esse status" className="py-8" />
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {shown.map((p) => (
              <motion.li key={p.id} layout={!reduce} initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3 rounded-[16px] border border-[var(--line-light)] bg-white p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={p.employeeName} size={38} />
                  <div className="min-w-0">
                    <p className="truncate text-ink">{p.employeeName}</p>
                    <p className="t-caption text-ink-soft">
                      {cap(periodLabel(p.period))} · vence {dateBR(p.dueDate)}
                      {p.commission > 0 && ` · comissão ${money(p.commission)}`}
                    </p>
                    {p.status === "falhou" && p.failReason && <p className="t-caption text-erro-ink">{p.failReason}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span className="t-data text-[16px] text-ink">{money(p.total)}</span>
                  <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                  {p.status === "agendado" && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => (teamApi.markPaid(p.id), toast.success("Marcado como pago", { description: "O recibo já está disponível." }))}>
                        Marcar como pago
                      </Button>
                      <LevelGate module="equipe" level="avancado" title="Pagar pela conta" compact>
                        <Button size="sm" variant="dark" loading={busy === p.id} onClick={() => sendToApproval(p)}>
                          Pagar pela conta
                        </Button>
                      </LevelGate>
                    </>
                  )}
                  {p.status === "aguardando-aprovacao" && advanced && (
                    <Button size="sm" variant="dark" onClick={() => onApprove(p)}>
                      Aprovar
                    </Button>
                  )}
                  {p.status === "falhou" && (
                    <Button size="sm" variant="secondary" onClick={() => teamApi.retry(p.id)}>
                      Tentar de novo
                    </Button>
                  )}
                  {(p.status === "agendado" || p.status === "aguardando-aprovacao") && (
                    <Button size="sm" variant="ghost" className="hover:text-erro-ink" onClick={() => setToCancel(p)}>
                      Cancelar
                    </Button>
                  )}
                  {p.status === "pago" && (
                    <>
                      <Button size="sm" variant="secondary" href={`/recibo/${p.id}`} external icon={<FileText className="h-4 w-4" strokeWidth={1.75} />}>
                        Recibo
                      </Button>
                      {p.method === "conta" && (
                        <Button size="sm" variant="ghost" href={`/recibo/${p.id}?tipo=comprovante`} external>
                          Comprovante
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <ConfirmDialog
        open={!!toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={() => {
          if (toCancel) teamApi.cancel(toCancel.id).then(() => toast("Pagamento cancelado", { description: "Os vales e descontos voltaram a ficar em aberto." }));
        }}
        title="Cancelar este pagamento?"
        description={toCancel ? `${toCancel.employeeName} · ${money(toCancel.total)}` : undefined}
        confirmLabel="Cancelar pagamento"
      />
    </div>
  );
}

/* ───────────── Funcionários ───────────── */
function Secret({ value, mask, label }: { value: string; mask: (v: string) => string; label: string }) {
  const [show, setShow] = useState(false);
  if (!value) return <span className="text-ink-soft">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="t-data text-[13px]">{show ? value : mask(value)}</span>
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? `Esconder ${label}` : `Mostrar ${label}`} aria-pressed={show} className="rounded-[6px] p-1 text-ink-soft hover:bg-indigo/[0.07] hover:text-ink">
        {show ? <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} /> : <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
      </button>
    </span>
  );
}

function People({ onEdit, onNew }: { onEdit: (e: Employee) => void; onNew: () => void }) {
  const employees = useEmployees();
  const sales = useSales();
  const period = periodOf(new Date());
  const [toDelete, setToDelete] = useState<Employee | null>(null);
  const credentials = useTeam((s) => s.credentials);
  if (!employees.length) {
    return (
      <EmptyState
        illustration="people"
        title="Ninguém cadastrado ainda"
        description="Cadastre quem trabalha com você para organizar salário, comissão e dia de pagar."
        action={
          <Button variant="primary" onClick={onNew} icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />}>
            Cadastrar funcionário
          </Button>
        }
      />
    );
  }
  return (
    <>
      <ul className="grid gap-3 md:grid-cols-2">
        {employees.map((e) => {
          const c = e.commissionPct > 0 ? commissionFor(sellerSales(sales, e.id, period), e.commissionPct) : null;
          return (
            <li key={e.id} className={cn("rounded-[18px] border border-[var(--line-light)] bg-white p-4", !e.active && "opacity-60")}>
              <div className="flex items-start gap-3">
                <Avatar name={e.name} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ink">{e.name}</p>
                  <p className="t-caption text-ink-soft">
                    {e.role} · {PAY_TYPE[e.payType]}
                    {e.payType !== "comissao" && ` ${money(e.amount)}${e.payType === "diaria" ? "/dia" : ""}`} · dia {e.payDay}
                  </p>
                  {credentials[e.id] ? (
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-soft">
                      <span className="t-data text-ink">@{credentials[e.id].username}</span> · {PROFILE_LABEL[credentials[e.id].profile]} · último acesso{" "}
                      {credentials[e.id].lastLoginAt ? relativeDays(credentials[e.id].lastLoginAt!) : "nunca"}
                      {credentials[e.id].blocked || isLocked(credentials[e.id]) ? <Badge tone="erro">Acesso bloqueado</Badge> : <Badge tone="sucesso">Acesso ativo</Badge>}
                    </p>
                  ) : (
                    <p className="mt-1 text-[13px] text-ink-soft">Sem acesso ao sistema</p>
                  )}
                </div>
                {!e.active && <Badge tone="neutral">Inativo</Badge>}
                <Button size="icon-sm" variant="ghost" aria-label={`Editar ${e.name}`} onClick={() => onEdit(e)}>
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label={`Excluir ${e.name}`} className="hover:text-erro-ink" onClick={() => setToDelete(e)}>
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                <div>
                  <dt className="t-caption text-ink-soft">CPF</dt>
                  <dd>
                    <Secret value={e.cpf} mask={maskCPFView} label="CPF" />
                  </dd>
                </div>
                <div>
                  <dt className="t-caption text-ink-soft">Chave Pix</dt>
                  <dd className="min-w-0 truncate">
                    <Secret value={e.pixKey} mask={maskPixView} label="chave Pix" />
                  </dd>
                </div>
                {c && (
                  <div className="col-span-2 rounded-[10px] bg-lav-clara/60 px-3 py-2">
                    <dt className="t-caption text-ink-soft">Comissão no mês ({e.commissionPct}%)</dt>
                    <dd className="t-data text-ink">
                      {money(c.commission)} <span className="text-ink-soft">sobre {money(c.salesTotal)} vendidos</span>
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          const e = teamApi.removeEmployee(toDelete!.id);
          toast("Funcionário excluído", { description: e?.name, action: { label: "Desfazer", onClick: () => teamApi.restoreEmployee(e) } });
        }}
        title={`Excluir ${toDelete?.name ?? ""}?`}
        description="Os pagamentos e recibos antigos continuam guardados."
      />
    </>
  );
}

/* ───────────── Vales e descontos ───────────── */
function Adjustments() {
  const employees = useEmployees();
  const adjustments = useAdjustments();
  const payments = useTeamPayments();
  const [eid, setEid] = useState(employees[0]?.id ?? "");
  const [type, setType] = useState<"vale" | "desconto">("vale");
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const name = (id: string) => employees.find((e) => e.id === id)?.name ?? "Excluído";
  const list = [...adjustments].sort((a, b) => b.date.localeCompare(a.date));
  if (!employees.length) return <EmptyState illustration="people" title="Cadastre um funcionário primeiro" className="py-8" />;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <form
        className="space-y-3 rounded-[18px] border border-[var(--line-light)] bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!(amount > 0) || !eid) return;
          teamApi.addAdjustment(eid, type, amount, note);
          toast.success(type === "vale" ? "Vale registrado" : "Desconto registrado", { description: "Ele sai do próximo pagamento." });
          setAmount(0);
          setNote("");
        }}
      >
        <Field label="Funcionário" htmlFor="aj-emp">
          <Select id="aj-emp" value={eid} onChange={(e) => setEid(e.target.value)}>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo" htmlFor="aj-type">
          <Select id="aj-type" value={type} onChange={(e) => setType(e.target.value as "vale" | "desconto")}>
            <option value="vale">Vale / adiantamento</option>
            <option value="desconto">Desconto</option>
          </Select>
        </Field>
        <Field label="Valor" htmlFor="aj-amount">
          <MoneyInput id="aj-amount" value={amount} onChange={setAmount} />
        </Field>
        <Field label="Motivo" htmlFor="aj-note" optional>
          <Input id="aj-note" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: adiantamento do dia 15" />
        </Field>
        <Button type="submit" variant="primary" className="w-full" disabled={!(amount > 0)} icon={<HandCoins className="h-4 w-4" strokeWidth={1.75} />}>
          Registrar
        </Button>
      </form>
      <div>
        <h3 className="t-h6 text-ink">Histórico</h3>
        {list.length === 0 ? (
          <p className="mt-2 text-[14px] text-ink-soft">Nenhum vale ou desconto ainda.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {list.map((a) => {
              const p = a.paymentId ? payments.find((x) => x.id === a.paymentId) : null;
              return (
                <li key={a.id} className="flex items-center gap-3 rounded-[14px] border border-[var(--line-light)] bg-white px-3.5 py-2.5">
                  <Badge tone={a.type === "vale" ? "aviso" : "erro"}>{a.type === "vale" ? "Vale" : "Desconto"}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ink">
                      {name(a.employeeId)}
                      {a.note && ` · ${a.note}`}
                    </span>
                    <span className="t-caption block text-ink-soft">
                      {dateBR(a.date)} · {p ? `abatido no pagamento #${p.code}` : "em aberto"}
                    </span>
                  </span>
                  <span className="t-data text-[14px] text-erro-ink">−{money(a.amount)}</span>
                  {!a.paymentId && (
                    <Button size="icon-sm" variant="ghost" aria-label="Excluir" className="hover:text-erro-ink" onClick={() => teamApi.removeAdjustment(a.id)}>
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ───────────── Configurar ───────────── */
function Settings() {
  const limit = useTeam((s) => s.settings.dailyLimit);
  const [value, setValue] = useState(limit);
  const [balance, setBalance] = useState<number | null>(null);
  const provider = getPaymentProvider();
  useEffect(() => {
    provider.balance().then(setBalance);
  }, [provider]);
  return (
    <LevelGate module="equipe" level="avancado" title="Pagamento pela conta, limite diário e comprovante">
      <div className="grid gap-4 md:grid-cols-2">
        <form
          className="space-y-3 rounded-[18px] border border-[var(--line-light)] bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            teamApi.setDailyLimit(value);
            toast.success("Limite diário salvo");
          }}
        >
          <Field label="Limite por dia para pagamentos pela conta" htmlFor="cfg-limit" hint="Nada passa disso no mesmo dia, mesmo com aprovação.">
            <MoneyInput id="cfg-limit" value={value} onChange={setValue} />
          </Field>
          <Button type="submit" variant="primary">
            Salvar limite
          </Button>
        </form>
        <div className="rounded-[18px] border border-[var(--line-light)] bg-white p-4 text-[14px]">
          <p className="t-caption text-ink-soft">Conta conectada</p>
          <p className="mt-1 text-ink">{provider.name}</p>
          <p className="t-caption mt-3 text-ink-soft">Saldo disponível</p>
          <p className="t-data mt-1 text-[18px] text-ink">{balance === null ? "…" : money(balance)}</p>
          <p className="t-caption mt-3 text-ink-soft">O dinheiro sai da sua própria conta, pelo seu banco. A Evo não guarda nem repassa dinheiro.</p>
        </div>
      </div>
    </LevelGate>
  );
}

/* ───────────── Página ───────────── */
function TeamInner() {
  const loading = useSimulatedLoading();
  const employees = useEmployees();
  const payments = useTeamPayments();
  const [novo, clearNovo] = useQueryParam("novo");
  const [aba] = useQueryParam("aba");
  const [tab, setTab] = useState<"agenda" | "pessoas" | "vales" | "config" | "acessos" | "auditoria">(novo ? "pessoas" : aba === "acessos" ? "acessos" : "agenda");
  const [form, setForm] = useState<{ employee: Employee | null; key: number } | null>(novo ? { employee: null, key: 0 } : null);
  const [prepare, setPrepare] = useState<{ employeeId?: string; period?: string; key: number } | null>(null);
  const [approve, setApprove] = useState<TeamPayment | null>(null);
  const reminders = paymentReminders(employees, payments);

  const openForm = (employee: Employee | null) => setForm({ employee, key: Date.now() });
  const closeForm = () => {
    setForm(null);
    if (novo) clearNovo();
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Equipe</SectionTag>}
        first="Minha equipe."
        second="Quem trabalha com você e quando pagar."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => openForm(null)}>
              Novo funcionário
            </Button>
            <Button variant="primary" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={() => setPrepare({ key: Date.now() })} disabled={!employees.length}>
              Preparar pagamento
            </Button>
          </div>
        }
      />

      <Callout tone="info" title="Isto organiza e agenda pagamentos.">
        Não substitui folha, eSocial ou obrigações trabalhistas. Para isso, fale com o seu contador.
      </Callout>

      <AnimatePresence initial={false}>
        {reminders.map((r) => (
          <Callout
            key={`${r.employee.id}-${r.period}`}
            tone="aviso"
            title={`${r.when === "hoje" ? "Hoje" : "Amanhã"} é dia de pagar ${r.employee.name.split(" ")[0]}. Quer que eu prepare?`}
            action={
              <Button size="sm" variant="secondary" icon={<BellRing className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setPrepare({ employeeId: r.employee.id, period: r.period, key: Date.now() })}>
                Preparar agora
              </Button>
            }
          />
        ))}
      </AnimatePresence>

      <Card className="p-4 sm:p-5">
        <Tabs
          id="equipe"
          value={tab}
          onChange={setTab}
          className="mb-5 max-w-full overflow-x-auto"
          items={[
            { value: "agenda", label: <span className="whitespace-nowrap">Agenda</span> },
            { value: "pessoas", label: <span className="whitespace-nowrap">Funcionários ({employees.length})</span> },
            { value: "vales", label: <span className="whitespace-nowrap">Vales e descontos</span> },
            { value: "acessos", label: <span className="whitespace-nowrap">Acessos</span> },
            { value: "auditoria", label: <span className="whitespace-nowrap">Auditoria</span> },
            { value: "config", label: <span className="whitespace-nowrap">Configurar</span> },
          ]}
        />
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === "agenda" && <Agenda onPrepare={() => setPrepare({ key: Date.now() })} onApprove={setApprove} />}
            {tab === "pessoas" && <People onEdit={openForm} onNew={() => openForm(null)} />}
            {tab === "vales" && <Adjustments />}
            {tab === "config" && <Settings />}
            {tab === "acessos" && <AccessTab />}
            {tab === "auditoria" && <AuditTab />}
          </motion.div>
        </AnimatePresence>
      </Card>

      <EmployeeForm key={form?.key ?? "closed"} open={!!form} onClose={closeForm} employee={form?.employee} />
      <PrepareModal key={prepare?.key ?? "prepare-closed"} open={!!prepare} onClose={() => setPrepare(null)} employeeId={prepare?.employeeId} period={prepare?.period} />
      <ApprovalModal payment={approve} onClose={() => setApprove(null)} />
    </div>
  );
}

export default function TeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamInner />
    </Suspense>
  );
}
