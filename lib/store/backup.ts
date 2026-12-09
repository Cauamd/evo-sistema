"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { collectStores, encryptBackup, plainBackup } from "../domain/backup";
import { getBackupProvider, type StoredBackup } from "../integrations/backup";

interface BackupState {
  lastManualAt?: string;
  lastAutoAt?: string;
  /** Hora do backup automático diário ("02:00") */
  autoHour: string;
  autoEnabled: boolean;
  recent: StoredBackup[];
}

export const useBackup = create<BackupState>()(
  persist(() => ({ autoHour: "02:00", autoEnabled: true, recent: [] }) as BackupState, {
    name: "evo-backup",
    storage: createJSONStorage(() => localStorage),
    version: 1,
  }),
);

const set = (p: Partial<BackupState>) => useBackup.setState(p);

const sameDay = (a?: string, b = new Date()) => !!a && new Date(a).toDateString() === b.toDateString();

export const backupApi = {
  /** "Fazer backup agora": arquivo criptografado com a senha do dono, para baixar */
  async exportEncrypted(password: string) {
    const file = await encryptBackup(collectStores(localStorage), password);
    const text = JSON.stringify(file);
    const blob = new Blob([text], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `evo-backup-${new Date().toISOString().slice(0, 10)}.evobackup.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    set({ lastManualAt: file.createdAt });
    return { size: blob.size, at: file.createdAt };
  },
  /** Backup automático diário (simulado): roda ao abrir o sistema se ainda não rodou hoje */
  async runAutoIfDue(now = new Date()) {
    const s = useBackup.getState();
    if (!s.autoEnabled || sameDay(s.lastAutoAt, now)) return null;
    return backupApi.snapshot(true);
  },
  async snapshot(auto: boolean) {
    const file = plainBackup(collectStores(localStorage));
    const p = getBackupProvider();
    const meta = await p.upload(`bk_${Date.now().toString(36)}`, JSON.stringify(file), auto);
    set({ recent: await p.list(), ...(auto ? { lastAutoAt: meta.at } : { lastManualAt: meta.at }) });
    return meta;
  },
  async refresh() {
    set({ recent: await getBackupProvider().list() });
  },
  setAuto(p: Partial<Pick<BackupState, "autoEnabled" | "autoHour">>) {
    set(p);
  },
};
