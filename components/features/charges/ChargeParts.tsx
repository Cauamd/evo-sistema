"use client";

import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Check, Copy, Webhook, XCircle } from "lucide-react";
import { ChargeError, METHOD_LABEL, STATUS_LABEL, chargeStatus, chargesApi, useCharges, type Charge, type ChargeStatus } from "@/lib/store/charges";
import type { ChargeMethod } from "@/lib/integrations/charges";
import { useCustomers } from "@/lib/store/customers";
import { dateBR, fromInputDate, money, toInputDate, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Badge, Callout } from "@/components/ui/primitives";

export const STATUS_TONE: Record<ChargeStatus, "aviso" | "sucesso" | "erro" | "neutral"> = { pendente: "aviso", paga: "sucesso", vencida: "erro", cancelada: "neutral" };

export function ChargeBadge({ charge }: { charge: Charge }) {
  const s = chargeStatus(charge);
  return <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge>;
}

/** QR Code de mentira: desenho determinístico a partir do código Pix (só para a demonstração) */
export function MockQR({ code, size = 168 }: { code: string; size?: number }) {
  const cells = useMemo(() => {
    const n = 25;
    let h = 2166136261;
    const out: boolean[] = [];
    for (let i = 0; i < n * n; i++) {
      h ^= code.charCodeAt(i % code.length) + i;
      h = Math.imul(h, 16777619) >>> 0;
      out.push((h & 7) < 3);
    }
    const finder = (x: number, y: number) => {
      for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
        const dx = x - fx, dy = y - fy;
        if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0;
      }
      return -1;
    };
    return { n, at: (x: number, y: number) => (finder(x, y) === -1 ? out[y * n + x] : finder(x, y) === 1) };
  }, [code]);
  const s = size / cells.n;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR Code Pix de demonstração" className="rounded-[10px] bg-white p-2">
      {Array.from({ length: cells.n * cells.n }, (_, i) => {
        const x = i % cells.n, y = Math.floor(i / cells.n);
        return cells.at(x, y) ? <rect key={i} x={x * s} y={y * s} width={s} height={s} fill="#0A0B1E" /> : null;
      })}
    </svg>
  );
}

export function CopyField({ label, value, id }: { label: string; value: string; id: string }) {
  const [done, setDone] = useState(false);
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex gap-2">
        <Input id={id} readOnly value={value} className="t-data text-[12px]" onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          variant="secondary"
          aria-label={`Copiar ${label.toLowerCase()}`}
          icon={done ? <Check className="h-4 w-4" strokeWidth={2} /> : <Copy className="h-4 w-4" strokeWidth={1.75} />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
            } catch {
              /* sem permissão de clipboard: o campo já está selecionável */
            }
            setDone(true);
            toast.success(`${label} copiado`);
            setTimeout(() => setDone(false), 1600);
          }}
        />
      </div>
    </Field>
  );
}

const chargeSchema = z.object({
  customerId: z.string().min(1, "Escolha o cliente"),
  amount: z.number().positive("Valor maior que zero"),
  method: z.enum(["pix", "boleto", "cartao"]),
  dueDate: z.string().min(1, "Escolha o vencimento"),
  description: z.string().trim().min(2, "Diga do que é a cobrança"),
});
type ChargeValues = z.infer<typeof chargeSchema>;

/** "Cobrar": cria a cobrança no gateway (mock) e mostra o detalhe na sequência */
export function ChargeModal({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: Partial<ChargeValues> & { saleId?: string } }) {
  const customers = useCustomers();
  const gateway = useCharges((s) => s.gateway);
  const [created, setCreated] = useState<Charge | null>(null);
  const due = new Date();
  due.setDate(due.getDate() + 3);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChargeValues>({
    resolver: zodResolver(chargeSchema),
    values: { customerId: preset?.customerId ?? "", amount: preset?.amount ?? 0, method: preset?.method ?? "pix", dueDate: preset?.dueDate ?? toInputDate(due.toISOString()), description: preset?.description ?? "" },
  });
  const close = () => {
    setCreated(null);
    onClose();
  };
  if (created) return <ChargeDetail charge={created} onClose={close} />;
  return (
    <Modal
      open={open}
      onClose={close}
      title="Nova cobrança"
      description="Gera Pix, boleto ou link de cartão para o cliente pagar."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="charge-form" loading={isSubmitting}>
            Gerar cobrança
          </Button>
        </>
      }
    >
      <form
        id="charge-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={handleSubmit(async (v) => {
          try {
            const c = await chargesApi.create({ ...v, method: v.method as ChargeMethod, dueDate: fromInputDate(v.dueDate), saleId: preset?.saleId });
            toast.success(`Cobrança #${c.code} criada`, { description: "Agora é só mandar o link para o cliente." });
            setCreated(c);
          } catch (e) {
            toast.error(e instanceof ChargeError ? e.message : "Não deu para gerar a cobrança.");
          }
        })}
      >
        {!gateway.connected && (
          <Callout tone="info" className="sm:col-span-2" title="Gateway em modo de demonstração">
            Conecte sua conta em Configurações → Cobrança para cobrar de verdade. Por enquanto, os códigos são de exemplo.
          </Callout>
        )}
        <Field label="Cliente" htmlFor="ch-c" error={errors.customerId?.message} className="sm:col-span-2">
          <Select id="ch-c" invalid={!!errors.customerId} {...register("customerId")}>
            <option value="">Escolha…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Valor" htmlFor="ch-v" error={errors.amount?.message}>
          <Controller control={control} name="amount" render={({ field }) => <MoneyInput id="ch-v" value={field.value} onChange={field.onChange} invalid={!!errors.amount} />} />
        </Field>
        <Field label="Vencimento" htmlFor="ch-d" error={errors.dueDate?.message}>
          <Input id="ch-d" type="date" className="t-data" {...register("dueDate")} />
        </Field>
        <Field label="Forma" htmlFor="ch-m" className="sm:col-span-2">
          <Controller
            control={control}
            name="method"
            render={({ field }) => (
              <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-3 gap-2">
                {(Object.keys(METHOD_LABEL) as ChargeMethod[]).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={field.value === m} onClick={() => field.onChange(m)} className={cn("h-11 rounded-ctl border text-[14px]", field.value === m ? "border-brand-solid bg-brand-solid text-brand-solid-contrast" : "border-[var(--line-light)] bg-white text-ink")}>
                    {METHOD_LABEL[m]}
                    {gateway.fees[m] > 0 && <span className="t-caption ml-1 opacity-70">({gateway.fees[m]}%)</span>}
                  </button>
                ))}
              </div>
            )}
          />
        </Field>
        <Field label="Descrição" htmlFor="ch-desc" error={errors.description?.message} className="sm:col-span-2">
          <Input id="ch-desc" placeholder="Ex.: Venda #128" {...register("description")} />
        </Field>
      </form>
    </Modal>
  );
}

export function ChargeDetail({ charge: initial, onClose }: { charge: Charge; onClose: () => void }) {
  const charge = useCharges((s) => s.charges.find((c) => c.id === initial.id)) ?? initial;
  const customer = useCustomers().find((c) => c.id === charge.customerId);
  const status = chargeStatus(charge);
  const open = charge.status === "pendente";
  return (
    <Modal
      open
      onClose={onClose}
      title={`Cobrança #${charge.code}`}
      description={`${customer?.name ?? "Cliente"} · ${METHOD_LABEL[charge.method]} · vence ${dateBR(charge.dueDate)}`}
      footer={
        open ? (
          <>
            <Button
              variant="ghost"
              icon={<XCircle className="h-4 w-4" strokeWidth={1.75} />}
              onClick={async () => {
                await chargesApi.cancel(charge.id);
                toast("Cobrança cancelada");
              }}
            >
              Cancelar cobrança
            </Button>
            <Button
              variant="secondary"
              icon={<Webhook className="h-4 w-4" strokeWidth={1.75} />}
              onClick={() => {
                chargesApi.applyPaid(charge.providerRef);
                toast.success("Pagamento confirmado (simulação)", { description: "A venda, o caixa e o contas a receber foram atualizados." });
              }}
            >
              Simular pagamento
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose}>
            Fechar
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="t-kpi text-ink">{money(charge.amount)}</p>
          <ChargeBadge charge={charge} />
        </div>
        {status === "paga" && <Callout tone="sucesso" title={`Pago em ${dateBR(charge.paidAt ?? charge.createdAt)}.`}>O dinheiro caiu direto na sua conta do gateway.</Callout>}
        {status === "vencida" && <Callout tone="erro" title="Venceu e ainda não foi paga.">Os lembretes de WhatsApp seguem as regras que você definiu.</Callout>}
        {open && charge.method === "pix" && charge.pixCode && (
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <MockQR code={charge.pixCode} />
            <div className="w-full min-w-0 flex-1">
              <CopyField id="ch-pix" label="Pix copia e cola" value={charge.pixCode} />
            </div>
          </div>
        )}
        {open && charge.barcode && <CopyField id="ch-bar" label="Linha digitável" value={charge.barcode} />}
        {open && <CopyField id="ch-link" label="Link de pagamento" value={charge.link} />}
        {open && <p className="t-caption text-ink-soft">“Simular pagamento” faz o papel do aviso (webhook) que o gateway manda quando o cliente paga. Botão só de demonstração.</p>}
      </div>
    </Modal>
  );
}
