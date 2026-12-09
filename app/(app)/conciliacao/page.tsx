"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Download, FileUp, Plus, Undo2, X } from "lucide-react";
import { useDB } from "@/lib/store/db";
import { useTeam } from "@/lib/store/team";
import { useCharges } from "@/lib/store/charges";
import { useFinance } from "@/lib/store/finance";
import { monthRange, occurrences } from "@/lib/domain/finance";
import { reconcileApi, useReconcile, type ReconStatus, type StatementEntry } from "@/lib/store/reconcile";
import { confidenceLabel, guessMapping, parseCSV, suggestFor, type CSVMapping, type CSVTable, type Candidate } from "@/lib/domain/statement";
import { getStatementImporter } from "@/lib/integrations/statement";
import { dateBR, dateTimeBR, downloadCSV, money, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Select } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";
import { FilterChips } from "@/components/ui/Table";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";

const KIND_LABEL: Record<Candidate["kind"], string> = { venda: "Venda", compra: "Compra", cobranca: "Cobrança", "pagamento-equipe": "Equipe", despesa: "Despesa" };
const STATUS: Record<ReconStatus, { label: string; tone: "aviso" | "sucesso" | "erro" | "neutral" }> = {
  pendente: { label: "Pendente", tone: "aviso" },
  conciliado: { label: "Conciliado", tone: "sucesso" },
  divergente: { label: "Divergente", tone: "erro" },
  ignorado: { label: "Ignorado", tone: "neutral" },
};

/** Tudo do sistema que pode aparecer no extrato, com o sinal do extrato (+ entrada, − saída) */
function useCandidates(): Candidate[] {
  const sales = useDB((s) => s.sales);
  const purchases = useDB((s) => s.purchases);
  const suppliers = useDB((s) => s.suppliers);
  const customers = useDB((s) => s.customers);
  const payments = useTeam((s) => s.payments);
  const employees = useTeam((s) => s.employees);
  const charges = useCharges((s) => s.charges);
  const expenses = useFinance((s) => s.expenses);
  return useMemo(() => {
    const now = new Date();
    const charged = new Set(charges.filter((c) => c.status === "paga").map((c) => c.saleId));
    const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "";
    const out: Candidate[] = [
      ...sales.filter((s) => s.status === "recebida" && !s.canceledAt && !charged.has(s.id)).map((s) => ({ id: `v-${s.id}`, kind: "venda" as const, label: `Venda #${s.code} ${name(s.customerId)}`, date: s.date, amount: s.total })),
      ...charges.filter((c) => c.status === "paga").map((c) => ({ id: `c-${c.id}`, kind: "cobranca" as const, label: `Cobrança #${c.code} ${name(c.customerId)}`, date: c.paidAt ?? c.dueDate, amount: c.amount })),
      ...purchases.filter((p) => p.status === "pago").map((p) => ({ id: `p-${p.id}`, kind: "compra" as const, label: `Compra #${p.code} ${suppliers.find((s) => s.id === p.supplierId)?.name ?? ""}`, date: p.dueDate, amount: -p.total })),
      ...payments.filter((p) => p.status === "pago").map((p) => ({ id: `e-${p.id}`, kind: "pagamento-equipe" as const, label: `Pagamento ${employees.find((e) => e.id === p.employeeId)?.name ?? "equipe"}`, date: p.paidAt ?? p.dueDate, amount: -p.total })),
    ];
    for (let k = 0; k < 3; k++) {
      const r = monthRange(now.getFullYear(), now.getMonth() - k);
      for (const e of expenses) for (const d of occurrences(e, r)) out.push({ id: `d-${e.id}-${d.slice(0, 10)}`, kind: "despesa", label: e.description, date: d, amount: -e.amount });
    }
    return out;
  }, [sales, purchases, suppliers, customers, payments, employees, charges, expenses]);
}

/** Extrato de exemplo montado a partir dos dados de demonstração: casa algumas linhas e deixa outras soltas */
function sampleOFX(c: Candidate[]) {
  const now = new Date().toISOString();
  const pick = c.filter((x) => x.date <= now).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 9);
  const lines = [
    ...pick.map((x, i) => ({ id: `EVO${i}`, date: x.date, amount: i === 4 ? x.amount - 3.5 : x.amount, memo: x.kind === "venda" ? `PIX RECEBIDO ${x.label.split(" ").slice(2).join(" ").toUpperCase()}` : x.label.toUpperCase() })),
    { id: "EVO90", date: new Date(Date.now() - 2 * 86400000).toISOString(), amount: -12.9, memo: "TARIFA PACOTE SERVICOS" },
    { id: "EVO91", date: new Date(Date.now() - 5 * 86400000).toISOString(), amount: 250, memo: "TED RECEBIDA JOAO P SILVA" },
  ];
  const d = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
  const tx = lines.map((l) => `<STMTTRN><TRNTYPE>${l.amount < 0 ? "DEBIT" : "CREDIT"}<DTPOSTED>${d(l.date)}120000<TRNAMT>${l.amount.toFixed(2)}<FITID>${l.id}<MEMO>${l.memo}</STMTTRN>`).join("\n");
  return `OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>\n${tx}\n</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
}

function MappingModal({ table, text, fileName, onClose }: { table: CSVTable | null; text: string; fileName: string; onClose: () => void }) {
  const guess = table ? guessMapping(table.header) : {};
  const [m, setM] = useState<Partial<CSVMapping>>(guess);
  const [key, setKey] = useState(fileName);
  if (key !== fileName) {
    setKey(fileName);
    setM(guess);
  }
  if (!table) return null;
  const ready = m.date !== undefined && m.description !== undefined && m.amount !== undefined;
  const cols: [keyof CSVMapping, string][] = [
    ["date", "Data"],
    ["description", "Descrição"],
    ["amount", "Valor"],
  ];
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Quais colunas são o quê?"
      description={`${fileName} · ${table.rows.length} linhas. Já tentei adivinhar; confira.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={async () => {
              try {
                const lines = await getStatementImporter().parse(text, "csv", m as CSVMapping);
                const imp = reconcileApi.import(fileName, "csv", lines);
                toast.success(`${imp.added} lançamentos importados`, { description: imp.duplicates ? `${imp.duplicates} já estavam aqui e foram ignorados.` : undefined });
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Não deu para ler o arquivo.");
              }
            }}
          >
            Importar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {cols.map(([k, label]) => (
          <Field key={k} label={label} htmlFor={`map-${k}`}>
            <Select id={`map-${k}`} value={m[k] ?? ""} onChange={(e) => setM({ ...m, [k]: e.target.value === "" ? undefined : Number(e.target.value) })}>
              <option value="">Escolha a coluna…</option>
              {table.header.map((h, i) => (
                <option key={i} value={i}>
                  {h || `Coluna ${i + 1}`}
                </option>
              ))}
            </Select>
          </Field>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto rounded-ctl border border-[var(--line-light)]">
        <table className="w-full text-[13px]">
          <caption className="sr-only">Primeiras linhas do arquivo</caption>
          <thead className="bg-lav-clara">
            <tr>
              {table.header.map((h, i) => (
                <th key={i} scope="col" className="px-3 py-2 text-left font-medium text-ink">
                  {h}
                  {cols.filter(([k]) => m[k] === i).map(([, l]) => (
                    <Badge key={l} tone="indigo" className="ml-1">
                      {l}
                    </Badge>
                  ))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.slice(0, 5).map((r, i) => (
              <tr key={i} className="border-t border-[var(--line-light)]">
                {r.map((c, j) => (
                  <td key={j} className="t-data px-3 py-1.5 text-ink-soft">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

function MatchPanel({ entry, candidates, used }: { entry: StatementEntry; candidates: Candidate[]; used: Set<string> }) {
  const sugg = suggestFor(entry, candidates.filter((c) => !entry.rejected.includes(c.id)), used);
  return (
    <Card className="p-5">
      <p className="t-caption text-ink-soft">{dateBR(entry.date)}</p>
      <p className="text-[15px] font-medium text-ink">{entry.description}</p>
      <p className={cn("t-kpi mt-1", entry.amount < 0 ? "text-erro-ink" : "text-sucesso-ink")}>{money(entry.amount)}</p>
      <Badge tone={STATUS[entry.status].tone} className="mt-2">
        {STATUS[entry.status].label}
      </Badge>

      {entry.match ? (
        <div className="mt-4 rounded-ctl bg-lav-clara p-3 text-[14px]">
          <p className="text-ink">
            Ligado a <strong>{entry.match.label}</strong> ({KIND_LABEL[entry.match.kind]})
          </p>
          {entry.status === "divergente" && <p className="mt-1 text-erro-ink">Diferença de {money(entry.amount - entry.match.amount)}.</p>}
          <Button size="sm" variant="ghost" className="mt-2" icon={<Undo2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => reconcileApi.undo(entry.id)}>
            Desfazer
          </Button>
        </div>
      ) : entry.status === "ignorado" ? (
        <Button size="sm" variant="ghost" className="mt-4" icon={<Undo2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => reconcileApi.undo(entry.id)}>
          Voltar para pendente
        </Button>
      ) : (
        <>
          <p className="mt-5 text-[14px] font-medium text-ink">{sugg.length ? "Sugestões" : "Nenhum par encontrado"}</p>
          {sugg.length === 0 && <p className="text-[14px] text-ink-soft">Nada no sistema com esse valor. Se for um gasto que não estava cadastrado, crie o lançamento.</p>}
          <ul className="mt-2 space-y-2">
            {sugg.map((s) => (
              <li key={s.candidate.id} className="rounded-ctl border border-[var(--line-light)] bg-white p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="lavanda">{KIND_LABEL[s.candidate.kind]}</Badge>
                  <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{s.candidate.label}</span>
                  <Badge tone={s.confidence >= 0.85 ? "sucesso" : s.confidence >= 0.7 ? "info" : "aviso"}>
                    {confidenceLabel(s.confidence)} · {Math.round(s.confidence * 100)}%
                  </Badge>
                </div>
                <p className="t-caption mt-1 text-ink-soft">
                  {dateBR(s.candidate.date)} · {s.reasons.join(" · ")}
                </p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="primary" icon={<Check className="h-4 w-4" strokeWidth={2} />} onClick={() => (reconcileApi.accept(entry.id, s.candidate, s.confidence), toast.success("Conciliado"))}>
                    Aceitar
                  </Button>
                  <Button size="sm" variant="ghost" icon={<X className="h-4 w-4" strokeWidth={1.75} />} onClick={() => reconcileApi.reject(entry.id, s.candidate.id)}>
                    Não é este
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--line-light)] pt-4">
            <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => (reconcileApi.markCreated(entry.id, entry.description), toast.success("Lançamento criado e conciliado"))}>
              Criar lançamento
            </Button>
            <Button size="sm" variant="ghost" onClick={() => reconcileApi.markDivergent(entry.id, "Marcado pela pessoa")}>
              Marcar divergente
            </Button>
            <Button size="sm" variant="ghost" onClick={() => reconcileApi.ignore(entry.id)}>
              Ignorar
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function ReconcileInner() {
  const entries = useReconcile((s) => s.entries);
  const imports = useReconcile((s) => s.imports);
  const candidates = useCandidates();
  const [f, setF] = useState<ReconStatus | "todos">("pendente");
  const [sel, setSel] = useState<string | null>(null);
  const [csv, setCsv] = useState<{ table: CSVTable; name: string; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const used = useMemo(() => new Set(entries.map((e) => e.match?.id).filter(Boolean) as string[]), [entries]);
  const count = (s: ReconStatus) => entries.filter((e) => e.status === s).length;
  const sum = (s: ReconStatus) => entries.filter((e) => e.status === s).reduce((a, e) => a + e.amount, 0);
  const shown = entries.filter((e) => f === "todos" || e.status === f);
  const selected = entries.find((e) => e.id === sel) ?? shown[0];

  const importText = async (name: string, text: string) => {
    const isOfx = /\.ofx$/i.test(name) || /<OFX>/i.test(text);
    try {
      if (isOfx) {
        const lines = await getStatementImporter().parse(text, "ofx");
        if (!lines.length) throw new Error("Não achei lançamentos nesse OFX.");
        const imp = reconcileApi.import(name, "ofx", lines);
        toast.success(`${imp.added} lançamentos importados`, { description: imp.duplicates ? `${imp.duplicates} já estavam aqui e foram ignorados.` : undefined });
        setF("pendente");
      } else {
        const table = parseCSV(text);
        if (!table.rows.length) throw new Error("O CSV está vazio.");
        setCsv({ table, name, text });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não deu para ler o arquivo.");
    }
  };

  const exportPending = () => {
    const rows = entries.filter((e) => e.status === "pendente" || e.status === "divergente");
    downloadCSV("pendencias-conciliacao.csv", ["Data", "Descrição", "Valor", "Situação", "Observação"], rows.map((e) => [dateBR(e.date), e.description, e.amount.toFixed(2).replace(".", ","), STATUS[e.status].label, e.note ?? (e.match ? `Ligado a ${e.match.label}` : "")]));
    toast.success("Relatório de pendências exportado");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Financeiro</SectionTag>}
        first="Conciliação de extrato."
        second="O que caiu no banco bate com o sistema?"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Download className="h-4 w-4" strokeWidth={1.75} />} onClick={exportPending} disabled={!entries.length}>
              Exportar pendências
            </Button>
            <Button variant="primary" icon={<FileUp className="h-4 w-4" strokeWidth={1.75} />} onClick={() => input.current?.click()}>
              Importar OFX ou CSV
            </Button>
          </div>
        }
      />
      <input
        ref={input}
        type="file"
        accept=".ofx,.csv,.txt,text/csv"
        className="sr-only"
        aria-label="Arquivo do extrato"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) await importText(file.name, await file.text());
        }}
      />

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            illustration="receipt"
            title="Nenhum extrato importado"
            description="Baixe o extrato no app do banco (OFX é o melhor; CSV também serve) e importe aqui. A Evo procura o par de cada lançamento."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => importText("extrato-exemplo.ofx", sampleOFX(candidates))}>
                  Usar extrato de exemplo
                </Button>
                <Button variant="secondary" href="/exemplos/extrato.csv" external>
                  Baixar CSV de exemplo
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["conciliado", "pendente", "divergente"] as const).map((s) => (
              <Card key={s} className="p-5">
                <p className="text-[14px] text-ink-soft">{STATUS[s].label}</p>
                <p className="t-kpi mt-1">{count(s)}</p>
                <p className="t-data text-[13px] text-ink-soft">{money(sum(s))}</p>
              </Card>
            ))}
          </div>
          {count("pendente") === 0 && count("divergente") === 0 && <Callout tone="sucesso" title="Tudo conciliado.">O extrato bate com o sistema. Bom trabalho!</Callout>}
          <FilterChips
            label="Filtrar lançamentos"
            value={f}
            onChange={setF}
            items={[
              { value: "pendente" as const, label: "Pendentes", count: count("pendente") },
              { value: "divergente" as const, label: "Divergentes", count: count("divergente") },
              { value: "conciliado" as const, label: "Conciliados", count: count("conciliado") },
              { value: "ignorado" as const, label: "Ignorados", count: count("ignorado") },
              { value: "todos" as const, label: "Todos", count: entries.length },
            ]}
          />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              <CardHeader title="Extrato do banco" className="p-5 pb-2" />
              {shown.length === 0 ? (
                <p className="px-5 pb-5 text-[14px] text-ink-soft">Nada neste filtro.</p>
              ) : (
                <ul className="max-h-[560px] divide-y divide-[var(--line-light)] overflow-y-auto" role="listbox" aria-label="Lançamentos do extrato">
                  {shown.map((e) => {
                    const top = e.status === "pendente" ? suggestFor(e, candidates.filter((c) => !e.rejected.includes(c.id)), used, 1)[0] : undefined;
                    return (
                      <li key={e.id}>
                        <button role="option" aria-selected={selected?.id === e.id} onClick={() => setSel(e.id)} className={cn("flex w-full items-center gap-3 px-5 py-3 text-left transition-colors", selected?.id === e.id ? "bg-lav-clara" : "hover:bg-lav-clara/50")}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] text-ink">{e.description}</span>
                            <span className="t-caption text-ink-soft">
                              {dateBR(e.date)}
                              {top && ` · sugestão ${confidenceLabel(top.confidence).toLowerCase()}`}
                            </span>
                          </span>
                          <span className={cn("t-data text-[14px]", e.amount < 0 ? "text-erro-ink" : "text-sucesso-ink")}>{money(e.amount)}</span>
                          <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <div aria-live="polite">{selected ? <MatchPanel entry={selected} candidates={candidates} used={used} /> : <Card className="p-5 text-[14px] text-ink-soft">Escolha um lançamento.</Card>}</div>
          </div>
          <Card className="p-5">
            <CardHeader title="Arquivos importados" subtitle="Importou o mesmo arquivo de novo? As linhas repetidas são reconhecidas e ignoradas." />
            <ul className="mt-3 divide-y divide-[var(--line-light)] text-[14px]">
              {imports.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
                  <Badge tone="neutral">{i.format.toUpperCase()}</Badge>
                  <span className="text-ink">{i.fileName}</span>
                  <span className="text-ink-soft">
                    {i.added} novos{i.duplicates ? ` · ${i.duplicates} repetidos` : ""}
                  </span>
                  <span className="t-caption ml-auto text-ink-soft">{dateTimeBR(i.at)}</span>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="ghost" className="mt-3" onClick={() => (reconcileApi.clear(), toast("Conciliação limpa"))}>
              Limpar tudo e recomeçar
            </Button>
          </Card>
        </>
      )}
      <MappingModal table={csv?.table ?? null} text={csv?.text ?? ""} fileName={csv?.name ?? ""} onClose={() => setCsv(null)} />
    </div>
  );
}

export default function ReconcilePage() {
  const loading = useSimulatedLoading();
  if (loading) return <PageSkeleton />;
  return (
    <FeaturePreview feature="conciliacao">
      <ReconcileInner />
    </FeaturePreview>
  );
}
