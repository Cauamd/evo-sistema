"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { salesApi, useAllSales } from "@/lib/store/sales";
import { useCustomers } from "@/lib/store/customers";
import { useQueryParam } from "@/lib/useQuery";
import { dateBR, dateTimeBR, int, money, cn } from "@/lib/format";
import type { Sale } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Avatar, Badge, Card, ConfirmDialog, CountUp, EmptyState, PageHeader, PageSkeleton, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";
import { FilterChips, SearchInput, SortHeader, TableShell, Th, matches, tdClass, trClass, useSort } from "@/components/ui/Table";
import { SaleForm } from "@/components/features/sales/SaleForm";
import { ProfitCell, ProfitLine } from "@/components/ui/Profit";
import { useCanSeeCost } from "@/lib/access";
import { useHasFeature } from "@/lib/store/ui";
import { useLockModal } from "@/components/layout/LockedModuleModal";
import { ChargeModal } from "@/components/features/charges/ChargeParts";
import { useCharges } from "@/lib/store/charges";
import { Lock, QrCode } from "lucide-react";
import { sumProfit, sumSalesProfit } from "@/lib/profit";

type Period = "7" | "30" | "mes" | "tudo";

function StatusBadge({ sale, className }: { sale: Sale; className?: string }) {
  if (sale.canceledAt)
    return (
      <Badge tone="neutral" className={className}>
        Cancelada
      </Badge>
    );
  return (
    <Badge tone={sale.status === "recebida" ? "sucesso" : "aviso"} className={className}>
      {sale.status === "recebida" ? "Recebida" : "A receber"}
    </Badge>
  );
}

function SaleDetail({ sale, onClose, customerName }: { sale: Sale | null; onClose: () => void; customerName: (id: string) => string }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [charging, setCharging] = useState(false);
  const canCharge = useHasFeature("cobranca");
  const openFeature = useLockModal((s) => s.openFeature);
  const hasCharge = useCharges((s) => !!sale && s.charges.some((c) => c.saleId === sale.id && c.status === "pendente"));
  return (
    <>
    <Modal
      open={!!sale}
      onClose={onClose}
      size="md"
      title={sale ? `Venda #${sale.code}` : "Venda"}
      description={sale ? dateTimeBR(sale.date) : undefined}
      footer={
        sale && (
          <>
            {!sale.canceledAt && (
              <Button variant="ghost" className="hover:text-erro-ink sm:mr-auto" onClick={() => setConfirmCancel(true)}>
                Cancelar venda
              </Button>
            )}
            <Button variant="secondary" href={`/clientes/${sale.customerId}`} onClick={onClose}>
              Ver cliente
            </Button>
            {sale.status === "a-receber" && !sale.canceledAt && !hasCharge && (
              <Button
                variant="secondary"
                icon={canCharge ? <QrCode className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-4 w-4" strokeWidth={1.75} />}
                onClick={() => (canCharge ? setCharging(true) : openFeature("cobranca"))}
              >
                Cobrar
              </Button>
            )}
            {sale.status === "a-receber" && !sale.canceledAt && (
              <Button
                variant="dark"
                onClick={() => {
                  salesApi.setStatus(sale.id, "recebida");
                  toast.success("Pagamento recebido", {
                    description: `Venda #${sale.code}`,
                    action: { label: "Desfazer", onClick: () => salesApi.setStatus(sale.id, "a-receber") },
                  });
                  onClose();
                }}
              >
                Marcar como recebida
              </Button>
            )}
          </>
        )
      }
    >
      {sale && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-[14px] bg-lav-clara px-4 py-3">
            <Avatar name={customerName(sale.customerId)} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-ink">{customerName(sale.customerId)}</p>
              <p className="t-caption text-ink-soft">Cliente</p>
            </div>
            <StatusBadge sale={sale} />
          </div>
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[420px] text-[14px]">
              <thead>
                <tr className="text-[12px] text-ink-soft">
                  <th scope="col" className="py-2 text-left font-normal">Produto</th>
                  <th scope="col" className="py-2 text-right font-normal">Qtd.</th>
                  <th scope="col" className="py-2 text-right font-normal">Preço unit.</th>
                  <th scope="col" className="py-2 text-right font-normal">Subtotal</th>
                  <th scope="col" className="py-2 text-right font-normal">Lucro</th>
                </tr>
              </thead>
              <tbody>
                {sale.items.map((it, i) => (
                  <tr key={i} className="border-t border-[var(--line-light)]">
                    <td className="py-2.5 pr-3 text-ink">{it.name}</td>
                    <td className="t-data py-2.5 text-right text-[13px]">{int(it.qty)} un.</td>
                    <td className="t-data py-2.5 text-right text-[13px]">{money(it.unitPrice)}</td>
                    <td className="t-data py-2.5 text-right text-[13px]">{money(it.qty * it.unitPrice)}</td>
                    <td className="py-2.5 pl-3 text-right text-[13px]">
                      {(() => {
                        const p = sumProfit([it]);
                        return <ProfitCell profit={p.profit} percent={p.percent} />;
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-indigo/20">
                  <td colSpan={3} className="pt-3 text-right text-ink-soft">
                    Total
                  </td>
                  <td className="t-data pt-3 text-right text-[16px] font-medium text-ink">{money(sale.total)}</td>
                  <td className="pt-3 pl-3 text-right text-[13px]">
                    {(() => {
                      const p = sumProfit(sale.items);
                      return <ProfitCell profit={p.profit} percent={p.percent} />;
                    })()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Modal>
    <ConfirmDialog
      open={confirmCancel}
      onClose={() => setConfirmCancel(false)}
      onConfirm={() => {
        if (!sale) return;
        salesApi.cancel(sale.id);
        toast.success(`Venda #${sale.code} cancelada`, { description: "O estoque voltou e o valor saiu do caixa aberto." });
        onClose();
      }}
      title={sale ? `Cancelar a venda #${sale.code}?` : "Cancelar venda?"}
      description="Os produtos voltam para o estoque e a venda sai dos totais e relatórios."
      impact={sale?.status === "recebida" ? "Se ela entrou no caixa aberto, o valor sai como estorno. Devolva o dinheiro ao cliente por fora." : undefined}
      confirmLabel="Cancelar venda"
    />
    {sale && charging && (
      <ChargeModal
        open
        onClose={() => setCharging(false)}
        preset={{ customerId: sale.customerId, amount: sale.total, description: `Venda #${sale.code}`, saleId: sale.id }}
      />
    )}
    </>
  );
}

function SalesInner() {
  const loading = useSimulatedLoading();
  const sales = useAllSales();
  const customers = useCustomers();
  const [nova, clearNova] = useQueryParam("nova");
  const [clienteParam, clearCliente] = useQueryParam("cliente");
  const [formOpen, setFormOpen] = useState(false);
  const [initialCustomer, setInitialCustomer] = useState<string | null>(null);
  const [detail, setDetail] = useState<Sale | null>(null);
  const seeCost = useCanSeeCost();
  const [q, setQ] = useState("");
  const [period, setPeriod] = useState<Period>("30");

  useEffect(() => {
    if (nova || clienteParam) {
      setInitialCustomer(clienteParam);
      setFormOpen(true);
      if (nova) clearNova();
      else if (clienteParam) clearCliente();
    }
  }, [nova, clienteParam, clearNova, clearCliente]);

  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? "Cliente excluído";

  const filtered = useMemo(() => {
    const now = new Date();
    const from =
      period === "7" ? +now - 7 * 86_400_000 : period === "30" ? +now - 30 * 86_400_000 : period === "mes" ? +new Date(now.getFullYear(), now.getMonth(), 1) : 0;
    return sales.filter((s) => +new Date(s.date) >= from && matches(q, customerName(s.customerId), `#${s.code}`, String(s.code), ...s.items.map((i) => i.name)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales, customers, q, period]);
  const { sorted, key, dir, toggle } = useSort(
    filtered,
    "date",
    { date: (s) => s.date, customer: (s) => customerName(s.customerId), total: (s) => s.total, profit: (s) => sumProfit(s.items).profit },
    "desc",
  );
  const valid = filtered.filter((s) => !s.canceledAt);
  const total = valid.reduce((s, x) => s + x.total, 0);
  const periodProfit = sumSalesProfit(valid);
  const shown = sorted.slice(0, 80);

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag n={3}>Vendas</SectionTag>}
        first="Minhas vendas."
        second="Registre e acompanhe cada uma."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={() => (setInitialCustomer(null), setFormOpen(true))}>
            Registrar venda
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Vendas no período", value: valid.length, fmt: (v: number) => int(Math.round(v)) },
          { label: "Total vendido", value: total, fmt: money },
          { label: "Ticket médio", value: valid.length ? total / valid.length : 0, fmt: money },
        ].map((k) => (
          <Card key={k.label} className="p-5">
            <p className="text-[14px] text-ink-soft">{k.label}</p>
            <p className="t-kpi mt-1">
              <CountUp value={k.value} format={k.fmt} duration={0.6} />
            </p>
            {k.label === "Total vendido" && valid.length > 0 && <ProfitLine profit={periodProfit.profit} percent={periodProfit.percent} className="mt-1 text-[13px]" />}
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Buscar cliente, produto ou nº da venda" />
          <FilterChips
            label="Período"
            value={period}
            onChange={setPeriod}
            items={[
              { value: "7", label: "7 dias" },
              { value: "30", label: "30 dias" },
              { value: "mes", label: "Este mês" },
              { value: "tudo", label: "Tudo" },
            ]}
          />
        </div>
        {sales.length === 0 ? (
          <EmptyState illustration="receipt" title="Nenhuma venda ainda" description="Registre a primeira: escolha o cliente, os produtos e pronto." action={<Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>Registrar venda</Button>} />
        ) : sorted.length === 0 ? (
          <EmptyState illustration="search" title="Nenhuma venda nesse filtro" description="Tente um período maior ou outra busca." action={<Button variant="secondary" onClick={() => (setQ(""), setPeriod("tudo"))}>Ver todas</Button>} />
        ) : (
          <>
            <div className="hidden md:block">
              <TableShell minWidth={860}>
                <thead>
                  <tr>
                    <SortHeader label="Data" active={key === "date"} dir={dir} onClick={() => toggle("date")} className="pl-5" />
                    <SortHeader label="Cliente" active={key === "customer"} dir={dir} onClick={() => toggle("customer")} />
                    <Th>Itens</Th>
                    <Th>Status</Th>
                    <SortHeader label="Total" active={key === "total"} dir={dir} onClick={() => toggle("total")} align="right" />
                    {seeCost && <SortHeader label="Lucro" active={key === "profit"} dir={dir} onClick={() => toggle("profit")} align="right" />}
                    <Th className="pr-5">
                      <span className="sr-only">Abrir</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {shown.map((s) => (
                      <motion.tr key={s.id} layout="position" initial={{ opacity: 0, backgroundColor: "rgba(95,99,242,.12)" }} animate={{ opacity: 1, backgroundColor: "rgba(95,99,242,0)" }} transition={{ duration: 0.8 }} className={cn(trClass, "cursor-pointer")} onClick={() => setDetail(s)}>
                        <td className={cn(tdClass, "pl-5")}>
                          <span className="t-data block text-[13px] text-ink">{dateBR(s.date)}</span>
                          <span className="t-data block text-[12px] text-ink-soft">#{s.code}</span>
                        </td>
                        <td className={tdClass}>
                          <span className="flex items-center gap-2.5">
                            <Avatar name={customerName(s.customerId)} size={30} />
                            <span className="max-w-[200px] truncate text-ink">{customerName(s.customerId)}</span>
                          </span>
                        </td>
                        <td className={cn(tdClass, "max-w-[260px]")}>
                          <span className="block truncate text-ink-soft">{s.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</span>
                        </td>
                        <td className={tdClass}>
                          <StatusBadge sale={s} />
                        </td>
                        <td className={cn(tdClass, "t-data text-right text-[13px] font-medium text-ink")}>{money(s.total)}</td>
                        {seeCost && (
                          <td className={cn(tdClass, "text-right text-[13px]")}>
                            {(() => {
                              const p = sumProfit(s.items);
                              return <ProfitCell profit={p.profit} percent={p.percent} />;
                            })()}
                          </td>
                        )}
                        <td className={cn(tdClass, "pr-5 text-right")}>
                          <button onClick={(e) => (e.stopPropagation(), setDetail(s))} aria-label={`Abrir venda ${s.code}`} className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-soft hover:bg-indigo/[0.07] hover:text-ink">
                            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </TableShell>
            </div>
            <ul className="divide-y divide-[var(--line-light)] border-t border-[var(--line-light)] md:hidden">
              {shown.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setDetail(s)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                    <Avatar name={customerName(s.customerId)} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ink">{customerName(s.customerId)}</span>
                      <span className="t-data block text-[12px] text-ink-soft">
                        {dateBR(s.date)} · #{s.code}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="t-data block text-[13px] text-ink">{money(s.total)}</span>
                      {(() => {
                        const p = sumProfit(s.items);
                        return <ProfitLine profit={p.profit} percent={p.percent} label="" className="block text-[11px]" />;
                      })()}
                      <StatusBadge sale={s} className="mt-1" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {sorted.length > shown.length && (
              <p className="t-caption border-t border-[var(--line-light)] px-5 py-3 text-ink-soft">
                Mostrando as {shown.length} mais recentes de {sorted.length}. Para ver tudo, use o{" "}
                <Link href="/relatorio-vendas" className="text-indigo underline underline-offset-4">
                  Relatório de Vendas
                </Link>
                .
              </p>
            )}
          </>
        )}
      </Card>

      <SaleForm open={formOpen} onClose={() => setFormOpen(false)} initialCustomerId={initialCustomer} />
      <SaleDetail sale={detail ? (sales.find((x) => x.id === detail.id) ?? detail) : null} onClose={() => setDetail(null)} customerName={customerName} />
    </div>
  );
}

export default function SalesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SalesInner />
    </Suspense>
  );
}
