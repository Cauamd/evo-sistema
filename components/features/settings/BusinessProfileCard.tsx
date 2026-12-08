"use client";

import { Store, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { useProfile } from "@/lib/store/profile";
import { BUSINESS_TYPES, PAINS, SALES_CHANNELS, TEAM_SIZES, useVocab, type CustomerTerm } from "@/lib/profile";

const label = <T extends { id: string; label: string }>(list: readonly T[], id: string | null) => list.find((x) => x.id === id)?.label;

/** Resumo do perfil do negócio, com opção de refazer o onboarding e escolher o vocabulário */
export function BusinessProfileCard() {
  const p = useProfile();
  const vocab = useVocab();
  const filled = !!p.businessType;
  const type = p.businessType === "outro" && p.businessOther ? p.businessOther : label(BUSINESS_TYPES, p.businessType);

  return (
    <Card className="p-5 sm:p-6">
      <CardHeader
        icon={<Store className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        title="Seu negócio"
        subtitle="Usado para montar o menu, o dashboard e as palavras do sistema."
        actions={
          <Button variant="secondary" size="sm" href="/bem-vindo?refazer=1" icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}>
            {filled ? "Refazer perfil" : "Contar sobre meu negócio"}
          </Button>
        }
      />
      {filled ? (
        <dl className="mt-5 grid gap-3 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="t-caption text-ink-soft">Tipo de trabalho</dt>
            <dd className="mt-1 text-ink">{type}</dd>
          </div>
          <div>
            <dt className="t-caption text-ink-soft">Como vende</dt>
            <dd className="mt-1 text-ink">{p.salesChannels.map((c) => label(SALES_CHANNELS, c)).join(", ")}</dd>
          </div>
          <div>
            <dt className="t-caption text-ink-soft">Tamanho</dt>
            <dd className="mt-1 text-ink">{label(TEAM_SIZES, p.teamSize)}</dd>
          </div>
          <div>
            <dt className="t-caption text-ink-soft">O que quer resolver</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {p.pains.map((x) => (
                <Badge key={x} tone="lavanda">
                  {label(PAINS, x)}
                </Badge>
              ))}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-4 text-[14px] text-ink-soft">Você pulou essa parte. Leva 1 minuto e deixa o sistema com a cara do seu negócio.</p>
      )}
      <div className="mt-5 max-w-xs">
        <Field label="Como chamar quem compra de você" htmlFor="cfg-term" hint={`Agora: ${vocab.customers}`}>
          <Select id="cfg-term" value={p.customerTerm} onChange={(e) => p.setCustomerTerm(e.target.value as CustomerTerm)}>
            <option value="auto">Automático (pelo tipo de negócio)</option>
            <option value="cliente">Clientes</option>
            <option value="paciente">Pacientes</option>
            <option value="aluno">Alunos</option>
          </Select>
        </Field>
      </div>
    </Card>
  );
}
