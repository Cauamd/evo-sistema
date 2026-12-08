"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { stockApi, StockMoveError, MOVE_LABEL, type ManualMove } from "@/lib/store/stock";
import { useProducts } from "@/lib/store/products";
import { fromInputDate, int, toInputDate, cn } from "@/lib/format";

const TYPES: { id: ManualMove; hint: string }[] = [
  { id: "entrada", hint: "Chegou mercadoria" },
  { id: "saida", hint: "Saiu sem ser venda" },
  { id: "perda", hint: "Quebrou, venceu, sumiu" },
  { id: "ajuste", hint: "Corrigir o saldo" },
];

/** Formulário de movimentação manual. Montado de novo a cada abertura (key), sem efeitos. */
export function MoveForm({ open, onClose, productId, type }: { open: boolean; onClose: () => void; productId?: string | null; type?: ManualMove }) {
  const products = useProducts().filter((p) => !p.service);
  const [pid, setPid] = useState(productId ?? products[0]?.id ?? "");
  const [kind, setKind] = useState<ManualMove>(type ?? "entrada");
  const [qty, setQty] = useState<string>("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(toInputDate(new Date().toISOString()));
  const [error, setError] = useState("");
  const p = products.find((x) => x.id === pid);
  const n = Math.floor(Number(qty));
  const preview = p && qty !== "" && Number.isFinite(n) ? (kind === "ajuste" ? n : kind === "entrada" ? p.stock + n : p.stock - n) : null;

  const save = () => {
    setError("");
    try {
      const iso = fromInputDate(date);
      const today = new Date();
      const when = new Date(iso);
      // data de hoje usa a hora atual, para a ordem do histórico ficar certa
      if (when.toDateString() === today.toDateString()) when.setHours(today.getHours(), today.getMinutes(), today.getSeconds());
      const m = stockApi.move(pid, kind, n, reason, when.toISOString());
      toast.success(`${MOVE_LABEL[kind]} registrada`, { description: `${p?.name}: saldo agora ${int(m?.balance ?? 0)} un.` });
      onClose();
    } catch (e) {
      setError(e instanceof StockMoveError ? e.message : "Não deu para salvar. Tente de novo.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Movimentar estoque"
      description="Entradas, saídas, perdas e ajustes ficam no histórico com motivo e data."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!pid || qty === ""}>
            Salvar movimentação
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Produto" htmlFor="mv-product">
          <Select id="mv-product" value={pid} onChange={(e) => setPid(e.target.value)} data-autofocus>
            {products.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {int(x.stock)} un.
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[14px] font-medium text-ink">Tipo</legend>
          <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={kind === t.id}
                onClick={() => setKind(t.id)}
                className={cn(
                  "rounded-[12px] border px-3 py-2 text-left transition-colors",
                  kind === t.id ? "border-indigo bg-indigo text-lav-clara" : "border-[var(--line-light)] bg-white text-ink hover:border-[var(--line-light-hover)]",
                )}
              >
                <span className="block text-[14px] font-medium">{MOVE_LABEL[t.id]}</span>
                <span className={cn("block text-[12px]", kind === t.id ? "text-lav-suave" : "text-ink-soft")}>{t.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={kind === "ajuste" ? "Saldo certo (o que você contou)" : "Quantidade"} htmlFor="mv-qty" hint={preview !== null ? `Saldo depois: ${int(Math.max(0, preview))} un.` : p ? `Saldo atual: ${int(p.stock)} un.` : undefined}>
            <Input id="mv-qty" type="number" inputMode="numeric" min={0} step={1} className="t-data" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Field label="Data" htmlFor="mv-date">
            <Input id="mv-date" type="date" className="t-data" value={date} max={toInputDate(new Date().toISOString())} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Motivo" htmlFor="mv-reason" optional>
          <Input id="mv-reason" placeholder={kind === "perda" ? "Ex.: caixa amassada no transporte" : "Ex.: reposição do fornecedor"} maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="animate-shake rounded-[12px] border border-erro/40 bg-erro/[0.08] px-3.5 py-2.5 text-[14px] text-ink">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
