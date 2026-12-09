"use client";

import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { KeyRound, LogOut, ShieldCheck, UserCog, UserX, Wifi } from "lucide-react";
import { AccessError, isOnline, teamApi, useTeam, type Credential } from "@/lib/store/team";
import { useUI } from "@/lib/store/ui";
import { useAuth } from "@/lib/store/auth";
import { PERM_ACTIONS, PERM_MODULES, PROFILE_LABEL, SPECIAL_PERMS, presetFor, type AccessProfile, type Permissions } from "@/lib/permissions";
import { checkLimit, hasFeature, limitText } from "@/lib/plans";
import { isLocked, minutesLeft } from "@/lib/auth/password";
import { passwordStrength } from "@/lib/validators";
import { dateTimeBR, relativeDays, cn } from "@/lib/format";
import type { Employee } from "@/lib/domain/payroll";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { Avatar, Badge, Callout, ConfirmDialog, EmptyState } from "@/components/ui/primitives";
import { FilterChips } from "@/components/ui/Table";
import { FeatureGate, useLockModal } from "@/components/layout/LockedModuleModal";
import { PasswordField } from "./PasswordField";

export const PROFILES: AccessProfile[] = ["gerente", "vendedor", "caixa", "estoquista", "personalizado"];

const accessSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Use de 3 a 30 letras minúsculas, números, ponto, hífen ou _"),
  password: z.string(),
  mustChange: z.boolean(),
  profile: z.enum(["gerente", "vendedor", "caixa", "estoquista", "personalizado"]),
});
type AccessValues = z.infer<typeof accessSchema>;

/** Matriz módulo × ação + permissões especiais (editável por funcionário) */
export function PermMatrix({ value, onChange }: { value: Permissions; onChange: (p: Permissions) => void }) {
  const toggle = (m: (typeof PERM_MODULES)[number]["id"], a: (typeof PERM_ACTIONS)[number]["id"]) => {
    const cur = value.modules[m] ?? [];
    let next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a];
    // sem "ver" não faz sentido criar/editar/excluir
    if (a === "ver" && !next.includes("ver")) next = [];
    if (a !== "ver" && next.length && !next.includes("ver")) next = ["ver", ...next];
    onChange({ ...value, modules: { ...value.modules, [m]: next } });
  };
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-[14px] border border-[var(--line-light)]">
        <table className="w-full min-w-[460px] text-[14px]">
          <caption className="sr-only">Permissões por módulo</caption>
          <thead className="bg-lav-clara/60 text-ink-soft">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-normal">
                Módulo
              </th>
              {PERM_ACTIONS.map((a) => (
                <th key={a.id} scope="col" className="px-2 py-2 text-center font-normal">
                  {a.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERM_MODULES.map((m) => (
              <tr key={m.id} className="border-t border-[var(--line-light)]">
                <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink">
                  {m.label}
                </th>
                {PERM_ACTIONS.map((a) => {
                  const on = value.modules[m.id]?.includes(a.id) ?? false;
                  return (
                    <td key={a.id} className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(m.id, a.id)}
                        aria-label={`${a.label} em ${m.label}`}
                        className="h-[18px] w-[18px] cursor-pointer accent-[var(--color-brand)]"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="t-h6 mb-2 text-ink">Permissões especiais</legend>
        {SPECIAL_PERMS.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-start gap-2.5 rounded-[12px] border border-[var(--line-light)] bg-white p-3">
            <input
              type="checkbox"
              className="mt-0.5 h-[18px] w-[18px] accent-[var(--color-brand)]"
              checked={value.special[p.id]}
              onChange={(e) => onChange({ ...value, special: { ...value.special, [p.id]: e.target.checked } })}
            />
            <span>
              <span className="block text-[14px] font-medium text-ink">{p.label}</span>
              <span className="t-caption block text-ink-soft">{p.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}

function AccessModal({ employee, credential, onClose }: { employee: Employee; credential?: Credential; onClose: () => void }) {
  const [perms, setPerms] = useState<Permissions>(credential?.perms ?? presetFor("vendedor"));
  const [formError, setFormError] = useState("");
  const isNew = !credential;
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AccessValues>({
    resolver: zodResolver(accessSchema.refine((v) => !isNew || v.password.length > 0, { path: ["password"], message: "Defina a senha do primeiro acesso" })),
    defaultValues: {
      username: credential?.username ?? employee.name.split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(),
      password: "",
      mustChange: true,
      profile: credential?.profile ?? "vendedor",
    },
  });
  const profile = useWatch({ control, name: "profile" });

  const onSubmit = async (v: AccessValues) => {
    setFormError("");
    if (v.password && (v.password.length < 8 || passwordStrength(v.password).level < 2)) return setFormError("Senha fraca: use 8+ caracteres misturando letras e números (ou toque na varinha para gerar).");
    try {
      await teamApi.setAccess(employee.id, { username: v.username, password: v.password || undefined, profile: v.profile, perms, mustChange: v.mustChange });
      teamApi.log("owner", useAuth.getState().session?.name ?? "Dono", isNew ? "Criou acesso" : "Alterou acesso", `${employee.name} · ${PROFILE_LABEL[v.profile]}`);
      toast.success(isNew ? `Acesso criado. Passe o usuário "${v.username}" e a senha para ${employee.name.split(" ")[0]}.` : "Acesso salvo");
      onClose();
    } catch (e) {
      setFormError(e instanceof AccessError ? e.message : "Não deu para salvar agora.");
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isNew ? `Criar acesso para ${employee.name.split(" ")[0]}` : `Acesso de ${employee.name.split(" ")[0]}`}
      description="A senha é guardada só como hash. Nem você consegue ver depois: se esquecer, redefina."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="access-form" loading={isSubmitting}>
            {isNew ? "Criar acesso" : "Salvar"}
          </Button>
        </>
      }
    >
      <form id="access-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome de usuário" htmlFor="ac-user" error={errors.username?.message} hint="Único no seu negócio">
            <Input id="ac-user" autoCapitalize="none" className="t-data" invalid={!!errors.username} {...register("username")} />
          </Field>
          <Field label={isNew ? "Senha" : "Nova senha (opcional)"} htmlFor="ac-pass" error={errors.password?.message} hint={isNew ? undefined : "Em branco mantém a atual"}>
            <Controller control={control} name="password" render={({ field }) => <PasswordField id="ac-pass" value={field.value} onChange={field.onChange} invalid={!!errors.password} />} />
          </Field>
        </div>
        <Controller control={control} name="mustChange" render={({ field }) => <Checkbox checked={field.value} onChange={field.onChange} label="Pedir para trocar a senha no primeiro acesso" />} />
        <Field label="Perfil de acesso" htmlFor="ac-profile" hint="Escolher um perfil preenche as permissões. Mexeu em alguma? Vira Personalizado.">
          <Select
            id="ac-profile"
            {...register("profile", {
              onChange: (e) => {
                const p = e.target.value as AccessProfile;
                if (p !== "personalizado") setPerms(presetFor(p));
              },
            })}
          >
            {PROFILES.map((p) => (
              <option key={p} value={p}>
                {PROFILE_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
        <PermMatrix
          value={perms}
          onChange={(p) => {
            setPerms(p);
            if (profile !== "personalizado") setValue("profile", "personalizado");
          }}
        />
        {formError && (
          <p role="alert" className="rounded-ctl bg-erro/10 px-3 py-2 text-[14px] text-erro-ink">
            {formError}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function ResetModal({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Redefinir a senha de ${employee.name.split(" ")[0]}`}
      description="Ele vai precisar trocar no próximo acesso. Se estiver logado agora, a sessão cai."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              if (pw.length < 8 || passwordStrength(pw).level < 2) return setErr("Use 8+ caracteres misturando letras e números.");
              setBusy(true);
              await teamApi.resetPassword(employee.id, pw);
              teamApi.log("owner", useAuth.getState().session?.name ?? "Dono", "Redefiniu senha", employee.name);
              toast.success("Senha redefinida. Passe a nova senha pessoalmente.");
              onClose();
            }}
          >
            Redefinir
          </Button>
        </>
      }
    >
      <Field label="Senha provisória" htmlFor="rs-pass" error={err}>
        <PasswordField id="rs-pass" value={pw} onChange={setPw} invalid={!!err} />
      </Field>
    </Modal>
  );
}

export function AccessTab() {
  const plan = useUI((s) => s.plan);
  const employees = useTeam((s) => s.employees);
  const credentials = useTeam((s) => s.credentials);
  const sessions = useTeam((s) => s.sessions);
  const openFeature = useLockModal((s) => s.openFeature);
  const [edit, setEdit] = useState<Employee | null>(null);
  const [reset, setReset] = useState<Employee | null>(null);
  const [remove, setRemove] = useState<Employee | null>(null);
  const owner = useAuth((s) => s.session?.name ?? "Dono");
  const used = 1 + Object.keys(credentials).length; // o dono conta como usuário
  const limit = checkLimit(plan, "usuarios", used);
  const online = sessions.filter((s) => isOnline(s));
  const now = new Date();

  const tryCreate = (e: Employee) => {
    if (!credentials[e.id] && !limit.ok) return openFeature("usuarios-ilimitados");
    setEdit(e);
  };

  return (
    <FeatureGate feature="perfis-acesso" title="Acessos da equipe com perfis">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-ink-soft">
          <ShieldCheck className="h-4 w-4 text-indigo" strokeWidth={1.75} aria-hidden />
          <span>
            Usuários: <span className="t-data text-ink">{used}</span> de {limitText(limit.limit, "usuarios").toLowerCase()} (você incluído).
          </span>
          {hasFeature(plan, "usuarios-ilimitados") && <Badge tone="lavanda">Ilimitados no seu plano</Badge>}
        </div>

        <section aria-labelledby="online-h" className="rounded-[16px] border border-[var(--line-light)] bg-white p-4">
          <h3 id="online-h" className="t-h6 flex items-center gap-2 text-ink">
            <Wifi className="h-4 w-4 text-sucesso-ink" strokeWidth={1.75} aria-hidden /> Online agora ({online.length})
          </h3>
          {online.length === 0 ? (
            <p className="mt-2 text-[14px] text-ink-soft">Ninguém da equipe está usando o sistema neste momento.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line-light)]">
              {online.map((s) => {
                const e = employees.find((x) => x.id === s.employeeId);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <Avatar name={e?.name ?? "?"} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] text-ink">{e?.name ?? "Funcionário removido"}</span>
                      <span className="t-caption block text-ink-soft">
                        Entrou {dateTimeBR(s.startedAt)} · ativo {relativeDays(s.lastSeenAt)}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<LogOut className="h-4 w-4" strokeWidth={1.75} />}
                      onClick={() => {
                        teamApi.endSession(s.id);
                        teamApi.log("owner", owner, "Deslogou funcionário", e?.name);
                        toast(`${e?.name.split(" ")[0] ?? "Funcionário"} foi desconectado.`);
                      }}
                    >
                      Deslogar
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {employees.length === 0 ? (
          <EmptyState illustration="people" title="Cadastre um funcionário primeiro" description="Depois é só criar o usuário e a senha dele aqui." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {employees.map((e) => {
              const c = credentials[e.id];
              const locked = c && isLocked(c, now);
              return (
                <li key={e.id} className="rounded-[16px] border border-[var(--line-light)] bg-white p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={e.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="t-h6 text-ink">{e.name}</p>
                      {c ? (
                        <p className="text-[13px] text-ink-soft">
                          <span className="t-data">@{c.username}</span> · {PROFILE_LABEL[c.profile]} · último acesso {c.lastLoginAt ? relativeDays(c.lastLoginAt) : "nunca"}
                        </p>
                      ) : (
                        <p className="text-[13px] text-ink-soft">Ainda sem acesso ao sistema</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {!e.active && <Badge tone="neutral">Inativo</Badge>}
                        {c?.mustChange && <Badge tone="aviso">Troca a senha no 1º acesso</Badge>}
                        {locked && <Badge tone="erro">Bloqueado por {minutesLeft(c, now)} min</Badge>}
                        {c?.blocked && <Badge tone="erro">Acesso bloqueado</Badge>}
                        {c && !c.perms.special.verLucro && <Badge tone="info">Não vê lucro</Badge>}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant={c ? "secondary" : "primary"} icon={<UserCog className="h-4 w-4" strokeWidth={1.75} />} onClick={() => tryCreate(e)}>
                      {c ? "Editar acesso" : "Criar acesso"}
                    </Button>
                    {c && (
                      <>
                        <Button size="sm" variant="secondary" icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setReset(e)}>
                          Redefinir senha
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            teamApi.setBlocked(e.id, !c.blocked);
                            teamApi.log("owner", owner, c.blocked ? "Desbloqueou acesso" : "Bloqueou acesso", e.name);
                            toast(c.blocked ? "Acesso desbloqueado" : "Acesso bloqueado");
                          }}
                        >
                          {c.blocked ? "Desbloquear" : "Bloquear"}
                        </Button>
                        <Button size="sm" variant="ghost" icon={<UserX className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setRemove(e)}>
                          Remover acesso
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <Callout tone="info" title="Ambiente de desenvolvimento">
          Aqui o login confere o hash PBKDF2 no navegador (<span className="t-data">LocalAuthProvider</span>). Em produção, a troca é pelo Supabase Auth em{" "}
          <span className="t-data">lib/auth/provider.ts</span>.
        </Callout>
      </div>
      {edit && <AccessModal key={edit.id} employee={edit} credential={credentials[edit.id]} onClose={() => setEdit(null)} />}
      {reset && <ResetModal employee={reset} onClose={() => setReset(null)} />}
      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={() => {
          if (!remove) return;
          teamApi.removeAccess(remove.id);
          teamApi.log("owner", owner, "Removeu acesso", remove.name);
          toast("Acesso removido");
        }}
        title={`Remover o acesso de ${remove?.name.split(" ")[0] ?? ""}?`}
        description="O cadastro, os pagamentos e o histórico continuam. Só o login deixa de funcionar."
        confirmLabel="Remover acesso"
      />
    </FeatureGate>
  );
}

export function AuditTab() {
  const audit = useTeam((s) => s.audit);
  const employees = useTeam((s) => s.employees);
  const [who, setWho] = useState("todos");
  const rows = useMemo(() => (who === "todos" ? audit : audit.filter((a) => a.actorId === who)), [audit, who]);
  return (
    <div className="space-y-4">
      <FilterChips
        label="Filtrar por pessoa"
        value={who}
        onChange={setWho}
        items={[{ value: "todos", label: "Todos", count: audit.length }, ...employees.map((e) => ({ value: e.id, label: e.name.split(" ")[0], count: audit.filter((a) => a.actorId === e.id).length })), { value: "owner", label: "Dono" }]}
      />
      {rows.length === 0 ? (
        <EmptyState illustration="search" title="Nada registrado ainda" description="Tudo o que a equipe fizer no sistema (entrar, vender, cancelar, cobrar) aparece aqui." className="py-8" />
      ) : (
        <ol className="relative space-y-1 border-l border-[var(--line-light)] pl-5">
          {rows.slice(0, 200).map((a) => (
            <li key={a.id} className="relative py-2">
              <span className={cn("absolute -left-[25px] top-3.5 h-2.5 w-2.5 rounded-full ring-4 ring-white", a.actorId === "owner" ? "bg-indigo" : "bg-brand")} aria-hidden />
              <p className="text-[14px] text-ink">
                <span className="font-medium">{a.actorName}</span> · {a.action}
                {a.detail && <span className="text-ink-soft"> · {a.detail}</span>}
              </p>
              <p className="t-caption text-ink-soft">
                <time dateTime={a.at}>{dateTimeBR(a.at)}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
