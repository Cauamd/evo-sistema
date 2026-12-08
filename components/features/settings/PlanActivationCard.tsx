"use client";

import { useState } from "react";
import { Hourglass, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { PLAN_LABEL, planById, planPriceLabel } from "@/lib/plans";
import { usePlanStore } from "@/lib/store/plan";
import { dateBR } from "@/lib/format";

/** Confirmação manual do plano pedido. MOCK: o código é validado só no navegador. */
export function PlanActivationCard() {
  const request = usePlanStore((s) => s.request);
  const activate = usePlanStore((s) => s.activate);
  const cancel = usePlanStore((s) => s.cancelRequest);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  if (!request) return null;
  const plan = planById(request.plan);
  return (
    <Card id="ativar" className="scroll-mt-24 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ctl bg-lav-clara text-indigo">
          <Hourglass className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="t-h5 text-ink">Plano {PLAN_LABEL[request.plan]} · aguardando confirmação</h2>
          <p className="mt-1 text-[14px] text-ink-soft">
            Pedido em {dateBR(request.requestedAt)}, ciclo {request.cycle} ({planPriceLabel(plan, request.cycle)}). Quando a Evo confirmar o pagamento, você recebe um código.
          </p>
        </div>
      </div>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (activate(code)) {
            toast.success(`Plano ${plan.name} ativado`, { description: "Tudo liberado. Bom trabalho!" });
            setCode("");
            setError("");
          } else setError("Código não confere. Confira com a Evo pelo WhatsApp.");
        }}
      >
        <Field label="Código de ativação" htmlFor="act-code" error={error} className="flex-1">
          <Input id="act-code" className="t-data uppercase" autoComplete="off" placeholder="EVO-..." value={code} onChange={(e) => setCode(e.target.value)} invalid={!!error} />
        </Field>
        <Button type="submit" variant="dark" disabled={!code.trim()} icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} />}>
          Ativar
        </Button>
        <Button type="button" variant="ghost" onClick={() => (cancel(), toast("Pedido cancelado"))}>
          Cancelar pedido
        </Button>
      </form>
    </Card>
  );
}
