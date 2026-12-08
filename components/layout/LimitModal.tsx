"use client";

import { ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { LIMIT_LABEL, limitText, planById, planPriceLabel, PLAN_LABEL } from "@/lib/plans";
import { useLimitModal } from "@/lib/store/limits";
import { useUI } from "@/lib/store/ui";

/** "Você chegou ao limite do teste": aparece quando o Essencial não comporta mais um item */
export function LimitModal() {
  const { shown, kind, close } = useLimitModal();
  const plan = useUI((s) => s.plan);
  if (!kind) return null;
  const pro = planById("pro");
  const limit = plan === "teste" ? null : planById(plan).limits[kind];
  return (
    <Modal
      open={shown}
      onClose={close}
      size="sm"
      title="Você chegou ao limite do teste"
      description={`O ${PLAN_LABEL[plan]} comporta ${limitText(limit, kind)}. No Pro não tem limite.`}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Agora não
          </Button>
          <Button variant="primary" href="/planos?assinar=pro" onClick={close}>
            Ir para o Pro · {planPriceLabel(pro)}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-[14px] bg-lav-clara px-4 py-3 text-[14px] leading-[22px] text-ink">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo" strokeWidth={1.75} aria-hidden />
        <p>
          Nada foi perdido: o que você digitou continua no formulário e todos os seus {LIMIT_LABEL[kind].many} seguem salvos. Ao virar Pro, é só tocar em salvar de novo.
        </p>
      </div>
    </Modal>
  );
}
