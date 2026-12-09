"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeftRight, Building2, Crown, Pencil, Plus, Trophy, Trash2 } from "lucide-react";
import { MAX_UNITS, UnitError, stockByUnit, unitOfSale, unitsApi, useUnits, type Unit } from "@/lib/store/units";
import { useDB } from "@/lib/store/db";
import { useProducts } from "@/lib/store/products";
import { useTeam } from "@/lib/store/team";
import { useCanSeeCost, currentActor } from "@/lib/access";
import { sumSalesProfit } from "@/lib/profit";
import { usePeriod, inMonth } from "@/lib/insights";
import { MONTHS, dateTimeBR, int, money, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { Badge, Card, CardHeader, ConfirmDialog, EmptyState, PageHeader, PageSkeleton, SectionTag, Stagger, StaggerItem, useSimulatedLoading } from "@/components/ui/primitives";
import { SearchInput, TableShell, Th, matches, tdClass, trClass } from "@/components/ui/Table";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";

const unitSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome para a unidade"),
  address: z.string().trim().min(5, "Digite o endereço"),
  manager: z.string().trim().min(2, "Quem é o responsável?"),
});
type UnitValues = z.infer<typeof unitSchema>;

function UnitForm({ unit, onClose }: { unit: Unit | null; onClose: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UnitValues>({ resolver: zodResolver(unitSchema), defaultValues: unit ?? { name: "", address: "", manager: "" } });
  return (
    <Modal
      open
      onClose={onClose}
      title={unit ? "Editar unidade" : "Nova unidade"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="unit-form" loading={isSubmitting}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        id="unit-form"
        noValidate
        className="space-y-4"
        onSubmit={handleSubmit((v) => {
          try {
            if (unit) unitsApi.update(unit.id, v);
            else unitsApi.create(v);
            toast.success(unit ? "Unidade salva" : `${v.name} cadastrada`);
            onClose();
          } catch (e) {
            toast.error(e instanceof UnitError ? e.message : "Não deu para salvar.");
          }
        })}
      >
        <Field label="Nome" htmlFor="un-name" error={errors.name?.message}>
          <Input id="un-name" data-autofocus placeholder="Loja Centro" invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label="Endereço" htmlFor="un-addr" error={errors.address?.message}>
          <Input id="un-addr" invalid={!!errors.address} {...register("address")} />
        </Field>
        <Field label="Responsável" htmlFor="un-man" error={errors.manager?.message}>
          <Input id="un-man" invalid={!!errors.manager} {...register("manager")} />
        </Field>
      </form>
    </Modal>
  );
}

function TransferModal({ productId, onClose }: { productId: string; onClose: () => void }) {
  const products = useProducts();
  const units = useUnits((s) => s.units);
  const allocations = useUnits((s) => s.allocations);
  const [pid, setPid] = useState(productId);
  const [from, setFrom] = useState(units[0]?.id ?? "");
  const [to, setTo] = useState(units[1]?.id ?? "");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const p = products.find((x) => x.id === pid);
  const by = p ? stockByUnit(p, units, allocations) : {};
  return (
    <Modal
      open
      onClose={onClose}
      title="Transferir estoque"
      description="Leva mercadoria de uma unidade para a outra. Fica registrado no histórico."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              try {
                if (!p) return;
                unitsApi.transfer(p, from, to, qty, note, currentActor().name);
                toast.success(`${int(qty)} un. transferidas`, { description: p.name });
                onClose();
              } catch (e) {
                setErr(e instanceof UnitError ? e.message : "Não deu para transferir.");
              }
            }}
          >
            Transferir
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Produto" htmlFor="tr-p" className="sm:col-span-2">
          <Select id="tr-p" value={pid} onChange={(e) => setPid(e.target.value)}>
            {products
              .filter((x) => !x.service)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Sai de" htmlFor="tr-from" hint={`Tem ${int(by[from] ?? 0)} un.`}>
          <Select id="tr-from" value={from} onChange={(e) => setFrom(e.target.value)}>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vai para" htmlFor="tr-to" hint={`Tem ${int(by[to] ?? 0)} un.`}>
          <Select id="tr-to" value={to} onChange={(e) => setTo(e.target.value)}>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Quantidade" htmlFor="tr-q" error={err}>
          <Input id="tr-q" type="number" min={1} step={1} className="t-data" value={qty} onChange={(e) => setQty(Number(e.target.value))} invalid={!!err} />
        </Field>
        <Field label="Observação" htmlFor="tr-n" optional>
          <Input id="tr-n" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: reposição da vitrine" />
        </Field>
      </div>
    </Modal>
  );
}

function Consolidated() {
  const units = useUnits((s) => s.units);
  const sales = useDB((s) => s.sales);
  const employees = useTeam((s) => s.employees);
  const seeCost = useCanSeeCost();
  const { month, year } = usePeriod();
  const rows = useMemo(() => {
    const valid = sales.filter((s) => !s.canceledAt && inMonth(s.date, month, year));
    return units
      .map((u) => {
        const mine = valid.filter((s) => unitOfSale(s, units) === u.id);
        const revenue = mine.reduce((a, s) => a + s.total, 0);
        const today = new Date().toDateString();
        const cashToday = mine.filter((s) => s.status === "recebida" && new Date(s.date).toDateString() === today).reduce((a, s) => a + s.total, 0);
        const products = new Map<string, number>();
        for (const s of mine) for (const it of s.items) products.set(it.name, (products.get(it.name) ?? 0) + it.qty * it.unitPrice);
        const top = [...products].sort((a, b) => b[1] - a[1]).slice(0, 3);
        return { unit: u, revenue, count: mine.length, ticket: mine.length ? revenue / mine.length : 0, profit: sumSalesProfit(mine).profit, cashToday, top, staff: employees.filter((e) => e.unitId === u.id && e.active).length };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [sales, units, employees, month, year]);
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  const total = rows.reduce((a, r) => a + r.revenue, 0);

  return (
    <Card className="p-5 sm:p-6">
      <CardHeader icon={<Trophy className="h-[18px] w-[18px]" strokeWidth={1.75} />} title={`Visão consolidada · ${MONTHS[month]} ${year}`} subtitle={`Somando as unidades: ${money(total)}${seeCost ? ` · lucro ${money(rows.reduce((a, r) => a + r.profit, 0))}` : ""}`} />
      {total === 0 ? (
        <EmptyState illustration="chart" title="Nenhuma venda neste mês" description="Quando as unidades venderem, o comparativo aparece aqui." className="py-8" />
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {rows.map((r, i) => (
            <div key={r.unit.id} className="rounded-[16px] border border-[var(--line-light)] bg-white p-4">
              <div className="flex items-center gap-2">
                {i === 0 && <Crown className="h-4 w-4 text-aviso-ink" strokeWidth={1.75} aria-label="Primeira no ranking" />}
                <p className="t-h6 text-ink">
                  {i + 1}º · {r.unit.name}
                </p>
              </div>
              <p className="t-kpi mt-2 text-ink">{money(r.revenue)}</p>
              <div className="mt-2 h-2 rounded-full bg-indigo/10" aria-hidden>
                <div className="h-2 rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(r.revenue / max) * 100}%` }} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                <div>
                  <dt className="text-ink-soft">Vendas</dt>
                  <dd className="t-data text-ink">{int(r.count)}</dd>
                </div>
                <div>
                  <dt className="text-ink-soft">Ticket médio</dt>
                  <dd className="t-data text-ink">{money(r.ticket)}</dd>
                </div>
                {seeCost && (
                  <div>
                    <dt className="text-ink-soft">Lucro</dt>
                    <dd className={cn("t-data", r.profit > 0 ? "text-sucesso-ink" : "text-erro-ink")}>{money(r.profit)}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-ink-soft">Caixa de hoje</dt>
                  <dd className="t-data text-ink">{money(r.cashToday)}</dd>
                </div>
                <div>
                  <dt className="text-ink-soft">Equipe ativa</dt>
                  <dd className="t-data text-ink">{r.staff}</dd>
                </div>
              </dl>
              {r.top.length > 0 && (
                <p className="t-caption mt-3 text-ink-soft">
                  Mais vendidos: {r.top.map(([n]) => n).join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function UnitsInner() {
  const units = useUnits((s) => s.units);
  const allocations = useUnits((s) => s.allocations);
  const transfers = useUnits((s) => s.transfers);
  const products = useProducts();
  const [form, setForm] = useState<{ unit: Unit | null } | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Unit | null>(null);
  const [transfer, setTransfer] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const stocked = products.filter((p) => !p.service && matches(q, p.name, p.category));

  return (
    <Stagger className="space-y-5">
      <StaggerItem>
        <PageHeader
          tag={<SectionTag>Minha empresa</SectionTag>}
          first="Unidades."
          second="Duas lojas, um painel só."
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setTransfer(stocked[0]?.id ?? products[0]?.id ?? "")} disabled={units.length < 2 || !products.length}>
                Transferir estoque
              </Button>
              <Button variant="primary" icon={<Plus className="h-4 w-4" strokeWidth={2} />} onClick={() => (units.length >= MAX_UNITS ? setLimitOpen(true) : setForm({ unit: null }))}>
                Nova unidade
              </Button>
            </div>
          }
        />
      </StaggerItem>

      <StaggerItem className="grid gap-4 md:grid-cols-2">
        {units.map((u) => (
          <Card key={u.id} className="flex items-start gap-3 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl bg-lav-clara text-indigo">
              <Building2 className="h-5 w-5" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="t-h6 text-ink">{u.name}</p>
              <p className="text-[14px] text-ink-soft">{u.address}</p>
              <p className="t-caption text-ink-soft">Responsável: {u.manager}</p>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" aria-label={`Editar ${u.name}`} onClick={() => setForm({ unit: u })} icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />} />
              <Button size="sm" variant="ghost" aria-label={`Excluir ${u.name}`} onClick={() => setToDelete(u)} icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} disabled={units.length <= 1} />
            </div>
          </Card>
        ))}
      </StaggerItem>

      <StaggerItem>
        <Consolidated />
      </StaggerItem>

      <StaggerItem>
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <CardHeader title="Estoque por unidade" subtitle="O total é o mesmo do módulo Estoque, dividido entre as lojas." />
            <SearchInput value={q} onChange={setQ} placeholder="Buscar produto" id="un-busca" className="w-full sm:w-64" />
          </div>
          {stocked.length === 0 ? (
            <EmptyState illustration="box" title="Nenhum produto com estoque" className="py-8" />
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              <TableShell minWidth={560}>
                <thead className="sticky top-0 z-10 bg-white">
                  <tr>
                    <Th className="pl-5">Produto</Th>
                    {units.map((u) => (
                      <Th key={u.id} align="right">
                        {u.name}
                      </Th>
                    ))}
                    <Th align="right">Total</Th>
                    <Th className="pr-5">
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {stocked.map((p) => {
                    const by = stockByUnit(p, units, allocations);
                    return (
                      <tr key={p.id} className={trClass}>
                        <td className={cn(tdClass, "pl-5 text-ink")}>{p.name}</td>
                        {units.map((u) => (
                          <td key={u.id} className={cn(tdClass, "t-data text-right", (by[u.id] ?? 0) <= 0 && "text-erro-ink")}>
                            {int(by[u.id] ?? 0)}
                          </td>
                        ))}
                        <td className={cn(tdClass, "t-data text-right font-medium")}>{int(p.stock)}</td>
                        <td className={cn(tdClass, "pr-5 text-right")}>
                          <Button size="sm" variant="ghost" onClick={() => setTransfer(p.id)} disabled={units.length < 2} aria-label={`Transferir ${p.name}`} icon={<ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} />} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableShell>
            </div>
          )}
        </Card>
      </StaggerItem>

      <StaggerItem>
        <Card className="p-5 sm:p-6">
          <CardHeader icon={<ArrowLeftRight className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Histórico de transferências" />
          {transfers.length === 0 ? (
            <p className="mt-4 text-[14px] text-ink-soft">Nenhuma transferência ainda. Quando uma loja precisar de mercadoria da outra, é por aqui.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line-light)]">
              {transfers.slice(0, 30).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[14px]">
                  <Badge tone="lavanda">{int(t.qty)} un.</Badge>
                  <span className="text-ink">{t.productName}</span>
                  <span className="text-ink-soft">
                    {units.find((u) => u.id === t.from)?.name ?? "?"} → {units.find((u) => u.id === t.to)?.name ?? "?"}
                  </span>
                  <span className="t-caption ml-auto text-ink-soft">
                    {t.by} · {dateTimeBR(t.date)}
                    {t.note && ` · ${t.note}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </StaggerItem>

      {form && <UnitForm unit={form.unit} onClose={() => setForm(null)} />}
      {transfer !== null && <TransferModal productId={transfer} onClose={() => setTransfer(null)} />}
      <Modal
        open={limitOpen}
        onClose={() => setLimitOpen(false)}
        size="sm"
        title={`O Deluxe inclui até ${MAX_UNITS} unidades`}
        description="Com duas lojas você já tem estoque, caixa, vendas e equipe separados, e um painel que soma tudo."
        footer={
          <Button variant="primary" href="/suporte" onClick={() => setLimitOpen(false)}>
            Falar com a Evo sobre mais unidades
          </Button>
        }
      >
        <p className="text-[14px] leading-6 text-ink-soft">Precisa de uma terceira? Fale com a gente: montamos um plano sob medida. Enquanto isso, dá para editar uma unidade existente.</p>
      </Modal>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          try {
            if (toDelete) unitsApi.remove(toDelete.id);
            toast("Unidade excluída");
          } catch (e) {
            toast.error(e instanceof UnitError ? e.message : "Não deu para excluir.");
          }
        }}
        title={`Excluir ${toDelete?.name ?? ""}?`}
        description="As vendas antigas continuam no histórico. O estoque dela passa para a outra unidade."
      />
    </Stagger>
  );
}

export default function UnitsPage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton variant="dashboard" />;
  return (
    <FeaturePreview feature="filiais">
      <UnitsInner />
    </FeaturePreview>
  );
}
