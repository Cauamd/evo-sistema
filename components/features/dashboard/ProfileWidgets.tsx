"use client";

import Link from "next/link";
import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BellRing, Boxes, HandCoins, KanbanSquare, TrendingUp, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import { useDB } from "@/lib/store/db";
import { useSales } from "@/lib/store/sales";
import { useOpenCash } from "@/lib/store/cash";
import { useEmployees, useTeamPayments } from "@/lib/store/team";
import { useProfile } from "@/lib/store/profile";
import { useHasModule } from "@/lib/store/ui";
import { stockLevelOf } from "@/lib/domain/stock";
import { cashSummary } from "@/lib/domain/cash";
import { paymentReminders, periodOf } from "@/lib/domain/payroll";
import { sumSalesProfit } from "@/lib/profit";
import { dashboardWidgets, useVocab, type WidgetId } from "@/lib/profile";
import { STAGES } from "@/lib/store/customers";
import { int, money, cn } from "@/lib/format";
import { profitPct } from "@/components/ui/Profit";
import { Callout } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import type { ModuleId } from "@/lib/types";

interface W {
  id: WidgetId;
  module: ModuleId;
  icon: LucideIcon;
  title: string;
  value: string;
  sub: string;
  href: string;
  tone?: "aviso" | "ok";
}

/** "Para o seu negócio": widgets escolhidos pelas dores do onboarding */
export function ProfileWidgets() {
  const reduce = useReducedMotion();
  const vocab = useVocab();
  const pains = useProfile((s) => s.pains);
  const channels = useProfile((s) => s.salesChannels);
  const teamSize = useProfile((s) => s.teamSize);
  const products = useDB((s) => s.products);
  const customers = useDB((s) => s.customers);
  const allSales = useDB((s) => s.sales);
  const sales = useSales();
  const cash = useOpenCash();
  const employees = useEmployees();
  const payments = useTeamPayments();
  const hasEquipe = useHasModule("equipe");
  const ids = dashboardWidgets({ pains, salesChannels: channels, teamSize });
  const reminders = hasEquipe ? paymentReminders(employees, payments) : [];

  const widgets = useMemo(() => {
    const period = periodOf(new Date());
    const out: Record<WidgetId, W> = {
      estoque: (() => {
        const low = products.filter((p) => stockLevelOf(p) !== "ok");
        return { id: "estoque", module: "estoque", icon: Boxes, title: "Estoque", value: low.length ? `${low.length} abaixo do mínimo` : "Tudo em dia", sub: low.length ? low.slice(0, 2).map((p) => p.name).join(", ") : `${int(products.filter((p) => !p.service).length)} itens controlados`, href: "/estoque", tone: low.length ? "aviso" : "ok" };
      })(),
      lucro: (() => {
        const p = sumSalesProfit(sales.filter((s) => periodOf(s.date) === period));
        return { id: "lucro", module: "relatorio-vendas", icon: TrendingUp, title: "Lucro do mês", value: money(p.profit), sub: `${profitPct(p.percent)} sobre ${money(p.revenue)} vendidos`, href: "/relatorio-vendas" };
      })(),
      "a-receber": (() => {
        const open = sales.filter((s) => s.status === "a-receber");
        return { id: "a-receber", module: "vendas", icon: HandCoins, title: "A receber", value: money(open.reduce((s, x) => s + x.total, 0)), sub: open.length ? `${open.length} venda${open.length > 1 ? "s" : ""} esperando pagamento` : "Ninguém devendo", href: "/vendas", tone: open.length ? "aviso" : "ok" };
      })(),
      funil: (() => {
        const talking = customers.filter((c) => c.stage === "conversando").length;
        return { id: "funil", module: "funil", icon: KanbanSquare, title: `Funil de ${vocab.customers}`, value: `${talking} conversando`, sub: `${customers.length} ${vocab.customers} no total · ${STAGES.length} etapas`, href: "/funil" };
      })(),
      equipe: (() => {
        const next = payments.filter((p) => p.status === "agendado" || p.status === "aguardando-aprovacao").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
        return { id: "equipe", module: "equipe", icon: UsersRound, title: "Equipe", value: next ? money(next.total) : `${employees.filter((e) => e.active).length} ativos`, sub: next ? `Próximo: ${next.employeeName.split(" ")[0]}` : "Nenhum pagamento na agenda", href: "/equipe" };
      })(),
      caixa: (() => {
        if (!cash) return { id: "caixa", module: "caixa", icon: Wallet, title: "Caixa", value: "Fechado", sub: "Abra para as vendas caírem sozinhas", href: "/caixa?abrir=1", tone: "aviso" };
        const s = cashSummary(cash, allSales);
        return { id: "caixa", module: "caixa", icon: Wallet, title: "Caixa aberto", value: money(s.sales - s.refunds), sub: `Lucro ${money(s.profit.profit)} · gaveta ${money(s.expectedCash)}`, href: "/caixa" };
      })(),
    };
    return ids.map((id) => out[id]);
  }, [ids, products, sales, allSales, customers, cash, employees, payments, vocab]);

  return (
    <div className="space-y-3">
      {reminders.slice(0, 2).map((r) => (
        <Callout
          key={r.employee.id}
          tone="aviso"
          title={`${r.when === "hoje" ? "Hoje" : "Amanhã"} é dia de pagar ${r.employee.name.split(" ")[0]}. Quer que eu prepare?`}
          action={
            <Button size="sm" variant="secondary" href="/equipe" icon={<BellRing className="h-4 w-4" strokeWidth={1.75} />}>
              Preparar pagamento
            </Button>
          }
        />
      ))}
      <section aria-labelledby="pw-title">
        <h2 id="pw-title" className="t-caption mb-2 text-ink-soft">
          Para o seu negócio
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {widgets.map((w, i) => (
            <motion.div key={w.id} initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : i * 0.05 }}>
              <WidgetCard w={w} />
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}

function WidgetCard({ w }: { w: W }) {
  const allowed = useHasModule(w.module);
  const Icon = w.icon;
  return (
    <Link
      href={allowed ? w.href : "/planos"}
      className="group flex h-full items-start gap-3 rounded-card border border-[var(--line-light)] bg-white p-4 shadow-[var(--shadow-soft-sm)] transition-[border-color,box-shadow] hover:border-[var(--line-light-hover)] hover:shadow-[var(--shadow-soft-md)]"
    >
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-ctl", w.tone === "aviso" ? "bg-[#FFF8E5] text-aviso-ink" : "bg-lav-clara text-indigo")}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="t-caption block text-ink-soft">{w.title}</span>
        <span className="t-data block truncate text-[17px] text-ink">{allowed ? w.value : "Disponível no plano"}</span>
        <span className="t-caption block truncate text-ink-soft">{allowed ? w.sub : "Toque para ver os planos"}</span>
      </span>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}
