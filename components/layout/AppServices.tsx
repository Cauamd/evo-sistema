"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/lib/store/auth";
import { teamApi, useTeam } from "@/lib/store/team";
import { useUI } from "@/lib/store/ui";
import { hasFeature } from "@/lib/plans";
import { startHistoryWatcher } from "@/lib/store/history";
import { backupApi } from "@/lib/store/backup";
import { seedDeluxeOnce } from "@/lib/demoSeed";
import { remindersApi, useReminders } from "@/lib/store/reminders";
import { useCharges } from "@/lib/store/charges";
import { db, useDB } from "@/lib/store/db";

/** Funcionário logado: mantém a sessão viva e sai na hora se o dono derrubar o acesso */
export function StaffGuard() {
  const router = useRouter();
  const session = useAuth((s) => s.session);
  useEffect(() => {
    const id = session?.staffSessionId;
    if (!id) return;
    const check = async () => {
      // pega mudanças feitas em outra aba (o dono derrubando a sessão)
      await useTeam.persist.rehydrate();
      if (!teamApi.sessionAlive(id)) {
        useAuth.getState().logout();
        toast("Sua sessão foi encerrada pelo dono do negócio.");
        router.replace("/login?funcionario=1");
        return;
      }
      teamApi.touchSession(id);
    };
    const t = setInterval(check, 20000);
    const onStorage = (e: StorageEvent) => e.key === "evo-team" && void check();
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(t);
      window.removeEventListener("storage", onStorage);
    };
  }, [session?.staffSessionId, router]);
  return null;
}

/** Tarefas de fundo: exemplo Deluxe na 1ª vez, histórico, backup diário e fila de lembretes */
export function AppServices() {
  const plan = useUI((s) => s.plan);
  const charges = useCharges((s) => s.charges);
  const customers = useDB((s) => s.customers);
  const rules = useReminders((s) => s.rules);
  const templates = useReminders((s) => s.templates);
  const paused = useReminders((s) => s.paused);

  useEffect(() => {
    seedDeluxeOnce();
    return startHistoryWatcher();
  }, []);

  useEffect(() => {
    if (!hasFeature(plan, "backup-diario")) return;
    void backupApi.runAutoIfDue().then((b) => b && toast("Backup automático de hoje feito", { description: "As 7 cópias mais recentes ficam em Configurações > Segurança." }));
  }, [plan]);

  useEffect(() => {
    if (!hasFeature(plan, "lembretes-whatsapp")) return;
    remindersApi.sync(charges, db.get().customers);
    void remindersApi.process();
    const t = setInterval(() => void remindersApi.process(), 60000);
    return () => clearInterval(t);
  }, [plan, charges, customers, rules, templates, paused]);

  return null;
}
