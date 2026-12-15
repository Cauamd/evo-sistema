"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Command } from "cmdk";
import { toast } from "sonner";
import { BookOpen, Crown, LifeBuoy, Mail, MessageCircle, Paperclip, Search, Timer } from "lucide-react";
import { RESPONSE_HOURS, supportApi, useSupport, type Ticket } from "@/lib/store/support";
import { businessMinutesLeft } from "@/lib/domain/support";
import { EVO_CONTACT, evoWhatsApp, hasFeature } from "@/lib/plans";
import { useUI } from "@/lib/store/ui";
import { useAuth } from "@/lib/store/auth";
import { dateTimeBR, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, SectionTag, useSimulatedLoading } from "@/components/ui/primitives";

const ARTICLES = [
  { id: "a1", title: "Como importar produtos por planilha", tags: "produtos excel csv importar", body: "Em Produtos, use “Importar planilha”. A Evo aceita CSV e Excel salvo como CSV. Colunas: nome, categoria, custo, preço e estoque. Confira a prévia antes de confirmar." },
  { id: "a2", title: "Criar o login de um funcionário", tags: "equipe acesso senha usuario funcionario", body: "Em Equipe → Acessos, toque em “Criar acesso”. Defina o usuário, a senha (ou gere uma) e o perfil. Ele entra pela aba “Sou funcionário” na tela de login." },
  { id: "a3", title: "Esconder lucro e custo do vendedor", tags: "permissao lucro custo vendedor caixa", body: "Os perfis Vendedor e Caixa já vêm sem “ver lucro e custo”. Para mudar, edite o acesso do funcionário e marque ou desmarque essa permissão." },
  { id: "a4", title: "Gerar uma cobrança Pix ou boleto", tags: "cobranca pix boleto cartao link", body: "Abra a venda a receber e toque em “Cobrar”, ou vá em Cobranças → Nova cobrança. Copie o Pix, a linha digitável ou o link e mande para o cliente." },
  { id: "a5", title: "Conciliar o extrato do banco", tags: "extrato ofx csv conciliacao banco", body: "Baixe o extrato em OFX no app do banco e importe em Conciliação. A Evo sugere o par de cada lançamento; é só aceitar ou criar um lançamento novo." },
  { id: "a6", title: "Fazer e restaurar backup", tags: "backup seguranca restaurar senha", body: "Em Configurações → Segurança, toque em “Fazer backup agora”. O arquivo sai criptografado com a sua senha. Para voltar, use “Restaurar de arquivo”." },
  { id: "a7", title: "Colocar meu logo nos recibos", tags: "marca logo recibo personalizacao cor", body: "Em Perfil → Personalização, envie o logo e escolha as cores. Recibos, orçamentos e o site passam a usar a sua marca." },
  { id: "a8", title: "Como ter meu site", tags: "site dominio landing pagina", body: "Em Meu site, escolha o tipo de landing e o modelo, preencha as informações do negócio e toque em “Montar com a Evo no WhatsApp”. A gente monta a página com você, inclusive o domínio. Nos planos Completo e Deluxe a landing sai com desconto." },
];

function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Countdown({ t }: { t: Ticket }) {
  const now = useNow();
  if (t.status !== "aberto") return null;
  const m = businessMinutesLeft(now, new Date(t.dueAt));
  const late = m <= 0;
  return (
    <span className={cn("t-data inline-flex items-center gap-1 text-[12px]", late ? "text-erro-ink" : m < 30 ? "text-aviso-ink" : "text-ink-soft")}>
      <Timer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
      {late ? "Prazo passou, já estamos vendo" : `Resposta em até ${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")} úteis`}
    </span>
  );
}

const ticketSchema = z.object({
  subject: z.string().trim().min(4, "Conte em poucas palavras"),
  description: z.string().trim().min(10, "Explique um pouco mais (10+ letras)"),
});

function NewTicket({ open, onClose, priority, hours }: { open: boolean; onClose: () => void; priority: boolean; hours: number }) {
  const [file, setFile] = useState<string>("");
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof ticketSchema>>({ resolver: zodResolver(ticketSchema), defaultValues: { subject: "", description: "" } });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Abrir chamado"
      description={`Resposta em até ${hours}h úteis (seg a sex, 9h às 18h).`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="tk-form">
            Enviar
          </Button>
        </>
      }
    >
      <form
        id="tk-form"
        noValidate
        className="space-y-4"
        onSubmit={handleSubmit((v) => {
          const t = supportApi.open({ ...v, attachment: file || undefined, priority }, new Date(), hours);
          toast.success(`Chamado #${t.code} aberto`, { description: "Avisamos por aqui e no WhatsApp." });
          reset();
          setFile("");
          onClose();
        })}
      >
        <Field label="Assunto" htmlFor="tk-s" error={errors.subject?.message}>
          <Input id="tk-s" data-autofocus invalid={!!errors.subject} {...register("subject")} />
        </Field>
        <Field label="O que aconteceu?" htmlFor="tk-d" error={errors.description?.message}>
          <Textarea id="tk-d" rows={4} invalid={!!errors.description} {...register("description")} />
        </Field>
        <Field label="Anexo (print da tela)" htmlFor="tk-f" optional hint="Envio simulado: guardamos só o nome do arquivo.">
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-ctl border border-dashed border-[var(--line-light-hover)] bg-white px-3 text-[14px] text-ink-soft">
            <Paperclip className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            <span className="truncate">{file || "Escolher arquivo"}</span>
            <input id="tk-f" type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
          </label>
        </Field>
      </form>
    </Modal>
  );
}

function HelpSearch() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(ARTICLES[0].id);
  const art = ARTICLES.find((a) => a.id === open);
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader icon={<BookOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="Central de ajuda" subtitle="Respostas rápidas para as dúvidas mais comuns." />
      <Command label="Buscar na ajuda" className="mt-4" loop>
        <div className="flex h-11 items-center gap-2 rounded-ctl border border-[var(--line-light)] bg-white px-3 focus-within:border-indigo">
          <Search className="h-4 w-4 text-ink-soft" strokeWidth={1.75} aria-hidden />
          <Command.Input value={q} onValueChange={setQ} placeholder="Ex.: senha, boleto, backup…" className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-soft/70" />
        </div>
        <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Command.List className="max-h-[300px] overflow-y-auto">
            <Command.Empty className="py-4 text-[14px] text-ink-soft">Nada encontrado. Abra um chamado que a gente responde.</Command.Empty>
            {ARTICLES.map((a) => (
              <Command.Item key={a.id} value={`${a.title} ${a.tags}`} onSelect={() => setOpen(a.id)} className={cn("cursor-pointer rounded-[10px] px-3 py-2.5 text-[14px] text-ink data-[selected=true]:bg-lav-clara", open === a.id && "font-medium")}>
                {a.title}
              </Command.Item>
            ))}
          </Command.List>
          {art && (
            <article className="rounded-ctl bg-lav-clara/60 p-4" aria-live="polite">
              <h3 className="t-h6 text-ink">{art.title}</h3>
              <p className="mt-2 text-[14px] leading-6 text-ink-soft">{art.body}</p>
            </article>
          )}
        </div>
      </Command>
    </Card>
  );
}

export default function SupportPage() {
  const loading = useSimulatedLoading();
  const plan = useUI((s) => s.plan);
  const session = useAuth((s) => s.session);
  const tickets = useSupport((s) => s.tickets);
  const [creating, setCreating] = useState(false);
  const priority = hasFeature(plan, "suporte-prioritario");
  const whats = hasFeature(plan, "suporte-whatsapp");
  const email = hasFeature(plan, "suporte-email");
  const hours = priority ? RESPONSE_HOURS.prioritario : whats ? RESPONSE_HOURS.whatsapp : RESPONSE_HOURS.email;
  if (loading) return <PageSkeleton />;
  const waMsg = `Oi, Evo! Sou ${session?.name ?? ""} da ${session?.business ?? ""}${priority ? " (Deluxe, suporte prioritário)" : ""}. Preciso de ajuda com: `;
  return (
    <div className="space-y-5">
      <PageHeader
        tag={<SectionTag>Ajuda</SectionTag>}
        first="Suporte."
        second="A gente resolve junto com você."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {priority && (
              <Badge tone="indigo" className="gap-1">
                <Crown className="h-3.5 w-3.5" aria-hidden /> Suporte prioritário
              </Badge>
            )}
            <Button variant="secondary" icon={<LifeBuoy className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setCreating(true)}>
              Abrir chamado
            </Button>
          </div>
        }
      />

      {priority ? (
        <Card className="flex flex-wrap items-center gap-4 border-indigo/30 bg-[linear-gradient(160deg,#0A0B1E_0%,#12143A_100%)] p-5 text-lav-clara sm:p-6">
          <div className="min-w-0 flex-1">
            <p className="t-h5">WhatsApp prioritário</p>
            <p className="text-[14px] text-lav-suave">Fila na frente, resposta em até {RESPONSE_HOURS.prioritario}h úteis. {EVO_CONTACT.whatsappLabel}</p>
          </div>
          <Button variant="primary" size="lg" href={evoWhatsApp(waMsg)} external icon={<MessageCircle className="h-5 w-5" strokeWidth={1.75} />}>
            Chamar agora
          </Button>
        </Card>
      ) : (
        <Callout
          tone="info"
          title={whats ? `Seu plano tem suporte no WhatsApp (até ${RESPONSE_HOURS.whatsapp}h úteis).` : email ? `Seu plano tem suporte por e-mail (até ${RESPONSE_HOURS.email}h úteis).` : "Seu plano tem a central de ajuda."}
          action={
            <Button size="sm" variant="secondary" href="/planos">
              Quero resposta em 2h
            </Button>
          }
        >
          {whats ? (
            <a className="underline" href={evoWhatsApp(waMsg)} target="_blank" rel="noreferrer">
              Chamar no WhatsApp
            </a>
          ) : email ? (
            <a className="inline-flex items-center gap-1 underline" href={`mailto:${EVO_CONTACT.email}`}>
              <Mail className="h-4 w-4" aria-hidden /> {EVO_CONTACT.email}
            </a>
          ) : (
            "No Deluxe, você tem WhatsApp prioritário com resposta em até 2h úteis."
          )}
        </Callout>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title="Meus chamados" subtitle={`${tickets.filter((t) => t.status === "aberto").length} em aberto`} />
          {tickets.length === 0 ? (
            <EmptyState illustration="search" title="Nenhum chamado" description="Quando precisar, abra um chamado. Respondemos aqui." className="py-8" />
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line-light)]">
              {tickets.map((t) => (
                <li key={t.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-data text-[13px] text-ink-soft">#{t.code}</span>
                    <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{t.subject}</span>
                    <Badge tone={t.status === "resolvido" ? "sucesso" : t.status === "respondido" ? "info" : "aviso"}>{t.status === "resolvido" ? "Resolvido" : t.status === "respondido" ? "Respondido" : "Aberto"}</Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <span className="t-caption text-ink-soft">{dateTimeBR(t.createdAt)}</span>
                    {t.attachment && (
                      <span className="t-caption inline-flex items-center gap-1 text-ink-soft">
                        <Paperclip className="h-3 w-3" aria-hidden /> {t.attachment}
                      </span>
                    )}
                    <Countdown t={t} />
                  </div>
                  {t.replies.map((r, i) => (
                    <p key={i} className="mt-2 rounded-ctl bg-lav-clara px-3 py-2 text-[14px] text-ink">
                      <strong>Evo:</strong> {r.text}
                    </p>
                  ))}
                  {t.status !== "resolvido" && (
                    <Button size="sm" variant="ghost" className="mt-1" onClick={() => supportApi.resolve(t.id)}>
                      Já resolveu
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <HelpSearch />
      </div>
      <NewTicket open={creating} onClose={() => setCreating(false)} priority={priority} hours={hours} />
    </div>
  );
}
