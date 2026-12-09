"use client";

import { Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardList, History, PackagePlus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useProducts, stockLevel } from "@/lib/store/products";
import { MOVE_LABEL, stockApi, useStockMovements } from "@/lib/store/stock";
import { minStockOf } from "@/lib/domain/stock";
import { useQueryParam } from "@/lib/useQuery";
import { useVocab } from "@/lib/profile";
import { dateTimeBR, int, money, cn } from "@/lib/format";
import { productProfitPercent, unitProfit } from "@/lib/profit";
import type { Product, StockMovementType } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Drawer, Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Field";
import { Badge, Callout, Card, CountUp, EmptyState, PageHeader, PageSkeleton, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";
import { FilterChips, SearchInput, TableShell, Th, matches, tdClass, trClass } from "@/components/ui/Table";
import { ProfitCell } from "@/components/ui/Profit";
import { useCanSeeCost } from "@/lib/access";
import { LevelGate } from "@/components/layout/LockedModuleModal";
import { MoveForm } from "@/components/features/stock/MoveForm";

const TYPE_TONE: Record<StockMovementType, "sucesso" | "erro" | "aviso" | "info" | "neutral" | "lavanda"> = {
  entrada: "sucesso",
  compra: "sucesso",
  cancelamento: "info",
  saida: "neutral",
  venda: "lavanda",
  perda: "erro",
  ajuste: "aviso",
  inventario: "aviso",
};

function Delta({ n }: { n: number }) {
  return <span className={cn("t-data text-[13px]", n > 0 ? "text-sucesso-ink" : "text-erro-ink")}>{n > 0 ? `+${int(n)}` : `−${int(-n)}`}</span>;
}

function ProductHistory({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const all = useStockMovements();
  const rows = useMemo(() => (product ? all.filter((m) => m.productId === product.id).slice().reverse() : []), [all, product]);
  return (
    <Drawer open={!!product} onClose={onClose} title={product?.name ?? "Histórico"} description={product ? `Saldo atual: ${int(product.stock)} un. · mínimo ${int(minStockOf(product))}` : undefined}>
      {rows.length === 0 ? (
        <EmptyState illustration="box" title="Sem movimentações ainda" description="As vendas, compras e ajustes deste produto vão aparecer aqui." />
      ) : (
        <ol className="space-y-2">
          {rows.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-[14px] border border-[var(--line-light)] px-3.5 py-2.5">
              <Badge tone={TYPE_TONE[m.type]}>{MOVE_LABEL[m.type]}</Badge>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] text-ink">{m.reason}</span>
                <span className="t-caption block text-ink-soft">{dateTimeBR(m.date)}</span>
              </span>
              <span className="text-right">
                <Delta n={m.delta} />
                <span className="t-caption block text-ink-soft">saldo {int(m.balance)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  );
}

function Inventory({ open, onClose, products }: { open: boolean; onClose: () => void; products: Product[] }) {
  const [counted, setCounted] = useState<Record<string, string>>({});
  const changed = products.filter((p) => counted[p.id] !== undefined && counted[p.id] !== "" && Number(counted[p.id]) !== p.stock);
  const save = () => {
    const values = Object.fromEntries(changed.map((p) => [p.id, Number(counted[p.id])]));
    const moves = stockApi.inventory(values);
    toast.success(moves.length ? `Inventário salvo: ${moves.length} produto${moves.length > 1 ? "s" : ""} ajustado${moves.length > 1 ? "s" : ""}` : "Tudo batia. Nenhum ajuste.");
    setCounted({});
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Inventário (contagem)"
      description="Conte o que tem na prateleira e digite. Só muda o que estiver diferente, e tudo fica no histórico."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            {changed.length ? `Ajustar ${changed.length} produto${changed.length > 1 ? "s" : ""}` : "Salvar contagem"}
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-[var(--line-light)]">
        {products.map((p) => {
          const v = counted[p.id];
          const diff = v === undefined || v === "" ? 0 : Math.floor(Number(v)) - p.stock;
          return (
            <li key={p.id} className="flex items-center gap-3 py-2.5">
              <label htmlFor={`inv-${p.id}`} className="min-w-0 flex-1">
                <span className="block truncate text-[14px] text-ink">{p.name}</span>
                <span className="t-caption block text-ink-soft">No sistema: {int(p.stock)} un.</span>
              </label>
              <span className="w-14 text-right">{diff !== 0 && <Delta n={diff} />}</span>
              <Input id={`inv-${p.id}`} type="number" inputMode="numeric" min={0} step={1} placeholder={String(p.stock)} className="t-data w-24" value={v ?? ""} onChange={(e) => setCounted((c) => ({ ...c, [p.id]: e.target.value }))} />
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

type Filter = "todos" | "baixo" | "sem";

function StockInner() {
  const seeCost = useCanSeeCost();
  const loading = useSimulatedLoading();
  const reduce = useReducedMotion();
  const vocab = useVocab();
  const all = useProducts();
  const products = useMemo(() => all.filter((p) => !p.service), [all]);
  const movements = useStockMovements();
  const [ajustar, clearAjustar] = useQueryParam("ajustar");
  // vindo de "Ajustar estoque" (venda sem saldo): abre já no produto certo
  const [move, setMove] = useState<{ productId?: string | null; type?: "entrada" | "ajuste" } | null>(ajustar ? { productId: ajustar, type: "ajuste" } : null);
  const [moveKey, setMoveKey] = useState(0);
  const [history, setHistory] = useState<Product | null>(null);
  const [inventory, setInventory] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");

  const low = products.filter((p) => stockLevel(p) !== "ok").sort((a, b) => a.stock - b.stock);
  const totals = useMemo(
    () => ({
      units: products.reduce((s, p) => s + p.stock, 0),
      value: products.reduce((s, p) => s + p.stock * p.cost, 0),
      potential: products.reduce((s, p) => s + p.stock * unitProfit(p.price, p.cost), 0),
    }),
    [products],
  );
  const rows = products.filter((p) => matches(q, p.name, p.category) && (filter === "todos" || stockLevel(p) === filter));
  const recent = useMemo(() => movements.slice(-12).reverse(), [movements]);
  const productName = (id: string) => all.find((p) => p.id === id)?.name ?? "Produto excluído";

  const openMove = (m: { productId?: string | null; type?: "entrada" | "ajuste" }) => {
    setMoveKey((k) => k + 1);
    setMove(m);
  };
  const closeMove = () => {
    setMove(null);
    if (ajustar) clearAjustar();
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Estoque</SectionTag>}
        first="Meu estoque."
        second="Saldo, entradas e saídas num lugar só."
        actions={
          <div className="flex flex-wrap gap-2">
            <LevelGate module="estoque" level="avancado" title="Inventário" compact>
              <Button variant="secondary" icon={<ClipboardList className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setInventory(true)} disabled={!products.length}>
                Inventário
              </Button>
            </LevelGate>
            <Button variant="primary" icon={<SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />} onClick={() => openMove({})} disabled={!products.length}>
              Movimentar
            </Button>
          </div>
        }
      />

      {products.length === 0 ? (
        <Card>
          <EmptyState
            illustration="box"
            title={`Nenhum ${vocab.product} com estoque ainda`}
            description={`Cadastre um ${vocab.product} com quantidade e ele aparece aqui. Serviços não entram no estoque.`}
            action={
              <Button variant="primary" href="/produtos?novo=1" icon={<PackagePlus className="h-4 w-4" strokeWidth={1.75} />}>
                Cadastrar {vocab.product}
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: "Unidades em estoque", value: totals.units, fmt: (v: number) => `${int(Math.round(v))} un.` },
              { label: "Valor parado (pelo custo)", value: totals.value, fmt: money },
              { label: "Lucro se vender tudo", value: totals.potential, fmt: money },
            ]
              .filter((k) => seeCost || k.label === "Unidades em estoque")
              .map((k) => (
              <Card key={k.label} className="p-5">
                <p className="text-[14px] text-ink-soft">{k.label}</p>
                <p className="t-kpi mt-1">
                  <CountUp value={k.value} format={k.fmt} duration={0.6} />
                </p>
              </Card>
            ))}
          </div>

          <LevelGate module="estoque" level="avancado" title="Alertas de estoque mínimo">
            <AnimatePresence initial={false}>
              {low.length > 0 && (
                <Callout
                  tone="aviso"
                  title={`${low.length} ${low.length > 1 ? "itens abaixo" : "item abaixo"} do mínimo`}
                  action={
                    <>
                      <Button size="sm" variant="secondary" href="/compras?nova=1">
                        Registrar compra
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setFilter("baixo")}>
                        Ver na lista
                      </Button>
                    </>
                  }
                >
                  {low
                    .slice(0, 4)
                    .map((p) => `${p.name} (${int(p.stock)}/${int(minStockOf(p))})`)
                    .join(", ")}
                  {low.length > 4 && ` e mais ${low.length - 4}`}.
                </Callout>
              )}
            </AnimatePresence>
          </LevelGate>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <SearchInput value={q} onChange={setQ} placeholder={`Buscar ${vocab.product} ou categoria`} />
              <FilterChips
                label="Situação"
                value={filter}
                onChange={setFilter}
                items={[
                  { value: "todos", label: "Todos", count: products.length },
                  { value: "baixo", label: "Abaixo do mínimo", count: products.filter((p) => stockLevel(p) === "baixo").length },
                  { value: "sem", label: "Sem estoque", count: products.filter((p) => stockLevel(p) === "sem").length },
                ]}
              />
            </div>
            {rows.length === 0 ? (
              <EmptyState illustration="search" title="Nada por aqui" description="Mude a busca ou o filtro." />
            ) : (
              <TableShell minWidth={760}>
                <thead>
                  <tr className="bg-lav-clara/40">
                    <Th>{vocab.Product}</Th>
                    <Th align="right">Saldo</Th>
                    <Th align="right">Mínimo</Th>
                    <Th>Situação</Th>
                    {seeCost && <Th align="right">Lucro por un.</Th>}
                    <Th align="right">
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p, i) => {
                    const level = stockLevel(p);
                    return (
                      <motion.tr key={p.id} className={trClass} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : Math.min(i, 12) * 0.02 }}>
                        <td className={tdClass}>
                          <span className="block text-ink">{p.name}</span>
                          <span className="t-caption text-ink-soft">{p.category}</span>
                        </td>
                        <td className={cn(tdClass, "t-data text-right")}>{int(p.stock)}</td>
                        <td className={cn(tdClass, "t-data text-right text-ink-soft")}>{int(minStockOf(p))}</td>
                        <td className={tdClass}>
                          {level === "ok" ? <Badge tone="sucesso">Ok</Badge> : level === "baixo" ? <Badge tone="aviso">Baixo</Badge> : <Badge tone="erro">Sem estoque</Badge>}
                        </td>
                        {seeCost && (
                          <td className={cn(tdClass, "text-right")}>
                            <ProfitCell profit={unitProfit(p.price, p.cost)} percent={productProfitPercent(p.price, p.cost)} />
                          </td>
                        )}
                        <td className={tdClass}>
                          <div className="flex justify-end gap-1">
                            <Button size="icon-sm" variant="ghost" aria-label={`Dar entrada em ${p.name}`} title="Entrada" onClick={() => openMove({ productId: p.id, type: "entrada" })}>
                              <ArrowDownToLine className="h-4 w-4" strokeWidth={1.75} />
                            </Button>
                            <Button size="icon-sm" variant="ghost" aria-label={`Ajustar ${p.name}`} title="Ajustar" onClick={() => openMove({ productId: p.id, type: "ajuste" })}>
                              <ArrowUpFromLine className="h-4 w-4" strokeWidth={1.75} />
                            </Button>
                            <LevelGate module="estoque" level="avancado" title="Histórico" compact>
                              <Button size="icon-sm" variant="ghost" aria-label={`Histórico de ${p.name}`} title="Histórico" onClick={() => setHistory(p)}>
                                <History className="h-4 w-4" strokeWidth={1.75} />
                              </Button>
                            </LevelGate>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </TableShell>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="t-h5 text-ink">Últimas movimentações</h2>
            {recent.length === 0 ? (
              <p className="mt-3 text-[14px] text-ink-soft">Quando você vender, comprar ou ajustar, aparece aqui. Vendas baixam sozinhas e cancelamentos devolvem.</p>
            ) : (
              <ol className="mt-4 grid gap-2 md:grid-cols-2">
                {recent.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-[14px] border border-[var(--line-light)] bg-white px-3.5 py-2.5">
                    <Badge tone={TYPE_TONE[m.type]}>{MOVE_LABEL[m.type]}</Badge>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-ink">{productName(m.productId)}</span>
                      <span className="t-caption block truncate text-ink-soft">
                        {m.reason} · {dateTimeBR(m.date)}
                      </span>
                    </span>
                    <Delta n={m.delta} />
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </>
      )}

      <MoveForm key={moveKey} open={!!move} onClose={closeMove} productId={move?.productId} type={move?.type} />
      <ProductHistory product={history ? (all.find((p) => p.id === history.id) ?? history) : null} onClose={() => setHistory(null)} />
      <Inventory open={inventory} onClose={() => setInventory(false)} products={products} />
    </div>
  );
}

export default function StockPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StockInner />
    </Suspense>
  );
}
