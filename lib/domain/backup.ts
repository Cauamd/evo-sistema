/**
 * Backup: junta os dados da Evo (chaves "evo-*" do localStorage), criptografa com a senha
 * do dono (AES-GCM, chave por PBKDF2) e confere o arquivo antes de restaurar.
 */

export const BACKUP_FORMAT = "evo-backup";
export const BACKUP_VERSION = 1;
/** Nunca entram no backup: sessão aberta, cópias locais e preferências da aba */
const EXCLUDED = new Set(["evo-auth", "evo-backups-local", "evo-tab"]);

export interface BackupData {
  /** chave do localStorage → JSON salvo */
  stores: Record<string, string>;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  encrypted: boolean;
  salt?: string;
  iv?: string;
  iterations?: number;
  /** base64 do AES-GCM, ou o JSON de BackupData sem criptografia (backups automáticos locais) */
  payload: string;
}

export function collectStores(storage: Pick<Storage, "length" | "key" | "getItem">): BackupData {
  const stores: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !k.startsWith("evo-") || EXCLUDED.has(k)) continue;
    const v = storage.getItem(k);
    if (v !== null) stores[k] = v;
  }
  return { stores };
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Em blocos, para não estourar a pilha com arquivos grandes */
function toB64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function encryptBackup(data: BackupData, password: string, now = new Date()): Promise<BackupFile> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 150_000;
  const key = await keyFrom(password, salt, iterations);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), encrypted: true, salt: b64(salt), iv: b64(iv), iterations, payload: toB64(new Uint8Array(cipher)) };
}

export function plainBackup(data: BackupData, now = new Date()): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), encrypted: false, payload: JSON.stringify(data) };
}

export class BackupError extends Error {}

/** Lê o arquivo, confere formato e versão. Não restaura nada. */
export function parseBackupFile(text: string): BackupFile {
  let f: Partial<BackupFile>;
  try {
    f = JSON.parse(text);
  } catch {
    throw new BackupError("Esse arquivo não é um backup da Evo (não consegui ler).");
  }
  if (f.format !== BACKUP_FORMAT || typeof f.payload !== "string") throw new BackupError("Esse arquivo não é um backup da Evo.");
  if ((f.version ?? 0) > BACKUP_VERSION) throw new BackupError("Esse backup é de uma versão mais nova da Evo. Atualize a página e tente de novo.");
  if (f.encrypted && (!f.salt || !f.iv)) throw new BackupError("O backup está incompleto.");
  return f as BackupFile;
}

export async function openBackup(file: BackupFile, password?: string): Promise<BackupData> {
  let json = file.payload;
  if (file.encrypted) {
    if (!password) throw new BackupError("Digite a senha usada para criar o backup.");
    try {
      const key = await keyFrom(password, unb64(file.salt!), file.iterations ?? 150_000);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(file.iv!) }, key, unb64(file.payload));
      json = new TextDecoder().decode(plain);
    } catch {
      throw new BackupError("Senha errada ou arquivo danificado.");
    }
  }
  let data: BackupData;
  try {
    data = JSON.parse(json);
  } catch {
    throw new BackupError("O conteúdo do backup está danificado.");
  }
  if (!data || typeof data.stores !== "object") throw new BackupError("O conteúdo do backup está danificado.");
  for (const [k, v] of Object.entries(data.stores)) {
    if (!k.startsWith("evo-") || typeof v !== "string") throw new BackupError("O backup tem dados inesperados e não foi aberto.");
    try {
      JSON.parse(v);
    } catch {
      throw new BackupError(`Parte do backup (${k}) está danificada.`);
    }
  }
  return data;
}

export interface BackupSummary {
  label: string;
  count: number;
}

/** Prévia do que será restaurado (antes de confirmar) */
export function summarizeBackup(data: BackupData): BackupSummary[] {
  const state = (k: string) => {
    try {
      return (JSON.parse(data.stores[k] ?? "null")?.state ?? {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  const d = state("evo-data");
  const t = state("evo-team");
  const c = state("evo-charges");
  const f = state("evo-finance");
  return [
    { label: "Clientes", count: len(d.customers) },
    { label: "Produtos", count: len(d.products) },
    { label: "Vendas", count: len(d.sales) },
    { label: "Compras", count: len(d.purchases) },
    { label: "Fornecedores", count: len(d.suppliers) },
    { label: "Funcionários", count: len(t.employees) },
    { label: "Cobranças", count: len(c.charges) },
    { label: "Despesas", count: len(f.expenses) },
  ];
}

export function restoreStores(data: BackupData, storage: Pick<Storage, "setItem">) {
  for (const [k, v] of Object.entries(data.stores)) storage.setItem(k, v);
}
