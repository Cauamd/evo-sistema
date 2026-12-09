"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CloudUpload, DownloadCloud, History, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import { backupApi, useBackup } from "@/lib/store/backup";
import { ENTITY_LABEL, historyApi, useHistory, type HistoryEntity, type HistoryEntry } from "@/lib/store/history";
import { BackupError, openBackup, parseBackupFile, restoreStores, summarizeBackup, type BackupData, type BackupFile } from "@/lib/domain/backup";
import { getBackupProvider } from "@/lib/integrations/backup";
import { useAuth } from "@/lib/store/auth";
import { dateTimeBR, cn } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { Badge, Callout, Card, CardHeader, ConfirmDialog, EmptyState } from "@/components/ui/primitives";
import { FilterChips } from "@/components/ui/Table";
import { FeatureGate } from "@/components/layout/LockedModuleModal";
import { PasswordField } from "@/components/features/team/PasswordField";

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const verify = useAuth((s) => s.verifyPassword);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Fazer backup agora"
      description="O arquivo sai criptografado com a sua senha de acesso. Sem ela, ninguém abre."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setErr("");
              if (!(await verify(pw))) {
                setErr("Senha incorreta.");
                setBusy(false);
                return;
              }
              const r = await backupApi.exportEncrypted(pw);
              setBusy(false);
              setPw("");
              onClose();
              toast.success("Backup baixado", { description: `${kb(r.size)} · guarde num lugar seguro (pendrive, nuvem).` });
            }}
          >
            Baixar backup
          </Button>
        </>
      }
    >
      <Field label="Sua senha" htmlFor="bk-pw" error={err}>
        <PasswordField id="bk-pw" value={pw} onChange={setPw} invalid={!!err} autoComplete="current-password" />
      </Field>
    </Modal>
  );
}

function RestoreModal({ file, onClose }: { file: BackupFile | null; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [data, setData] = useState<BackupData | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!file) return null;
  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="sm"
        title="Restaurar backup"
        description={`Criado em ${dateTimeBR(file.createdAt)}${file.encrypted ? " · criptografado" : ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            {data ? (
              <Button variant="primary" onClick={() => setConfirm(true)}>
                Restaurar
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={async () => {
                  try {
                    setData(await openBackup(file, pw));
                    setErr("");
                  } catch (e) {
                    setErr(e instanceof BackupError ? e.message : "Arquivo inválido.");
                  }
                }}
              >
                Abrir
              </Button>
            )}
          </>
        }
      >
        {!data ? (
          file.encrypted ? (
            <Field label="Senha do backup" htmlFor="rs-pw" error={err}>
              <PasswordField id="rs-pw" value={pw} onChange={setPw} invalid={!!err} autoComplete="off" />
            </Field>
          ) : (
            <p className={cn("text-[14px]", err ? "text-erro-ink" : "text-ink-soft")}>{err || "Cópia automática (sem senha). Toque em “Abrir” para ver o que tem nela."}</p>
          )
        ) : (
          <div className="space-y-3">
            <p className="text-[14px] text-ink">Isto é o que tem no backup:</p>
            <ul className="grid grid-cols-2 gap-2">
              {summarizeBackup(data).map((s) => (
                <li key={s.label} className="flex justify-between rounded-ctl bg-lav-clara px-3 py-2 text-[14px]">
                  <span className="text-ink-soft">{s.label}</span>
                  <span className="t-data text-ink">{s.count}</span>
                </li>
              ))}
            </ul>
            <Callout tone="aviso">Restaurar substitui os dados atuais deste navegador pelos do backup.</Callout>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          if (!data) return;
          restoreStores(data, localStorage);
          toast.success("Backup restaurado. Recarregando…");
          setTimeout(() => location.reload(), 600);
        }}
        title="Substituir os dados atuais?"
        description="Os dados de agora são trocados pelos do backup. Faça um backup antes, se quiser guardar os atuais."
        confirmLabel="Restaurar backup"
      />
    </>
  );
}

function Backups() {
  const b = useBackup();
  const [exporting, setExporting] = useState(false);
  const [restore, setRestore] = useState<BackupFile | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void backupApi.refresh();
  }, []);
  const last = [b.lastAutoAt, b.lastManualAt].filter(Boolean).sort().at(-1);
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader
        icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        title="Backup"
        subtitle={last ? `Último backup: ${dateTimeBR(last)}` : "Nenhum backup ainda"}
        actions={last ? <Badge tone="sucesso">Protegido</Badge> : <Badge tone="aviso">Sem backup</Badge>}
      />
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="primary" icon={<DownloadCloud className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setExporting(true)}>
          Fazer backup agora
        </Button>
        <Button variant="secondary" icon={<Upload className="h-4 w-4" strokeWidth={1.75} />} onClick={() => input.current?.click()}>
          Restaurar de arquivo
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Arquivo de backup"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setRestore(parseBackupFile(await f.text()));
            } catch (err) {
              toast.error(err instanceof BackupError ? err.message : "Esse arquivo não é um backup da Evo.");
            }
          }}
        />
      </div>
      <FeatureGate feature="backup-diario">
        <div className="mt-6 border-t border-[var(--line-light)] pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="t-h6 flex-1 text-ink">Backup automático diário</p>
            <label className="flex items-center gap-2 text-[14px] text-ink">
              <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={b.autoEnabled} onChange={(e) => backupApi.setAuto({ autoEnabled: e.target.checked })} />
              Ligado
            </label>
            <label className="flex items-center gap-2 text-[14px] text-ink-soft">
              às
              <Input type="time" aria-label="Horário do backup automático" value={b.autoHour} onChange={(e) => backupApi.setAuto({ autoHour: e.target.value })} className="h-10 w-28 t-data" />
            </label>
            <Button size="sm" variant="ghost" icon={<CloudUpload className="h-4 w-4" strokeWidth={1.75} />} onClick={async () => (await backupApi.snapshot(false), toast.success("Cópia salva"))}>
              Copiar agora
            </Button>
          </div>
          <p className="t-caption mt-1 text-ink-soft">Guardamos as últimas 7 cópias. Nesta versão elas ficam neste navegador (simulação da nuvem).</p>
          {b.recent.length === 0 ? (
            <p className="mt-3 text-[14px] text-ink-soft">Nenhuma cópia ainda. A primeira sai hoje.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line-light)]">
              {b.recent.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
                  <span className="t-data text-ink">{dateTimeBR(r.at)}</span>
                  <Badge tone={r.auto ? "info" : "lavanda"}>{r.auto ? "Automático" : "Manual"}</Badge>
                  <span className="t-data text-ink-soft">{kb(r.size)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    icon={<RotateCcw className="h-4 w-4" strokeWidth={1.75} />}
                    onClick={async () => {
                      const t = await getBackupProvider().download(r.id);
                      if (t) setRestore(parseBackupFile(t));
                    }}
                  >
                    Restaurar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </FeatureGate>
      <ExportModal open={exporting} onClose={() => setExporting(false)} />
      <RestoreModal key={restore ? restore.createdAt + restore.payload.length : "none"} file={restore} onClose={() => setRestore(null)} />
    </Card>
  );
}

function HistoryTimeline() {
  const entries = useHistory((s) => s.entries);
  const retention = useHistory((s) => s.retentionDays);
  const [f, setF] = useState<HistoryEntity | "todos">("todos");
  const [revert, setRevert] = useState<HistoryEntry | null>(null);
  const shown = entries.filter((e) => f === "todos" || e.entity === f).slice(0, 60);
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader
        icon={<History className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        title="Histórico de alterações"
        subtitle="Quem mudou o quê, com o antes e o depois."
        actions={
          <label className="flex items-center gap-2 text-[14px] text-ink-soft">
            Guardar por
            <Select aria-label="Retenção do histórico" value={retention} onChange={(e) => historyApi.setRetention(Number(e.target.value))} className="h-10 w-auto">
              {[30, 90, 180, 365].map((d) => (
                <option key={d} value={d}>
                  {d} dias
                </option>
              ))}
            </Select>
          </label>
        }
      />
      <div className="mt-4">
      <FilterChips
        label="Filtrar histórico"
        value={f}
        onChange={setF}
        items={[{ value: "todos" as const, label: "Tudo", count: entries.length }, ...(Object.keys(ENTITY_LABEL) as HistoryEntity[]).map((k) => ({ value: k, label: ENTITY_LABEL[k], count: entries.filter((e) => e.entity === k).length }))]}
      />
      </div>
      {shown.length === 0 ? (
        <EmptyState illustration="search" title="Nada alterado ainda" description="Quando alguém mudar um produto, preço, estoque, cliente ou venda, aparece aqui." className="py-8" />
      ) : (
        <ol className="mt-4 space-y-3">
          {shown.map((e) => (
            <li key={e.id} className={cn("rounded-[14px] border border-[var(--line-light)] bg-white p-4", e.reverted && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="lavanda">{ENTITY_LABEL[e.entity]}</Badge>
                <span className="text-[15px] font-medium text-ink">{e.title}</span>
                <span className="t-caption ml-auto text-ink-soft">
                  {e.actorName} · {dateTimeBR(e.at)}
                </span>
              </div>
              {e.changes.length > 0 && (
                <dl className="mt-2 space-y-1 text-[13px]">
                  {e.changes.map((c) => (
                    <div key={c.field} className="flex flex-wrap gap-x-2">
                      <dt className="text-ink-soft">{c.label}:</dt>
                      <dd>
                        <del className="text-erro-ink/80">{c.before || "—"}</del> <span aria-hidden>→</span>
                        <span className="sr-only">passou para</span> <ins className="text-sucesso-ink no-underline">{c.after || "—"}</ins>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {e.before && !e.reverted && (
                <Button size="sm" variant="ghost" className="mt-2" icon={<RotateCcw className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setRevert(e)}>
                  Voltar para esta versão
                </Button>
              )}
              {e.reverted && <p className="t-caption mt-2 text-ink-soft">Desfeito.</p>}
            </li>
          ))}
        </ol>
      )}
      <ConfirmDialog
        open={!!revert}
        onClose={() => setRevert(null)}
        onConfirm={() => {
          if (revert && historyApi.revert(revert.id)) toast.success("Voltou para a versão anterior", { description: revert.title });
        }}
        title="Voltar para esta versão?"
        description={revert ? `“${revert.title}” volta a ser como era antes de ${dateTimeBR(revert.at)}.` : ""}
        confirmLabel="Voltar versão"
      />
    </Card>
  );
}

export function SecurityTab() {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Backups />
      <HistoryTimeline />
    </div>
  );
}
