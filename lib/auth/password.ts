/**
 * Senhas dos funcionários: só o hash fica salvo (PBKDF2-SHA256 com salt aleatório).
 * Nunca guardamos a senha em texto puro, nem no localStorage.
 *
 * Em produção isso sai do navegador: o Supabase Auth guarda e confere a senha no servidor.
 *
 * Ponto único de hash e conferência (dono e funcionários): mesmos parâmetros nos dois lados
 * (PBKDF2-SHA256, salt hex de 16 bytes, 120 mil iterações, saída hex de 32 bytes).
 * Sem crypto.subtle (página servida em http fora de localhost, WebView antiga), usa a
 * implementação JS do @noble/hashes com os MESMOS parâmetros: o hash bate entre os dois.
 */

import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";

export const PBKDF2_ITERATIONS = 120_000;
export const MAX_ATTEMPTS = 5;
export const LOCK_MINUTES = 5;

const toHex = (buf: ArrayBuffer | Uint8Array) => Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => new Uint8Array(hex.match(/.{2}/g)?.map((h) => parseInt(h, 16)) ?? []);

export interface PasswordHash {
  hash: string;
  salt: string;
  iterations: number;
}

export function newSalt(bytes = 16) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** crypto.subtle só existe em contexto seguro (https ou localhost) */
export const hasSubtle = () => typeof globalThis.crypto !== "undefined" && !!globalThis.crypto.subtle;

async function derive(password: string, salt: string, iterations: number, forceJs: boolean): Promise<string> {
  const pw = new TextEncoder().encode(password);
  if (!forceJs && hasSubtle()) {
    const key = await crypto.subtle.importKey("raw", pw, "PBKDF2", false, ["deriveBits"]);
    return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(salt), iterations }, key, 256));
  }
  return toHex(await pbkdf2Async(sha256, pw, fromHex(salt), { c: iterations, dkLen: 32 }));
}

/** A senha é usada exatamente como digitada (sem trim): o mesmo texto no cadastro e no login. */
export async function hashPassword(password: string, salt = newSalt(), iterations = PBKDF2_ITERATIONS, opts: { forceJs?: boolean } = {}): Promise<PasswordHash> {
  return { hash: await derive(password, salt, iterations, !!opts.forceJs), salt, iterations };
}

/** Comparação em tempo constante (não vaza onde o hash difere) */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password: string, stored: PasswordHash, opts: { forceJs?: boolean } = {}): Promise<boolean> {
  if (!stored?.hash || !stored.salt || !stored.iterations) return false;
  const { hash } = await hashPassword(password, stored.salt, stored.iterations, opts);
  return safeEqual(hash, stored.hash.toLowerCase());
}

/** Senha forte e fácil de ditar: sem 0/O, 1/l/I */
export function generatePassword(length = 12) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*?"];
  const all = sets.join("");
  const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < length) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/* ───────────── Bloqueio por tentativas ───────────── */

export interface LockState {
  failed: number;
  lockedUntil?: string;
}

export function isLocked(s: LockState, now = new Date()) {
  return !!s.lockedUntil && new Date(s.lockedUntil).getTime() > now.getTime();
}

/** Minutos (arredondados para cima) até liberar */
export function minutesLeft(s: LockState, now = new Date()) {
  if (!isLocked(s, now)) return 0;
  return Math.ceil((new Date(s.lockedUntil!).getTime() - now.getTime()) / 60000);
}

/** Registra uma senha errada. Na 5ª seguida, bloqueia por 5 minutos e zera o contador. */
export function registerFailure(s: LockState, now = new Date()): LockState {
  const failed = (isLocked(s, now) ? 0 : s.failed) + 1;
  if (failed >= MAX_ATTEMPTS) return { failed: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60000).toISOString() };
  return { failed };
}

export const registerSuccess = (): LockState => ({ failed: 0 });
