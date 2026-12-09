"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Eye, EyeOff, Info, Lock, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { getAuthProvider } from "@/lib/auth/provider";
import { DEMO_STAFF_PASSWORD, useTeam } from "@/lib/store/team";
import { fieldItem, fieldStagger, useAuthShell } from "./AuthShell";

const schema = z.object({
  username: z.string().trim().min(3, "Digite seu usuário"),
  password: z.string().min(1, "Digite sua senha"),
});
type Values = z.infer<typeof schema>;

/** Aba "Sou funcionário": usuário e senha que o dono criou em Equipe > Acessos */
export function StaffLogin() {
  const { finish } = useAuthShell();
  const [show, setShow] = useState(false);
  const [formError, setFormError] = useState("");
  // Seletor devolve o objeto guardado (estável); o array sai do useMemo. Criar o array dentro
  // do seletor gerava um valor novo a cada leitura e travava a tela em loop de renderização.
  const credentials = useTeam((s) => s.credentials);
  const demoUsers = useMemo(() => Object.values(credentials).filter((c) => c.demo && !c.blocked).map((c) => c.username), [credentials]);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { username: "", password: "" } });

  const onSubmit = async (v: Values) => {
    setFormError("");
    try {
      const s = await getAuthProvider().login(v.username, v.password);
      toast.success(`Bom trabalho hoje, ${s.name.split(" ")[0]}!`);
      finish("/meu-painel");
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Não deu para entrar agora.");
    }
  };

  return (
    <motion.form variants={fieldStagger} initial="hidden" animate="show" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <motion.div variants={fieldItem}>
        <Field label="Usuário" htmlFor="staff-user" error={errors.username?.message}>
          <Input id="staff-user" autoComplete="username" autoCapitalize="none" placeholder="ex.: ana" leading={<User className="h-4 w-4" strokeWidth={1.75} />} invalid={!!errors.username} {...register("username")} />
        </Field>
      </motion.div>
      <motion.div variants={fieldItem}>
        <Field label="Senha" htmlFor="staff-pass" error={errors.password?.message}>
          <Input
            id="staff-pass"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            placeholder="A senha que o dono te passou"
            leading={<Lock className="h-4 w-4" strokeWidth={1.75} />}
            invalid={!!errors.password}
            trailing={
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar senha" : "Mostrar senha"} aria-pressed={show} className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-lav-suave hover:bg-surface-1 hover:text-lav-clara">
                {show ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
              </button>
            }
            {...register("password")}
          />
        </Field>
      </motion.div>
      {formError && (
        <motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="animate-shake rounded-ctl border border-erro/40 bg-erro/10 px-3.5 py-2.5 text-[14px] leading-5 text-lav-clara">
          {formError}
        </motion.p>
      )}
      <motion.div variants={fieldItem}>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Entrando…" : "Entrar como funcionário"}
        </Button>
      </motion.div>
      <motion.div variants={fieldItem} className="flex items-start gap-2.5 rounded-ctl border border-info/25 bg-info/[0.07] px-3.5 py-3 text-[13px] leading-5 text-lav-suave">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" strokeWidth={1.75} aria-hidden />
        <span>
          Esqueceu a senha? Peça para o dono redefinir em Equipe. Depois de 5 tentativas erradas, o acesso trava por 5 minutos.
          {demoUsers.length > 0 && (
            <>
              {" "}
              Demonstração: <span className="t-data text-lav-clara">{demoUsers[0]}</span> · <span className="t-data text-lav-clara">{DEMO_STAFF_PASSWORD}</span>{" "}
              <button
                type="button"
                className="text-lav-deco underline-offset-4 hover:underline"
                onClick={() => {
                  setValue("username", demoUsers[0], { shouldValidate: true });
                  setValue("password", DEMO_STAFF_PASSWORD, { shouldValidate: true });
                }}
              >
                Preencher
              </button>
            </>
          )}
        </span>
      </motion.div>
      <p className="t-caption text-lav-suave/60">Ambiente de demonstração: o login confere o hash no navegador. Em produção, quem confere é o Supabase Auth.</p>
    </motion.form>
  );
}
