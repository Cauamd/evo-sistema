"use client";

import { MessageCircle, Pause, Play } from "lucide-react";
import { KIND_LABEL, remindersApi, useReminders } from "@/lib/store/reminders";
import { useHasFeature } from "@/lib/store/ui";
import { dateTimeBR } from "@/lib/format";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";

const TONE = { agendado: "info", enviado: "sucesso", falhou: "erro", cancelado: "neutral" } as const;
const LABEL = { agendado: "Agendado", enviado: "Enviado", falhou: "Falhou", cancelado: "Cancelado" } as const;

/** Lembretes de cobrança deste cliente (some quando o plano não tem o recurso) */
export function CustomerReminders({ customerId }: { customerId: string }) {
  const ok = useHasFeature("lembretes-whatsapp");
  const queue = useReminders((s) => s.queue);
  const items = queue.filter((q) => q.customerId === customerId);
  const paused = useReminders((s) => s.paused.includes(customerId));
  if (!ok || (!items.length && !paused)) return null;
  return (
    <Card className="p-5">
      <CardHeader
        icon={<MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        title="Lembretes de cobrança"
        actions={
          <Button size="sm" variant="ghost" aria-pressed={paused} icon={paused ? <Play className="h-4 w-4" strokeWidth={1.75} /> : <Pause className="h-4 w-4" strokeWidth={1.75} />} onClick={() => remindersApi.togglePause(customerId)}>
            {paused ? "Retomar" : "Pausar"}
          </Button>
        }
      />
      {paused && <p className="mt-2 text-[14px] text-aviso-ink">Lembretes pausados para este cliente.</p>}
      <ul className="mt-3 divide-y divide-[var(--line-light)]">
        {items.slice(0, 8).map((q) => (
          <li key={q.id} className="flex flex-wrap items-center gap-2 py-2 text-[14px]">
            <Badge tone={TONE[q.status]}>{LABEL[q.status]}</Badge>
            <span className="text-ink">{KIND_LABEL[q.kind]}</span>
            <span className="t-caption ml-auto text-ink-soft">{dateTimeBR(q.sentAt ?? q.scheduledFor)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
