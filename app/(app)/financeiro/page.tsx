"use client";

import { Suspense, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useSales } from "@/lib/store/sales";
import { usePurchases } from "@/lib/store/purchases";
import { useProducts } from "@/lib/store/products";
import { useTeam } from "@/lib/store/team";
import { useCharges } from "@/lib/store/charges";
import { useUnitScope, useUnits } from "@/lib/store/units";
import { EXPENSE_CATEGORIES, financeApi, useFinance } from "@/lib/store/finance";
import { buildDRE, cashflow, firstNegativeDay, flowEvents, monthRange, occurrences, type DRE, type Expense } from "@/lib/domain/finance";
import { useCanSeeCost } from "@/lib/access";
import { useQueryParam } from "@/lib/useQuery";
import { MONTHS, dateBR, downloadCSV, fromInputDate, money, moneyCompact, toInputDate, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Badge, Callout, Card, CardHeader, ConfirmDialog, EmptyState, PageHeader, PageSkeleton, SectionTag, Tabs, useSimulatedLoading } from "@/components/ui/primitives";
import { TableShell, Th, tdClass, trClass } from "@/components/ui/Table";
import { ReportActions } from "@/components/features/reports/ReportBits";
import { CHART } from "@/components/charts/Charts";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";

const csvMoney = (v: number) => v.toFixed(2).replace(".", ",");
const pctTxt = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Mês escolhido + unidade do topo → DRE do mês e do mês anterior */
function useFinanceData(y: number, m: number) {
  const sales = useSales();
  const purchases = usePurchases();
  const products = useProducts();
  const expenses = useFinance((s) => s.expenses);
  const opening = useFinance((s) => s.openingBalance);
  const payments = useTeam((s) => s.payments);
  const employees = useTeam((s) => s.employees);
  const charges = useCharges((s) => s.charges);
  const scope = useUnitScope();

  return useMemo(() => {
    const exp = scope === "all" ? expenses : expenses.filter((e) => !e.unitId || e.unitId === scope);
    const team = scope === "all" ? payments : payments.filter((p) => employees.find((e) => e.id === p.employeeId)?.unitId === scope);
    const listPrice = (id: string) => products.find((p) => p.id === id)?.price;
    const payroll = team.filter((p) => p.status === "pago").map((p) => ({ date: p.paidAt ?? p.dueDate, amount: p.total }));
    const range = monthRange(y, m);
    const prev = monthRange(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1);
    const dre = buildDRE({ sales, expenses: exp, range, listPrice, payroll });
    const dreP = buildDRE({ sales, expenses: exp, range: prev, listPrice, payroll });
    const events = flowEvents({
      sales,
      purchases,
      expenses: exp,
      range,
      pendingCharges: charges.filter((c) => c.status === "pendente").map((c) => ({ dueDate: c.dueDate, amount: c.amount })),
      scheduledPayroll: team.filter((p) => p.status === "agendado" || p.status === "aguardando-aprovacao").map((p) => ({ dueDate: p.dueDate, amount: p.total })),
    });
    const days = cashflow(events, range, opening);
    return { dre, dreP, days, events, exp, range };
  }, [sales, purchases, products, expenses, opening, payments, employees, charges, scope, y, m]);
}

function Delta({ now, before, invert }: { now: number; before: number; invert?: boolean }) {
  if (!before) return <span className="t-caption text-ink-soft">sem mês anterior</span>;
  const d = ((now - before) / Math.abs(before)) * 100;
  const good = invert ? d <= 0 : d >= 0;
  const Icon = d >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("t-data inline-flex items-center gap-0.5 text-[12px]", good ? "text-sucesso-ink" : "text-erro-ink")}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      {pctTxt(Math.abs(Math.round(d * 10) / 10))} <span className="sr-only">em relação ao mês anterior</span>
    </span>
  );
}

function DRETable({ dre, prev }: { dre: DRE; prev: DRE }) {
  const seeCost = useCanSeeCost();
  type Row = { label: string; v: number; p: number; strong?: boolean; minus?: boolean; cost?: boolean; indent?: boolean; invert?: boolean };
  const rows: Row[] = [
    { label: "Receita bruta", v: dre.grossRevenue, p: prev.grossRevenue },
    { label: "(−) Descontos", v: -dre.discounts, p: -prev.discounts, minus: true, invert: true },
    { label: "Receita líquida", v: dre.netRevenue, p: prev.netRevenue, strong: true },
    { label: "(−) Custo das mercadorias vendidas", v: -dre.cogs, p: -prev.cogs, minus: true, cost: true, invert: true },
    { label: "Lucro bruto", v: dre.grossProfit, p: prev.grossProfit, strong: true, cost: true },
    ...dre.expensesByCategory.map((e) => ({ label: e.category, v: -e.amount, p: -(prev.expensesByCategory.find((x) => x.category === e.category)?.amount ?? 0), minus: true, indent: true, invert: true })),
    { label: "(−) Despesas", v: -dre.expenses, p: -prev.expenses, minus: true, invert: true },
    { label: "Lucro líquido", v: dre.netProfit, p: prev.netProfit, strong: true, cost: true },
  ];
  return (
    <TableShell minWidth={520}>
      <caption className="sr-only">Demonstração do resultado do mês</caption>
      <thead>
        <tr>
          <Th className="pl-5">Conta</Th>
          <Th align="right">Este mês</Th>
          <Th align="right">Mês anterior</Th>
          <Th align="right" className="pr-5">
            Variação
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows
          .filter((r) => seeCost || !r.cost)
          .map((r) => (
            <tr key={r.label} className={cn(trClass, r.strong && "bg-lav-clara/50")}>
              <th scope="row" className={cn(tdClass, "pl-5 text-left font-normal", r.strong ? "font-semibold text-ink" : "text-ink-soft", r.indent && "pl-9 text-[13px]")}>
                {r.label}
              </th>
              <td className={cn(tdClass, "t-data text-right", r.strong && "font-semibold", r.v < 0 && !r.minus && "text-erro-ink")}>{money(r.v)}</td>
              <td className={cn(tdClass, "t-data text-right text-ink-soft")}>{money(r.p)}</td>
              <td className={cn(tdClass, "pr-5 text-right")}>
                <Delta now={Math.abs(r.v)} before={Math.abs(r.p)} invert={r.invert} />
              </td>
            </tr>
          ))}
      </tbody>
      {seeCost && (
        <tfoot>
          <tr className="border-t-2 border-indigo/20">
            <td className="px-5 py-3 text-[14px] text-ink-soft">Margem</td>
            <td className="t-data px-4 py-3 text-right text-[14px]">
              bruta {pctTxt(dre.grossMargin)} · líquida <span className={dre.netMargin >= 0 ? "text-sucesso-ink" : "text-erro-ink"}>{pctTxt(dre.netMargin)}</span>
            </td>
            <td className="t-data px-4 py-3 text-right text-[13px] text-ink-soft">líquida {pctTxt(prev.netMargin)}</td>
            <td />
          </tr>
        </tfoot>
      )}
    </TableShell>
  );
}

function FlowChart({ days }: { days: ReturnType<typeof cashflow> }) {
  const data = days.map((d) => ({ label: dateBR(d.date).slice(0, 5), real: d.projected ? null : d.balance, proj: d.projected ? d.balance : null, all: d.balance }));
  // emenda as duas linhas no dia de hoje
  const firstProj = data.findIndex((d) => d.proj !== null);
  if (firstProj > 0) data[firstProj - 1].proj = data[firstProj - 1].real;
  return (
    <div className="h-[300px] w-full" role="img" aria-label={`Saldo dia a dia. Começa em ${money(days[0]?.balance ?? 0)} e termina em ${money(days.at(-1)?.balance ?? 0)}.`}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="flow-real" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.line} stopOpacity={0.3} />
              <stop offset="100%" stopColor={CHART.line} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: CHART.axis, fontSize: 11, fontFamily: "var(--font-mono)" }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fill: CHART.axis, fontSize: 11, fontFamily: "var(--font-mono)" }} tickLine={false} axisLine={false} width={72} />
          <ReferenceLine y={0} stroke="#d93a4c" strokeDasharray="4 4" />
          <Tooltip formatter={(v, n) => [money(Number(v)), n === "real" ? "Realizado" : "Projetado"]} contentStyle={{ background: "#0A0B1E", border: 0, borderRadius: 10, color: "#EAEDFE", fontSize: 13 }} labelStyle={{ color: "#C6C9E7" }} />
          <Area type="monotone" dataKey="real" name="real" stroke={CHART.line} strokeWidth={2} fill="url(#flow-real)" connectNulls={false} isAnimationActive={false} />
          <Area type="monotone" dataKey="proj" name="proj" stroke={CHART.line} strokeDasharray="5 4" strokeWidth={2} fill="transparent" connectNulls={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const expenseSchema = z.object({
  description: z.string().trim().min(2, "Descreva a despesa"),
  category: z.string().min(1, "Escolha a categoria"),
  amount: z.number().positive("Valor maior que zero"),
  kind: z.enum(["fixa", "variavel"]),
  recurrence: z.enum(["nenhuma", "semanal", "mensal"]),
  date: z.string().min(1, "Escolha a data"),
  unitId: z.string(),
});
type ExpenseValues = z.infer<typeof expenseSchema>;

function ExpenseForm({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const units = useUnits((s) => s.units);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: expense
      ? { ...expense, date: toInputDate(expense.date), unitId: expense.unitId ?? "" }
      : { description: "", category: "Aluguel", amount: 0, kind: "fixa", recurrence: "mensal", date: toInputDate(new Date().toISOString()), unitId: "" },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={expense ? "Editar despesa" : "Nova despesa"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="exp-form" loading={isSubmitting}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="exp-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={handleSubmit((v) => {
          const data = { ...v, date: fromInputDate(v.date), unitId: v.unitId || undefined };
          if (expense) financeApi.update(expense.id, data);
          else financeApi.create(data);
          toast.success("Despesa salva");
          onClose();
        })}
      >
        <Field label="Descrição" htmlFor="ex-d" error={errors.description?.message} className="sm:col-span-2">
          <Input id="ex-d" data-autofocus placeholder="Aluguel da loja" invalid={!!errors.description} {...register("description")} />
        </Field>
        <Field label="Categoria" htmlFor="ex-c">
          <Select id="ex-c" {...register("category")}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Valor" htmlFor="ex-v" error={errors.amount?.message}>
          <Controller control={control} name="amount" render={({ field }) => <MoneyInput id="ex-v" value={field.value} onChange={field.onChange} invalid={!!errors.amount} />} />
        </Field>
        <Field label="Tipo" htmlFor="ex-k">
          <Select id="ex-k" {...register("kind")}>
            <option value="fixa">Fixa</option>
            <option value="variavel">Variável</option>
          </Select>
        </Field>
        <Field label="Repete" htmlFor="ex-r">
          <Select id="ex-r" {...register("recurrence")}>
            <option value="nenhuma">Não repete</option>
            <option value="semanal">Toda semana</option>
            <option value="mensal">Todo mês</option>
          </Select>
        </Field>
        <Field label="Data (1ª vez)" htmlFor="ex-dt" error={errors.date?.message}>
          <Input id="ex-dt" type="date" className="t-data" {...register("date")} />
        </Field>
        <Field label="Unidade" htmlFor="ex-u" optional>
          <Select id="ex-u" {...register("unitId")}>
            <option value="">Todas / geral</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      </form>
    </Modal>
  );
}

function FinanceInner() {
  const now = new Date();
  const [aba] = useQueryParam("aba");
  const [tab, setTab] = useState<"dre" | "fluxo" | "despesas">(aba === "fluxo" ? "fluxo" : aba === "despesas" ? "despesas" : "dre");
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const { dre, dreP, days, exp, range } = useFinanceData(ym.y, ym.m);
  const seeCost = useCanSeeCost();
  const opening = useFinance((s) => s.openingBalance);
  const [form, setForm] = useState<{ e: Expense | null } | null>(null);
  const [del, setDel] = useState<Expense | null>(null);
  const neg = firstNegativeDay(days);
  const end = days.at(-1)?.balance ?? 0;
  const monthOptions = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + 1 - i, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const exportCsv = () => {
    if (tab === "fluxo") {
      downloadCSV(`fluxo-de-caixa_${ym.y}-${ym.m + 1}.csv`, ["Data", "Entradas", "Saídas", "Saldo", "Tipo"], days.map((d) => [dateBR(d.date), csvMoney(d.inflow), csvMoney(d.outflow), csvMoney(d.balance), d.projected ? "Projetado" : "Realizado"]));
    } else {
      const lines: [string, number, number][] = [
        ["Receita bruta", dre.grossRevenue, dreP.grossRevenue],
        ["Descontos", -dre.discounts, -dreP.discounts],
        ["Receita líquida", dre.netRevenue, dreP.netRevenue],
        ...(seeCost ? ([["Custo das mercadorias", -dre.cogs, -dreP.cogs], ["Lucro bruto", dre.grossProfit, dreP.grossProfit]] as [string, number, number][]) : []),
        ...dre.expensesByCategory.map((e) => [e.category, -e.amount, -(dreP.expensesByCategory.find((x) => x.category === e.category)?.amount ?? 0)] as [string, number, number]),
        ["Despesas", -dre.expenses, -dreP.expenses],
        ...(seeCost ? ([["Lucro líquido", dre.netProfit, dreP.netProfit]] as [string, number, number][]) : []),
      ];
      downloadCSV(`dre_${ym.y}-${ym.m + 1}.csv`, ["Conta", "Este mês", "Mês anterior"], lines.map(([l, a, b]) => [l, csvMoney(a), csvMoney(b)]));
    }
    toast.success("Planilha exportada", { description: "Abre direto no Excel." });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Financeiro</SectionTag>}
        first="DRE e fluxo de caixa."
        second="O mês fechou no azul? E o que vem por aí?"
        actions={<ReportActions onCsv={exportCsv} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          id="fin"
          value={tab}
          onChange={setTab}
          items={[
            { value: "dre", label: "DRE" },
            { value: "fluxo", label: "Fluxo de caixa" },
            { value: "despesas", label: `Despesas (${exp.length})` },
          ]}
        />
        <label className="ml-auto flex items-center gap-2 text-[14px] text-ink-soft">
          Mês
          <Select aria-label="Mês do relatório" value={`${ym.y}-${ym.m}`} onChange={(e) => setYm({ y: Number(e.target.value.split("-")[0]), m: Number(e.target.value.split("-")[1]) })} className="h-10 w-auto">
            {monthOptions.map((o) => (
              <option key={`${o.y}-${o.m}`} value={`${o.y}-${o.m}`}>
                {MONTHS[o.m]} {o.y}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {tab === "dre" && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: "Receita líquida", v: dre.netRevenue, p: dreP.netRevenue },
              ...(seeCost ? [{ label: "Lucro líquido", v: dre.netProfit, p: dreP.netProfit }] : []),
              { label: "Despesas", v: dre.expenses, p: dreP.expenses, invert: true },
            ].map((k) => (
              <Card key={k.label} className="p-5">
                <p className="text-[14px] text-ink-soft">{k.label}</p>
                <p className={cn("t-kpi mt-1", k.label === "Lucro líquido" && k.v < 0 && "text-erro-ink")}>{money(k.v)}</p>
                <Delta now={k.v} before={k.p} invert={"invert" in k && k.invert} />
              </Card>
            ))}
          </div>
          {seeCost && (
            <Callout tone={dre.netProfit >= 0 ? "sucesso" : "aviso"} title={dre.netProfit >= 0 ? `${MONTHS[ym.m]} fechou no azul.` : `${MONTHS[ym.m]} ficou no vermelho.`}>
              {dre.netProfit >= 0
                ? `Sobraram ${money(dre.netProfit)} depois de pagar mercadorias e despesas (${pctTxt(dre.netMargin)} do que entrou).`
                : `As despesas passaram ${money(-dre.netProfit)} do lucro das vendas. Vale olhar as maiores despesas abaixo.`}
            </Callout>
          )}
          <Card className="overflow-hidden">
            <DRETable dre={dre} prev={dreP} />
          </Card>
          <p className="t-caption text-ink-soft">O custo das mercadorias usa o custo gravado em cada venda (não muda se o preço de compra mudar depois). Pagamentos da equipe já feitos entram como despesa.</p>
        </>
      )}

      {tab === "fluxo" && (
        <>
          {neg ? (
            <Callout tone="erro" title={`Atenção: dia ${new Date(neg.date).getDate()} o caixa fica negativo.`}>
              Pelo que está previsto, o saldo chega a {money(neg.balance)}. Dá para cobrar quem está devendo, adiar uma compra ou negociar um vencimento.
            </Callout>
          ) : (
            <Callout tone="sucesso" title="O caixa fica no azul o mês todo.">
              A previsão termina {MONTHS[ym.m]} com {money(end)}.
            </Callout>
          )}
          <Card className="p-5 sm:p-6">
            <CardHeader title="Saldo dia a dia" subtitle="Linha cheia: o que já aconteceu. Tracejada: a previsão (a receber, contas a pagar, despesas e equipe)." />
            <div className="mt-4">{days.length ? <FlowChart days={days} /> : <EmptyState illustration="chart" title="Sem movimento" />}</div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px] text-ink-soft">
              Saldo inicial do mês
              <MoneyInput aria-label="Saldo inicial do mês" value={opening} onChange={(v) => financeApi.setOpening(v)} className="w-40" />
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="max-h-[420px] overflow-y-auto">
              <TableShell minWidth={520}>
                <thead className="sticky top-0 bg-white">
                  <tr>
                    <Th className="pl-5">Dia</Th>
                    <Th align="right">Entradas</Th>
                    <Th align="right">Saídas</Th>
                    <Th align="right" className="pr-5">
                      Saldo
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {days
                    .filter((d) => d.inflow || d.outflow)
                    .map((d) => (
                      <tr key={d.date} className={trClass}>
                        <td className={cn(tdClass, "pl-5")}>
                          <span className="t-data text-[13px]">{dateBR(d.date)}</span> {d.projected && <Badge tone="info">previsto</Badge>}
                        </td>
                        <td className={cn(tdClass, "t-data text-right text-sucesso-ink")}>{d.inflow ? money(d.inflow) : "—"}</td>
                        <td className={cn(tdClass, "t-data text-right text-erro-ink")}>{d.outflow ? money(d.outflow) : "—"}</td>
                        <td className={cn(tdClass, "t-data pr-5 text-right font-medium", d.balance < 0 && "text-erro-ink")}>{money(d.balance)}</td>
                      </tr>
                    ))}
                </tbody>
              </TableShell>
            </div>
          </Card>
        </>
      )}

      {tab === "despesas" && (
        <Card className="p-5 sm:p-6">
          <CardHeader
            title="Despesas fixas e variáveis"
            subtitle={`No mês: ${money(exp.reduce((a, e) => a + occurrences(e, range).length * e.amount, 0))}`}
            actions={
              <Button variant="primary" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={() => setForm({ e: null })}>
                Nova despesa
              </Button>
            }
          />
          {exp.length === 0 ? (
            <EmptyState illustration="receipt" title="Nenhuma despesa cadastrada" description="Aluguel, energia, internet, contador… Cadastre uma vez e marque se repete. O DRE e o fluxo usam isso." className="py-8" />
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line-light)]">
              {exp.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] text-ink">{e.description}</span>
                    <span className="t-caption block text-ink-soft">
                      {e.category} · {e.kind === "fixa" ? "Fixa" : "Variável"} · {e.recurrence === "mensal" ? `todo dia ${new Date(e.date).getDate()}` : e.recurrence === "semanal" ? "toda semana" : dateBR(e.date)}
                    </span>
                  </span>
                  <span className="t-data text-[15px] text-ink">{money(e.amount)}</span>
                  <Button size="sm" variant="ghost" aria-label={`Editar ${e.description}`} icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setForm({ e })} />
                  <Button size="sm" variant="ghost" aria-label={`Excluir ${e.description}`} icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDel(e)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {form && <ExpenseForm expense={form.e} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={() => {
          if (del) financeApi.remove(del.id);
          toast("Despesa excluída");
        }}
        title={`Excluir ${del?.description ?? ""}?`}
        description="Sai do DRE e do fluxo de caixa, inclusive dos meses anteriores."
      />
      <span className="sr-only" aria-live="polite">
        {neg ? `Alerta: dia ${new Date(neg.date).getDate()} o caixa fica negativo` : ""}
      </span>
    </div>
  );
}

export default function FinancePage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton variant="dashboard" />;
  return (
    <FeaturePreview feature="dre-fluxo">
      <Suspense fallback={<PageSkeleton />}>
        <FinanceInner />
      </Suspense>
    </FeaturePreview>
  );
}
