"use client";

import { useState } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Copy, KeyRound, Lock, LockOpen, ShieldCheck, UserX } from "lucide-react";
import { normUser, teamApi, useTeam } from "@/lib/store/team";
import { useUI } from "@/lib/store/ui";
import { useAuth } from "@/lib/store/auth";
import { PROFILE_LABEL, presetFor, type AccessProfile, type Permissions } from "@/lib/permissions";
import { checkLimit, hasFeature } from "@/lib/plans";
import { isLocked } from "@/lib/auth/password";
import { passwordStrength, type EmployeeValues } from "@/lib/validators";
import { relativeDays } from "@/lib/format";
import type { Employee } from "@/lib/domain/payroll";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { Badge, ConfirmDialog } from "@/components/ui/primitives";
import { useLockModal } from "@/components/layout/LockedModuleModal";
import { PasswordField } from "./PasswordField";
import { PermMatrix, PROFILES, ResetModal } from "./AccessTab";

export const accessFieldsSchema = z.object({
  enabled: z.boolean(),
  username: z.string(),
  password: z.string(),
  mustChange: z.boolean(),
  profile: z.enum(["gerente", "vendedor", "caixa", "estoquista", "personalizado"]),
});
export type AccessFields = z.infer<typeof accessFieldsSchema>;
export type EmployeeFormValues = EmployeeValues & { access: AccessFields };

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

/**
 * Regras do acesso, conferidas pelo zod no mesmo formulário do funcionário.
 * Senha só é obrigatória quando ainda não existe acesso (depois, troca-se por "Redefinir senha").
 */
export function refineAccess(employeeId: string | undefined, hasCredential: boolean) {
  return (v: { access: AccessFields }, ctx: z.RefinementCtx) => {
    const a = v.access;
    if (!a.enabled) return;
    const u = normUser(a.username);
    if (!USERNAME_RE.test(u)) ctx.addIssue({ code: "custom", path: ["access", "username"], message: "Use de 3 a 30 letras minúsculas, números, ponto, hífen ou _ (sem espaços)" });
    else if (teamApi.usernameTaken(u, employeeId)) ctx.addIssue({ code: "custom", path: ["access", "username"], message: "Esse usuário já é de outra pessoa. Tente outro." });
    if (!hasCredential) {
      if (!a.password) ctx.addIssue({ code: "custom", path: ["access", "password"], message: "Defina a senha do primeiro acesso" });
      else if (a.password.length < 8 || passwordStrength(a.password).level < 2) ctx.addIssue({ code: "custom", path: ["access", "password"], message: "Senha fraca: 8+ caracteres misturando letras e números (ou gere uma)" });
    }
  };
}

export const defaultAccess = (cred?: { username: string; profile: AccessProfile }): AccessFields => ({
  enabled: !!cred,
  username: cred?.username ?? "",
  password: "",
  mustChange: true,
  profile: cred?.profile ?? "vendedor",
});

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Credenciais copiadas. Passe para o funcionário por um canal seguro.");
  } catch {
    toast.error("Não deu para copiar. Selecione e copie à mão.");
  }
}

export const credentialsText = (username: string, password: string) =>
  `Usuário: ${username}\nSenha: ${password}\nEntrar em: ${typeof window !== "undefined" ? window.location.origin : ""}/login?funcionario=1`;

/** Seção "Acesso ao sistema" do cadastro/edição de funcionário */
export function AccessSection({
  form,
  employee,
  perms,
  onPermsChange,
}: {
  form: UseFormReturn<EmployeeFormValues>;
  employee?: Employee | null;
  perms: Permissions;
  onPermsChange: (p: Permissions) => void;
}) {
  const { control, register, setValue, trigger, formState } = form;
  const errors = formState.errors.access;
  const plan = useUI((s) => s.plan);
  const credentials = useTeam((s) => s.credentials);
  const cred = employee ? credentials[employee.id] : undefined;
  const openFeature = useLockModal((s) => s.openFeature);
  const owner = useAuth((s) => s.session?.name ?? "Dono");
  const [reset, setReset] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [enabled, username, password, profile] = useWatch({ control, name: ["access.enabled", "access.username", "access.password", "access.profile"] });
  const name = useWatch({ control, name: "name" });

  if (!hasFeature(plan, "perfis-acesso")) {
    return (
      <section className="rounded-[16px] border border-dashed border-[var(--line-light-hover)] p-4 sm:col-span-2">
        <h3 className="t-h6 flex items-center gap-2 text-ink">
          <Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Acesso ao sistema
        </h3>
        <p className="mt-1 text-[14px] text-ink-soft">Dar usuário e senha para a equipe entrar no sistema faz parte de um plano acima do seu.</p>
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => openFeature("perfis-acesso")}>
          Liberar acessos
        </Button>
      </section>
    );
  }

  const locked = cred ? isLocked(cred) : false;
  const blocked = !!cred?.blocked;

  const toggleEnabled = (on: boolean) => {
    if (on && !cred) {
      const used = 1 + Object.keys(credentials).length;
      if (!checkLimit(plan, "usuarios", used).ok) return openFeature("usuarios-ilimitados");
      if (!username) setValue("access.username", teamApi.suggestUsername(name ?? "", employee?.id));
    }
    setValue("access.enabled", on, { shouldDirty: true });
  };

  return (
    <section aria-labelledby="acesso-h" className="min-w-0 space-y-4 rounded-[16px] border border-[var(--line-light)] bg-lav-clara/40 p-4 sm:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="acesso-h" className="t-h6 flex items-center gap-2 text-ink">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Acesso ao sistema
          </h3>
          {cred ? (
            <p className="mt-0.5 text-[13px] text-ink-soft">
              <span className="t-data">@{cred.username}</span> · {PROFILE_LABEL[cred.profile]} · último acesso {cred.lastLoginAt ? relativeDays(cred.lastLoginAt) : "nunca"}
            </p>
          ) : (
            <p className="mt-0.5 text-[13px] text-ink-soft">Usuário e senha para ele entrar com o perfil que você escolher.</p>
          )}
        </div>
        {/* Única fonte do estado: access.enabled no react-hook-form */}
        <Controller control={control} name="access.enabled" render={({ field }) => <Switch id="em-access-enabled" checked={field.value} onChange={toggleEnabled} label="Permitir que entre no sistema" />} />
      </div>

      {cred && (
        <div className="flex flex-wrap items-center gap-2">
          {blocked || locked ? <Badge tone="erro">Acesso bloqueado</Badge> : <Badge tone="sucesso">Acesso ativo</Badge>}
          {cred.mustChange && <Badge tone="aviso">Troca a senha no 1º acesso</Badge>}
          <span className="flex-1" />
          <Button type="button" size="sm" variant="secondary" icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setReset(true)}>
            Redefinir senha
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={blocked ? <LockOpen className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-4 w-4" strokeWidth={1.75} />}
            onClick={() => {
              teamApi.setBlocked(employee!.id, !blocked);
              teamApi.log("owner", owner, blocked ? "Desbloqueou acesso" : "Bloqueou acesso", employee!.name);
              toast(blocked ? "Acesso desbloqueado" : "Acesso bloqueado. Se ele estava no sistema, a sessão caiu.");
            }}
          >
            {blocked ? "Desbloquear acesso" : "Bloquear acesso"}
          </Button>
          <Button type="button" size="sm" variant="ghost" icon={<UserX className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setConfirmRemove(true)}>
            Remover acesso
          </Button>
        </div>
      )}

      {enabled && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome de usuário" htmlFor="em-user" error={errors?.username?.message} hint={errors?.username ? undefined : "Sem espaços. Único no seu negócio."}>
              <Controller
                control={control}
                name="access.username"
                render={({ field }) => (
                  <Input
                    id="em-user"
                    className="t-data"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="off"
                    enterKeyHint="next"
                    invalid={!!errors?.username}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(e) => {
                      field.onChange(e.target.value.replace(/\s/g, "").toLowerCase());
                      void trigger("access.username");
                    }}
                  />
                )}
              />
            </Field>
            {!cred ? (
              <Field label="Senha" htmlFor="em-pass" error={errors?.password?.message}>
                <Controller control={control} name="access.password" render={({ field }) => <PasswordField id="em-pass" value={field.value} onChange={field.onChange} onBlur={field.onBlur} invalid={!!errors?.password} />} />
              </Field>
            ) : (
              <p className="self-end text-[13px] text-ink-soft">A senha atual fica guardada só como hash. Para trocar, use “Redefinir senha”.</p>
            )}
          </div>

          {!cred && (
            <div className="flex flex-wrap items-center gap-3">
              <Controller control={control} name="access.mustChange" render={({ field }) => <Checkbox checked={field.value} onChange={field.onChange} label="Trocar senha no primeiro acesso" />} />
              <span className="flex-1" />
              <Button type="button" size="sm" variant="secondary" disabled={!username || !password} icon={<Copy className="h-4 w-4" strokeWidth={1.75} />} onClick={() => copyText(credentialsText(normUser(username), password))}>
                Copiar credenciais
              </Button>
            </div>
          )}

          <Field label="Perfil de acesso" htmlFor="em-profile" hint="O perfil preenche as permissões. Mexeu em alguma? Vira Personalizado.">
            <Select
              id="em-profile"
              {...register("access.profile", {
                onChange: (e) => {
                  const p = e.target.value as AccessProfile;
                  if (p !== "personalizado") onPermsChange(presetFor(p));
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
              onPermsChange(p);
              if (profile !== "personalizado") setValue("access.profile", "personalizado");
            }}
          />
        </>
      )}

      {!enabled && cred && <p className="text-[13px] text-erro-ink">Ao salvar, o acesso de {employee?.name.split(" ")[0]} será removido.</p>}

      <p className="t-caption text-ink-soft">Em modo local as credenciais ficam só neste aparelho. Para acesso de vários aparelhos, ative a conta online.</p>

      {reset && employee && <ResetModal employee={employee} onClose={() => setReset(false)} />}
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => {
          if (!employee) return;
          teamApi.removeAccess(employee.id);
          teamApi.log("owner", owner, "Removeu acesso", employee.name);
          setValue("access", defaultAccess());
          toast("Acesso removido");
        }}
        title={`Remover o acesso de ${employee?.name.split(" ")[0] ?? ""}?`}
        description="O cadastro, os pagamentos e o histórico continuam. Só o login deixa de funcionar."
        confirmLabel="Remover acesso"
      />
    </section>
  );
}
