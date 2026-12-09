"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CreditCard, PlugZap, Unplug } from "lucide-react";
import { METHOD_LABEL, chargesApi, useCharges } from "@/lib/store/charges";
import type { ChargeMethod } from "@/lib/integrations/charges";
import { dateTimeBR } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader } from "@/components/ui/primitives";
import { FeatureGate } from "@/components/layout/LockedModuleModal";

/**
 * Conta de cobrança do próprio cliente (tipo Asaas).
 * A chave NUNCA fica no navegador: guardamos só os 4 últimos caracteres para exibir.
 * Em produção, a chave vai para o servidor (cofre de segredos) e o ChargeProvider real usa de lá.
 */
export function GatewayCard() {
  const g = useCharges((s) => s.gateway);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <FeatureGate feature="cobranca">
      <Card className="p-5 sm:p-6">
        <CardHeader
          icon={<CreditCard className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          title="Cobrança (Pix, boleto e cartão)"
          subtitle="Conecte a conta do seu negócio no gateway."
          actions={g.connected ? <Badge tone="sucesso">Conectado</Badge> : <Badge tone="neutral">Modo demonstração</Badge>}
        />
        <Callout tone="info" className="mt-4" title="O dinheiro vai direto para a sua conta. A Evo não recebe nem repassa valores.">
          A Evo só cria as cobranças e recebe o aviso de pagamento para dar baixa sozinha.
        </Callout>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Gateway" htmlFor="gw-p">
            <Select id="gw-p" value={g.provider} onChange={(e) => chargesApi.setGateway({ provider: e.target.value as "asaas" | "outro" })}>
              <option value="asaas">Asaas</option>
              <option value="outro">Outro</option>
            </Select>
          </Field>
          <Field label="Ambiente" htmlFor="gw-e">
            <Select id="gw-e" value={g.environment} onChange={(e) => chargesApi.setGateway({ environment: e.target.value as "sandbox" | "producao" })}>
              <option value="sandbox">Teste (sandbox)</option>
              <option value="producao">Produção</option>
            </Select>
          </Field>
          {g.connected ? (
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-ctl bg-lav-clara px-4 py-3 text-[14px]">
              <span className="text-ink">
                Chave terminada em <span className="t-data">••••{g.keyHint}</span>
              </span>
              {g.connectedAt && <span className="t-caption text-ink-soft">desde {dateTimeBR(g.connectedAt)}</span>}
              <Button size="sm" variant="ghost" className="ml-auto" icon={<Unplug className="h-4 w-4" strokeWidth={1.75} />} onClick={() => (chargesApi.setGateway({ connected: false, keyHint: "" }), toast("Gateway desconectado"))}>
                Desconectar
              </Button>
            </div>
          ) : (
            <Field label="Chave da API da sua conta" htmlFor="gw-k" className="sm:col-span-2" hint="Fica guardada no servidor. Aqui mostramos só o final.">
              <div className="flex gap-2">
                <Input id="gw-k" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="$aact_…" className="t-data" />
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={key.trim().length < 8}
                  icon={<PlugZap className="h-4 w-4" strokeWidth={1.75} />}
                  onClick={async () => {
                    setBusy(true);
                    await new Promise((r) => setTimeout(r, 700));
                    chargesApi.setGateway({ connected: true, keyHint: key.trim().slice(-4), connectedAt: new Date().toISOString() });
                    setKey("");
                    setBusy(false);
                    toast.success("Conta conectada (simulação)");
                  }}
                >
                  Conectar
                </Button>
              </div>
            </Field>
          )}
        </div>
        <p className="mt-5 text-[14px] font-medium text-ink">Taxas do seu contrato (%)</p>
        <p className="t-caption text-ink-soft">Você informa; a Evo só usa para mostrar quanto cai líquido.</p>
        <div className="mt-2 grid grid-cols-3 gap-3">
          {(Object.keys(METHOD_LABEL) as ChargeMethod[]).map((m) => (
            <Field key={m} label={METHOD_LABEL[m]} htmlFor={`gw-f-${m}`}>
              <Input id={`gw-f-${m}`} type="number" min={0} max={20} step={0.01} className="t-data" value={g.fees[m]} onChange={(e) => chargesApi.setGateway({ fees: { ...g.fees, [m]: Math.max(0, Number(e.target.value)) } })} />
            </Field>
          ))}
        </div>
      </Card>
    </FeatureGate>
  );
}
