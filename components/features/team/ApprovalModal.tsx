"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Fingerprint, KeyRound, ShieldCheck, XCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { useAuth } from "@/lib/store/auth";
import { PaymentError, teamApi, useTeam, type TeamPayment } from "@/lib/store/team";
import { getPaymentProvider } from "@/lib/payments/provider";
import { biometricAvailable, biometricRegistered, registerBiometric, verifyBiometric } from "@/lib/ownerAuth";
import { maskPixView, periodLabel } from "@/lib/domain/payroll";
import { dateBR, money } from "@/lib/format";

type Phase = "resumo" | "processando" | "pago" | "falhou";

/**
 * Aprovação obrigatória: mostra quem, quanto, quando e o saldo; só paga depois
 * de o dono confirmar com biometria ou senha. Respeita o limite diário.
 */
export function ApprovalModal({ payment, onClose }: { payment: TeamPayment | null; onClose: () => void }) {
  const session = useAuth((s) => s.session);
  const verifyPassword = useAuth((s) => s.verifyPassword);
  const employee = useTeam((s) => s.employees.find((e) => e.id === payment?.employeeId));
  const limit = useTeam((s) => s.settings.dailyLimit);
  const live = useTeam((s) => s.payments.find((p) => p.id === payment?.id)) ?? payment;
  const [balance, setBalance] = useState<number | null>(null);
  const [bio, setBio] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<Phase>("resumo");
  const open = !!payment;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    getPaymentProvider()
      .balance()
      .then((b) => alive && setBalance(b));
    biometricAvailable().then((ok) => alive && setBio(ok));
    return () => {
      alive = false;
    };
  }, [open]);

  if (!live) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;

  const paidToday = teamApi.paidToday();
  const remaining = Math.max(0, limit - paidToday);
  const overLimit = live.total > remaining;
  const noBalance = balance !== null && live.total > balance;
  const blocked = overLimit || noBalance || !employee?.pixKey;

  const pay = async () => {
    setPhase("processando");
    try {
      const r = await teamApi.approve(live.id);
      setPhase(r.status === "pago" ? "pago" : "falhou");
      if (r.status === "pago") getPaymentProvider().balance().then(setBalance);
    } catch (e) {
      setError(e instanceof PaymentError ? e.message : "Não deu para pagar agora.");
      setPhase("resumo");
    }
  };

  const withBiometric = async () => {
    setError("");
    const email = session?.email ?? "";
    if (!biometricRegistered(email)) {
      const ok = await registerBiometric(email, session?.name ?? email);
      if (!ok) return setError("Não deu para ativar a biometria. Use a senha.");
    }
    if (await verifyBiometric(email)) pay();
    else setError("A biometria não confirmou. Tente de novo ou use a senha.");
  };

  const withPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (await verifyPassword(password)) {
      setPassword("");
      pay();
    } else setError("Senha incorreta.");
  };

  const close = () => {
    setPhase("resumo");
    setError("");
    setPassword("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={phase === "processando" ? () => {} : close}
      size="sm"
      title={phase === "pago" ? "Pagamento feito" : phase === "falhou" ? "O pagamento não passou" : "Aprovar pagamento"}
      description={phase === "resumo" ? "Nada sai da sua conta sem você confirmar." : undefined}
      footer={
        phase === "pago" ? (
          <>
            <Button variant="secondary" href={`/recibo/${live.id}?tipo=comprovante`} external>
              Ver comprovante
            </Button>
            <Button variant="primary" onClick={close}>
              Pronto
            </Button>
          </>
        ) : phase === "falhou" ? (
          <>
            <Button variant="secondary" onClick={close}>
              Fechar
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                teamApi.retry(live.id);
                close();
              }}
            >
              Voltar para a agenda
            </Button>
          </>
        ) : undefined
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {phase === "pago" || phase === "falhou" ? (
          <motion.div key={phase} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-2 text-center">
            {phase === "pago" ? <CheckCircle2 className="h-12 w-12 text-sucesso-ink" strokeWidth={1.5} aria-hidden /> : <XCircle className="h-12 w-12 text-erro-ink" strokeWidth={1.5} aria-hidden />}
            <p className="t-h5 mt-3 text-ink">
              {money(live.total)} para {live.employeeName}
            </p>
            <p className="mt-1 text-[14px] text-ink-soft">{phase === "pago" ? `Comprovante ${live.receiptId ?? ""}` : live.failReason}</p>
          </motion.div>
        ) : (
          <motion.div key="resumo" className="space-y-4">
            <dl className="divide-y divide-[var(--line-light)] rounded-[14px] border border-[var(--line-light)] bg-white text-[14px]">
              {[
                ["Quem", `${live.employeeName}${employee?.pixKey ? ` · Pix ${maskPixView(employee.pixKey)}` : ""}`],
                ["Quanto", money(live.total)],
                ["Referente a", periodLabel(live.period)],
                ["Quando", `Agora (vence ${dateBR(live.dueDate)})`],
                ["Saldo na conta", balance === null ? "consultando…" : money(balance)],
                ["Limite de hoje", `${money(remaining)} de ${money(limit)}`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-ink-soft">{k}</dt>
                  <dd className="t-data text-right text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            {!employee?.pixKey && <p className="text-[14px] text-erro-ink">Cadastre a chave Pix de {live.employeeName} para pagar pela conta.</p>}
            {overLimit && <p className="text-[14px] text-erro-ink">Passa do limite de hoje. Pague amanhã ou aumente o limite na aba Configurar.</p>}
            {noBalance && <p className="text-[14px] text-erro-ink">Saldo insuficiente na conta.</p>}

            <div className="space-y-3 rounded-[14px] bg-lav-clara px-4 py-4">
              <p className="flex items-center gap-2 text-[14px] font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-indigo" strokeWidth={1.75} aria-hidden /> Confirme que é você
              </p>
              {bio && (
                <Button variant="dark" className="w-full" onClick={withBiometric} disabled={blocked || phase === "processando"} icon={<Fingerprint className="h-4 w-4" strokeWidth={1.75} />}>
                  {biometricRegistered(session?.email ?? "") ? "Confirmar com biometria" : "Ativar biometria e confirmar"}
                </Button>
              )}
              <form onSubmit={withPassword} className="flex items-end gap-2">
                <Field label={bio ? "Ou com a sua senha" : "Sua senha"} htmlFor="ap-pass" className="flex-1">
                  <Input id="ap-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={blocked} />
                </Field>
                <Button type="submit" variant="primary" loading={phase === "processando"} disabled={blocked || !password} icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} />}>
                  Pagar
                </Button>
              </form>
              {error && (
                <p role="alert" className="t-caption animate-shake text-erro-ink">
                  {error}
                </p>
              )}
            </div>
            <p className="t-caption text-ink-soft">Pagamento simulado: nenhum dinheiro de verdade é movido nesta versão.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}
