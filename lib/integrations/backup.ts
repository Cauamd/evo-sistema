/**
 * Cópia de segurança na nuvem. Deluxe ("backup-diario").
 *
 * PONTO DE TROCA: implemente BackupProvider com o armazenamento real (ex.: Supabase Storage,
 * por usuário, com o arquivo já criptografado no navegador) e registre com setBackupProvider().
 * O mock guarda no próprio navegador (localStorage), então não protege contra perder o aparelho.
 */
export interface StoredBackup {
  id: string;
  at: string;
  size: number;
  auto: boolean;
}

export interface BackupProvider {
  readonly name: string;
  upload(id: string, payload: string, auto: boolean): Promise<StoredBackup>;
  list(): Promise<StoredBackup[]>;
  download(id: string): Promise<string | null>;
  remove(id: string): Promise<void>;
}

const KEY = "evo-backups-local";

/** MOCK: até 7 cópias no localStorage deste navegador */
export class LocalBackupProvider implements BackupProvider {
  readonly name = "Armazenamento local (simulado)";
  private read(): (StoredBackup & { payload: string })[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {
      return [];
    }
  }
  private write(v: (StoredBackup & { payload: string })[]) {
    localStorage.setItem(KEY, JSON.stringify(v));
  }
  async upload(id: string, payload: string, auto: boolean) {
    const b = { id, at: new Date().toISOString(), size: new Blob([payload]).size, auto, payload };
    this.write([b, ...this.read()].slice(0, 7));
    return { id: b.id, at: b.at, size: b.size, auto };
  }
  async list() {
    return this.read().map(({ payload: _p, ...meta }) => meta);
  }
  async download(id: string) {
    return this.read().find((b) => b.id === id)?.payload ?? null;
  }
  async remove(id: string) {
    this.write(this.read().filter((b) => b.id !== id));
  }
}

let provider: BackupProvider = new LocalBackupProvider();
export const getBackupProvider = () => provider;
export const setBackupProvider = (p: BackupProvider) => {
  provider = p;
};
