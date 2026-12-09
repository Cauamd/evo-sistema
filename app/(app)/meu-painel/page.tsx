"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Circle, FileText, Plus, Target, TrendingUp, Wallet } from "lucide-react";
import { useAuth } from "@/lib/store/auth";
import { teamApi, useTeam } from "@/lib/store/team";
import { useAllSales } from "@/lib/store/sales";
import { useCan } from "@/lib/access";
import { commissionFor, periodLabel, periodOf, sellerSales } from "@/lib/domain/payroll";
import { dateBR, firstName, greeting, money, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Input, Select as _S } from "@/components/ui/Field";
import { Badge, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, ProgressBar, SectionTag, Stagger, StaggerItem, useSimulatedLoading } from "@/components/ui/primitives";

function pickLine(pct: number, name: string) {
  if (pct >= 100) return `${name}, meta batida! Daqui pra frente é bônus.`;
  if (pct >= 70) return `Falta pouco para a meta, ${name}. Bora fechar o mês bonito.`;
  if (pct > 0) return `Bom ritmo, ${name}. Cada venda conta.`;
  return `Dia novo, ${name}. Que tal começar pela primeira venda?`;
}

export default function MyPanelPage() {
  const loading = useSimulatedLoading();
  const session = useAuth((s) => s.session)!;
  const employees = useTeam((s) => s.employees);
  const payments = useTeam((s) => s.payments);
  const tasks = useTeam((s) => s.tasks);
  const sales = useAllSales();
  const canSell = useCan("vendas", "criar");
  // o dono pode abrir para ver como fica o painel de cada pessoa
  const [previewId, setPreviewId] = useState(employees[0]?.id ?? "");
  const id = session.kind === "employee" ? session.employeeId! : previewId;
  const me = employees.find((e) => e.id === id);
  const [newTask, setNewTask] = useState("");

  const d = useMemo(() => {
    const today = new Date().toDateString();
    const period = periodOf(new Date());
    const mine = sales.filter((s) => s.sellerId === id && !s.canceledAt);
    const todaySales = mine.filter((s) => new Date(s.date).toDateString() === today);
    const month = sellerSales(mine, id, period);
    const { salesTotal, commission } = commissionFor(month, me?.commissionPct ?? 0);
    return {
      period,
      todayCount: todaySales.length,
      todayTotal: todaySales.reduce((a, s) => a + s.total, 0),
      monthTotal: salesTotal,
      commission,
      upcoming: payments.filter((p) => p.employeeId === id && (p.status === "agendado" || p.status === "aguardando-aprovacao")).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      receipts: payments.filter((p) => p.employeeId === id && p.status === "pago").sort((a, b) => b.dueDate.localeCompare(a.dueDate)).slice(0, 6),
    };
  }, [sales, payments, id, me]);

  if (loading) return <PageSkeleton variant="dashboard" />;

  if (!me) {
    return (
      <EmptyState
        illustration="people"
        title="Este painel é da equipe"
        description="Cada funcionário vê aqui as vendas do dia, a meta, a comissão e os pagamentos dele. Cadastre alguém em Equipe para ver como fica."
        action={<Button href="/equipe?novo=1">Cadastrar funcionário</Button>}
      />
    );
  }

  const goal = me.goal ?? 0;
  const pct = goal ? Math.round((d.monthTotal / goal) * 100) : 0;
  const myTasks = tasks.filter((t) => t.employeeId === id);
  const name = firstName(me.name);

  return (
    <Stagger className="space-y-5">
      <StaggerItem>
        <PageHeader
          tag={<SectionTag>Meu painel</SectionTag>}
          first={`${greeting()}, ${name}.`}
          second={pickLine(pct, name)}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {session.kind !== "employee" && (
                <label className="flex items-center gap-2 text-[14px] text-ink-soft">
                  Ver como
                  <_S value={previewId} onChange={(e) => setPreviewId(e.target.value)} className="h-10 w-auto">
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </_S>
                </label>
              )}
              {canSell && (
                <Button variant="primary" href="/vendas?nova=1" icon={<Plus className="h-4 w-4" strokeWidth={2} />}>
                  Nova venda
                </Button>
              )}
            </div>
          }
        />
      </StaggerItem>

      <StaggerItem className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] text-ink-soft">
            <TrendingUp className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Vendas de hoje
          </p>
          <p className="t-kpi mt-2 text-ink">{money(d.todayTotal)}</p>
          <p className="t-caption text-ink-soft">{d.todayCount === 1 ? "1 venda" : `${d.todayCount} vendas`}</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] text-ink-soft">
            <Target className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Meta do mês
          </p>
          {goal ? (
            <>
              <p className="t-kpi mt-2 text-ink">{Math.min(pct, 999)}%</p>
              <ProgressBar value={Math.min(100, pct)} className="mt-2" />
              <p className="t-caption mt-1.5 text-ink-soft">
                {money(d.monthTotal)} de {money(goal)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[14px] text-ink-soft">Sem meta definida este mês.</p>
          )}
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] text-ink-soft">
            <Wallet className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Comissão do mês
          </p>
          <p className="t-kpi mt-2 text-ink">{money(d.commission)}</p>
          <p className="t-caption text-ink-soft">{me.commissionPct ? `${me.commissionPct}% sobre ${money(d.monthTotal)} em ${periodLabel(d.period)}` : "Você não recebe comissão"}</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] text-ink-soft">
            <CalendarClock className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Próximo pagamento
          </p>
          {d.upcoming[0] ? (
            <>
              <p className="t-kpi mt-2 text-ink">{money(d.upcoming[0].total)}</p>
              <p className="t-caption text-ink-soft">Previsto para {dateBR(d.upcoming[0].dueDate)}</p>
            </>
          ) : (
            <p className="mt-2 text-[14px] text-ink-soft">Nada agendado ainda. O dono prepara perto do dia {me.payDay}.</p>
          )}
        </Card>
      </StaggerItem>

      <div className="grid gap-5 lg:grid-cols-2">
        <StaggerItem>
          <Card className="p-5 sm:p-6">
            <CardHeader icon={<CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Minhas tarefas" subtitle="Marque conforme for fazendo." />
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (newTask.trim().length < 2) return;
                teamApi.addTask(id, newTask);
                setNewTask("");
              }}
            >
              <Input aria-label="Nova tarefa" placeholder="Ex.: conferir o estoque de caixas" value={newTask} onChange={(e) => setNewTask(e.target.value)} />
              <Button type="submit" variant="secondary" icon={<Plus className="h-4 w-4" strokeWidth={2} />}>
                Anotar
              </Button>
            </form>
            {myTasks.length === 0 ? (
              <p className="mt-4 text-[14px] text-ink-soft">Tudo limpo por aqui.</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {myTasks.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => teamApi.toggleTask(t.id)} aria-pressed={t.done} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-lav-clara/60">
                      {t.done ? <CheckCircle2 className="h-5 w-5 text-sucesso-ink" strokeWidth={1.75} aria-hidden /> : <Circle className="h-5 w-5 text-ink-soft" strokeWidth={1.75} aria-hidden />}
                      <span className={cn("text-[15px]", t.done ? "text-ink-soft line-through" : "text-ink")}>{t.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="p-5 sm:p-6">
            <CardHeader icon={<FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Meus pagamentos e recibos" />
            {d.upcoming.length + d.receipts.length === 0 ? (
              <p className="mt-4 text-[14px] text-ink-soft">Seus recibos aparecem aqui assim que o dono marcar o pagamento.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--line-light)]">
                {[...d.upcoming, ...d.receipts].map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] capitalize text-ink">{periodLabel(p.period)}</span>
                      <span className="t-caption block text-ink-soft">{p.status === "pago" ? `Pago em ${dateBR(p.paidAt ?? p.dueDate)}` : `Previsto para ${dateBR(p.dueDate)}`}</span>
                    </span>
                    <span className="t-data text-[14px] text-ink">{money(p.total)}</span>
                    {p.status === "pago" ? (
                      <Button size="sm" variant="secondary" href={`/recibo/${p.id}`} external>
                        Recibo
                      </Button>
                    ) : (
                      <Badge tone="info">Agendado</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </StaggerItem>
      </div>
    </Stagger>
  );
}
