"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { buildSeed, emptyData, type SeedData } from "../seed";
import type { BusinessType } from "../business";

/**
 * "Banco" local. Toda leitura/escrita das telas passa pelos módulos
 * lib/store/{customers,products,sales,suppliers,purchases}.ts, que têm a
 * mesma forma de uma API (list, get, create, update, remove). Para ligar um
 * back-end, troque o corpo dessas funções por fetch() e mantenha as telas.
 */
export interface DBState extends SeedData {
  version: number;
}

const DATA_VERSION = 3;

export const useDB = create<DBState>()(
  persist(() => ({ ...buildSeed(), version: DATA_VERSION }), {
    name: "evo-data",
    storage: createJSONStorage(() => localStorage),
    version: DATA_VERSION,
    // v1 não tinha custo, custo por item vendido nem forma de pagamento:
    // como é tudo dado local de demonstração, recomeça com o exemplo novo.
    // v2 → v3: entram movimentações de estoque e caixas (começam vazios, sem perder nada).
    migrate: (persisted, from) => {
      if (from < 2) return { ...buildSeed(), version: DATA_VERSION } as DBState;
      const p = persisted as Partial<DBState>;
      return { ...p, stockMovements: p.stockMovements ?? [], cashSessions: p.cashSessions ?? [], version: DATA_VERSION } as DBState;
    },
  }),
);

export const db = {
  get: () => useDB.getState(),
  set: (fn: (s: DBState) => Partial<DBState>) => useDB.setState((s) => fn(s)),
  resetToSample: (businessType: BusinessType | null = null) => useDB.setState({ ...buildSeed(new Date(), businessType), version: DATA_VERSION }),
  resetToEmpty: () => useDB.setState({ ...emptyData(), version: DATA_VERSION }),
};

/** Simula a latência de uma API (para skeletons e estados de carregamento) */
export const delay = (ms = 350) => new Promise((r) => setTimeout(r, ms));
