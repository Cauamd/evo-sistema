"use client";

/**
 * Confirmação do dono por biometria (WebAuthn, autenticador do aparelho:
 * digital, rosto ou PIN do sistema). Usado para aprovar pagamentos.
 *
 * Front-only: guardamos só o id da credencial no navegador e conferimos que o
 * aparelho confirmou a pessoa. Em produção, o desafio vem do servidor e a
 * assinatura é verificada lá, com a chave pública salva no cadastro.
 */

const key = (email: string) => `evo-biometria:${email}`;

const toB64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const challenge = () => crypto.getRandomValues(new Uint8Array(32));

export async function biometricAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential || !window.isSecureContext) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export const biometricRegistered = (email: string) => typeof localStorage !== "undefined" && !!localStorage.getItem(key(email));

export async function registerBiometric(email: string, name: string): Promise<boolean> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge(),
        rp: { name: "Evo" },
        user: { id: new TextEncoder().encode(email), name: email, displayName: name },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    localStorage.setItem(key(email), toB64(cred.rawId));
    return true;
  } catch {
    return false;
  }
}

export async function verifyBiometric(email: string): Promise<boolean> {
  const id = localStorage.getItem(key(email));
  if (!id) return false;
  try {
    const a = await navigator.credentials.get({
      publicKey: { challenge: challenge(), allowCredentials: [{ type: "public-key", id: fromB64(id) }], userVerification: "required", timeout: 60000 },
    });
    return !!a;
  } catch {
    return false;
  }
}

export function forgetBiometric(email: string) {
  localStorage.removeItem(key(email));
}
