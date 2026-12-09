"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useAuth } from "@/lib/store/auth";
import { getAuthProvider } from "@/lib/auth/provider";
import { passwordStrength } from "@/lib/validators";
import { PasswordField } from "./PasswordField";

/** Primeiro acesso (ou depois de o dono redefinir): o funcionário cria a própria senha */
export function ChangePasswordGate() {
  const must = useAuth((s) => !!s.session?.mustChangePassword);
  const name = useAuth((s) => s.session?.name.split(" ")[0] ?? "");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordStrength(next).level < 2 || next.length < 8) return setErr("Use pelo menos 8 caracteres, misturando letras e números.");
    if (next !== conf) return setErr("A confirmação não bate com a senha nova.");
    if (next === cur) return setErr("A senha nova precisa ser diferente da que o dono definiu.");
    setBusy(true);
    try {
      await getAuthProvider().changePassword(cur, next);
      toast.success("Senha nova salva. Só você sabe ela.");
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Não deu para trocar agora.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={must} onClose={() => {}} size="sm" title={`Oi, ${name}! Crie sua senha`} description="O dono definiu uma senha provisória. Troque por uma que só você saiba antes de começar.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Senha provisória" htmlFor="cp-cur">
          <PasswordField id="cp-cur" value={cur} onChange={setCur} generate={false} autoComplete="current-password" placeholder="A que o dono te passou" />
        </Field>
        <Field label="Senha nova" htmlFor="cp-new">
          <PasswordField id="cp-new" value={next} onChange={setNext} />
        </Field>
        <Field label="Confirme a senha nova" htmlFor="cp-conf">
          <PasswordField id="cp-conf" value={conf} onChange={setConf} generate={false} />
        </Field>
        {err && (
          <p role="alert" className="rounded-ctl bg-erro/10 px-3 py-2 text-[14px] text-erro-ink">
            {err}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" loading={busy}>
          Salvar senha nova
        </Button>
      </form>
    </Modal>
  );
}
