"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Customer, Product, Sale } from "../types";
import { db, useDB } from "./db";
import { currentActor } from "../access";

/** Histórico de alterações (Deluxe, "backup-diario"): antes e depois, quem e quando. */
export type HistoryEntity = "produto" | "preco" | "estoque" | "cliente" | "venda";

export interface FieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface HistoryEntry {
  id: string;
  at: string;
  entity: HistoryEntity;
  /** "products" | "customers" | "sales" */
  collection: "products" | "customers" | "sales";
  entityId: string;
  title: string;
  changes: FieldChange[];
  /** Registro inteiro antes da mudança (para "Voltar para esta versão"). null = foi criado. */
  before: Product | Customer | Sale | null;
  actorName: string;
  reverted?: boolean;
}

interface HistoryState {
  entries: HistoryEntry[];
  retentionDays: number;
}

export const ENTITY_LABEL: Record<HistoryEntity, string> = { produto: "Produto", preco: "Preço", estoque: "Estoque", cliente: "Cliente", venda: "Venda" };

export const useHistory = create<HistoryState>()(
  persist(() => ({ entries: [], retentionDays: 90 }) as HistoryState, {
    name: "evo-history",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const fmt = (v: unknown) => (typeof v === "number" ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : v === undefined || v === null || v === "" ? "—" : String(v));

const PRODUCT_FIELDS: [keyof Product, string, HistoryEntity][] = [
  ["name", "Nome", "produto"],
  ["category", "Categoria", "produto"],
  ["price", "Preço de venda", "preco"],
  ["cost", "Custo", "preco"],
  ["stock", "Estoque", "estoque"],
  ["minStock", "Estoque mínimo", "estoque"],
];
const CUSTOMER_FIELDS: [keyof Customer, string][] = [
  ["name", "Nome"],
  ["phone", "Telefone"],
  ["email", "E-mail"],
  ["city", "Cidade"],
  ["street", "Rua"],
  ["stage", "Etapa do funil"],
];
const SALE_FIELDS: [keyof Sale, string][] = [
  ["status", "Situação"],
  ["canceledAt", "Cancelada em"],
  ["total", "Total"],
];

/** Compara duas versões e devolve o que mudou (funções puras: testadas) */
export function diffProduct(a: Product, b: Product) {
  const changes = PRODUCT_FIELDS.filter(([k]) => a[k] !== b[k]).map(([k, label, entity]) => ({ field: String(k), label, before: fmt(a[k]), after: fmt(b[k]), entity }));
  // preço e estoque têm linha do tempo própria; o resto é "produto"
  const entity: HistoryEntity = changes.every((c) => c.entity === "estoque") ? "estoque" : changes.some((c) => c.entity === "preco") ? "preco" : "produto";
  return { entity, changes: changes.map(({ entity: _e, ...c }) => c) };
}
export const diffFields = <T,>(a: T, b: T, fields: [keyof T, string][]) => fields.filter(([k]) => a[k] !== b[k]).map(([k, label]) => ({ field: String(k), label, before: fmt(a[k]), after: fmt(b[k]) }));

let paused = false;

export const historyApi = {
  record(e: Omit<HistoryEntry, "id" | "at" | "actorName">) {
    const cutoff = Date.now() - useHistory.getState().retentionDays * 86400000;
    const entry: HistoryEntry = { ...e, id: `hs${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), actorName: currentActor().name };
    useHistory.setState((s) => ({ entries: [entry, ...s.entries.filter((x) => new Date(x.at).getTime() >= cutoff)].slice(0, 1000) }));
  },
  setRetention(days: number) {
    const cutoff = Date.now() - days * 86400000;
    useHistory.setState((s) => ({ retentionDays: days, entries: s.entries.filter((x) => new Date(x.at).getTime() >= cutoff) }));
  },
  /** Volta o registro para como estava antes desta alteração */
  revert(id: string) {
    const e = useHistory.getState().entries.find((x) => x.id === id);
    if (!e || !e.before) return false;
    const before = e.before;
    db.set((s) => ({ [e.collection]: (s[e.collection] as { id: string }[]).map((x) => (x.id === e.entityId ? before : x)) }) as never);
    useHistory.setState((s) => ({ entries: s.entries.map((x) => (x.id === id ? { ...x, reverted: true } : x)) }));
    return true;
  },
  /** Para restaurar backup ou trocar dados de exemplo sem encher o histórico */
  pause<T>(fn: () => T): T {
    paused = true;
    try {
      return fn();
    } finally {
      paused = false;
    }
  },
  seed() {
    const { products, customers } = db.get();
    const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
    const entries: HistoryEntry[] = [];
    const p = products[0];
    if (p) {
      const old = Math.round(p.price * 0.9 * 100) / 100;
      entries.push({ id: "hs1", at: ago(5), entity: "preco", collection: "products", entityId: p.id, title: p.name, changes: [{ field: "price", label: "Preço de venda", before: fmt(old), after: fmt(p.price) }], before: { ...p, price: old }, actorName: "Ana Souza" });
    }
    const q = products[1];
    if (q) entries.push({ id: "hs2", at: ago(28), entity: "estoque", collection: "products", entityId: q.id, title: q.name, changes: [{ field: "stock", label: "Estoque", before: fmt(q.stock + 12), after: fmt(q.stock) }], before: { ...q, stock: q.stock + 12 }, actorName: "Carla Mendes" });
    const c = customers[0];
    if (c) entries.push({ id: "hs3", at: ago(50), entity: "cliente", collection: "customers", entityId: c.id, title: c.name, changes: [{ field: "phone", label: "Telefone", before: "(14) 99000-0000", after: fmt(c.phone) }], before: { ...c, phone: "(14) 99000-0000" }, actorName: "Dono" });
    useHistory.setState({ entries });
  },
};

/** Liga o "gravador": compara o banco antes e depois de cada mudança */
export function startHistoryWatcher() {
  return useDB.subscribe((next, prev) => {
    if (paused) return;
    if (next.products !== prev.products) {
      const old = new Map(prev.products.map((p) => [p.id, p]));
      for (const p of next.products) {
        const o = old.get(p.id);
        if (!o || o === p) continue;
        const { entity, changes } = diffProduct(o, p);
        if (changes.length) historyApi.record({ entity, collection: "products", entityId: p.id, title: p.name, changes, before: o });
      }
    }
    if (next.customers !== prev.customers) {
      const old = new Map(prev.customers.map((c) => [c.id, c]));
      for (const c of next.customers) {
        const o = old.get(c.id);
        if (!o || o === c) continue;
        const changes = diffFields(o, c, CUSTOMER_FIELDS);
        if (changes.length) historyApi.record({ entity: "cliente", collection: "customers", entityId: c.id, title: c.name, changes, before: o });
      }
    }
    if (next.sales !== prev.sales) {
      const old = new Map(prev.sales.map((s) => [s.id, s]));
      for (const s of next.sales) {
        const o = old.get(s.id);
        if (!o || o === s) continue;
        const changes = diffFields(o, s, SALE_FIELDS);
        if (changes.length) historyApi.record({ entity: "venda", collection: "sales", entityId: s.id, title: `Venda #${s.code}`, changes, before: o });
      }
    }
  });
}
