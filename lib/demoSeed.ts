"use client";

import { chargesApi, useCharges } from "./store/charges";
import { remindersApi } from "./store/reminders";
import { financeApi } from "./store/finance";
import { historyApi } from "./store/history";
import { supportApi } from "./store/support";
import { reconcileApi } from "./store/reconcile";
import { SAMPLE_UNITS, useUnits } from "./store/units";
import { db } from "./store/db";

const FLAG = "evo-deluxe-seed";

/**
 * Dados de demonstração dos recursos Deluxe, coerentes com o exemplo do banco:
 * 2 unidades, cobranças em todos os status, despesas, lembretes, histórico e chamados.
 * (Funcionários: teamApi.resetToSample. Extrato: arquivos em /public/exemplos.)
 */
export function seedDeluxeDemo() {
  historyApi.pause(() => {
    useUnits.setState({ units: SAMPLE_UNITS, current: "all", allocations: {}, transfers: [] });
    chargesApi.seed();
    remindersApi.seedHistory(useCharges.getState().charges, db.get().customers);
    financeApi.seed();
    supportApi.seed();
    reconcileApi.clear();
    historyApi.seed();
  });
  localStorage.setItem(FLAG, "1");
}

export function clearDeluxeDemo() {
  historyApi.pause(() => {
    chargesApi.reset();
    financeApi.reset();
    reconcileApi.clear();
  });
  localStorage.setItem(FLAG, "1");
}

/** Primeira vez que abre esta versão: entra o exemplo Deluxe (sem mexer no que já existe) */
export function seedDeluxeOnce() {
  if (localStorage.getItem(FLAG)) return;
  if (!db.get().customers.length) {
    localStorage.setItem(FLAG, "1");
    return;
  }
  seedDeluxeDemo();
}
