"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ID } from "../types";
import { lineHash, type Candidate, type StatementLine } from "../domain/statement";

export type ReconStatus = "pendente" | "conciliado" | "divergente" | "ignorado";

export interface StatementEntry extends StatementLine {
  /** hash da linha: a mesma linha importada de novo é reconhecida e não duplica */
  id: string;
  importId: ID;
  status: ReconStatus;
  match?: { id: string; kind: Candidate["kind"]; label: string; amount: number; confidence?: number };
  note?: string;
  /** Sugestões que a pessoa recusou (não aparecem de novo) */
  rejected: string[];
}

export interface StatementImport {
  id: ID;
  fileName: string;
  format: "ofx" | "csv";
  at: string;
  added: number;
  duplicates: number;
}

interface ReconcileState {
  imports: StatementImport[];
  entries: StatementEntry[];
}

export const useReconcile = create<ReconcileState>()(
  persist(() => ({ imports: [], entries: [] }) as ReconcileState, {
    name: "evo-reconcile",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const set = (fn: (s: ReconcileState) => Partial<ReconcileState>) => useReconcile.setState((s) => fn(s));
const patch = (id: string, p: Partial<StatementEntry>) => set((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) }));

/** Junta linhas novas às já importadas, sem duplicar (por hash) */
export function mergeLines(existing: Pick<StatementEntry, "id">[], lines: StatementLine[], importId: ID) {
  const seen = new Set(existing.map((e) => e.id));
  const added: StatementEntry[] = [];
  let duplicates = 0;
  for (const l of lines) {
    const id = lineHash(l);
    if (seen.has(id)) {
      duplicates++;
      continue;
    }
    seen.add(id);
    added.push({ ...l, id, importId, status: "pendente", rejected: [] });
  }
  return { added, duplicates };
}

export const reconcileApi = {
  import(fileName: string, format: "ofx" | "csv", lines: StatementLine[]) {
    const importId = `im${Date.now().toString(36)}`;
    const { added, duplicates } = mergeLines(useReconcile.getState().entries, lines, importId);
    const imp: StatementImport = { id: importId, fileName, format, at: new Date().toISOString(), added: added.length, duplicates };
    set((s) => ({ imports: [imp, ...s.imports], entries: [...s.entries, ...added].sort((a, b) => b.date.localeCompare(a.date)) }));
    return imp;
  },
  accept(id: string, c: Candidate, confidence?: number) {
    const e = useReconcile.getState().entries.find((x) => x.id === id);
    if (!e) return;
    const diverge = Math.abs(e.amount - c.amount) > 0.01;
    patch(id, { status: diverge ? "divergente" : "conciliado", match: { id: c.id, kind: c.kind, label: c.label, amount: c.amount, confidence } });
  },
  reject(id: string, candidateId: string) {
    const e = useReconcile.getState().entries.find((x) => x.id === id);
    if (e) patch(id, { rejected: [...e.rejected, candidateId] });
  },
  /** "Criar lançamento novo": a linha vira uma despesa/receita avulsa já conciliada */
  markCreated(id: string, label: string) {
    const e = useReconcile.getState().entries.find((x) => x.id === id);
    if (e) patch(id, { status: "conciliado", match: { id: `novo-${id}`, kind: e.amount < 0 ? "despesa" : "venda", label, amount: e.amount } });
  },
  markDivergent(id: string, note: string) {
    patch(id, { status: "divergente", note });
  },
  ignore(id: string) {
    patch(id, { status: "ignorado" });
  },
  undo(id: string) {
    patch(id, { status: "pendente", match: undefined, note: undefined });
  },
  clear() {
    useReconcile.setState({ imports: [], entries: [] });
  },
};
