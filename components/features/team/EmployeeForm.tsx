"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { employeeSchema, type EmployeeValues } from "@/lib/validators";
import { AccessError, teamApi, useTeam } from "@/lib/store/team";
import { useAuth } from "@/lib/store/auth";
import { PROFILE_LABEL, presetFor, type Permissions } from "@/lib/permissions";
import { hasFeature } from "@/lib/plans";
import { useUI } from "@/lib/store/ui";
import { AccessSection, accessFieldsSchema, credentialsText, defaultAccess, refineAccess, type EmployeeFormValues } from "./AccessSection";
import { maskCPF, maskPhone } from "@/lib/format";
import type { Employee } from "@/lib/domain/payroll";
import { useUnits } from "@/lib/store/units";
import { useHasFeature } from "@/lib/store/ui";

const EMPTY: EmployeeValues = { name: "", role: "", cpf: "", phone: "", pixKey: "", payType: "mensal", amount: 0, commissionPct: 0, payDay: 5, active: true, unitId: "", goal: 0 };

/** Cadastro/edição de funcionário. Montado de novo a cada abertura (key no pai). */
export function EmployeeForm({ open, onClose, employee }: { open: boolean; onClose: () => void; employee?: Employee | null }) {
  // Lido uma vez na montagem (o form é recriado a cada abertura): define se a senha é obrigatória
  const [initialCred] = useState(() => (employee ? useTeam.getState().credentials[employee.id] : undefined));
  const [perms, setPerms] = useState<Permissions>(initialCred?.perms ?? presetFor("vendedor"));
  const [createdId, setCreatedId] = useState<string | null>(null);
  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema.and(z.object({ access: accessFieldsSchema })).superRefine(refineAccess(employee?.id, !!initialCred))),
    defaultValues: {
      ...(employee
        ? { name: employee.name, role: employee.role, cpf: employee.cpf, phone: employee.phone, pixKey: employee.pixKey, payType: employee.payType, amount: employee.amount, commissionPct: employee.commissionPct, payDay: employee.payDay, active: employee.active, unitId: employee.unitId ?? "", goal: employee.goal ?? 0 }
        : EMPTY),
      access: defaultAccess(initialCred),
    },
  });
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    getFieldState,
    setError,
    formState: { errors, isSubmitting },
  } = form;
  const payType = useWatch({ control, name: "payType" });
  const units = useUnits((s) => s.units);
  const multiUnit = useHasFeature("filiais") && units.length > 1;

  const onSubmit = async ({ access, ...v }: EmployeeFormValues) => {
    await new Promise((r) => setTimeout(r, 250));
    const data = { ...v, amount: v.payType === "comissao" ? 0 : v.amount, unitId: v.unitId || undefined, goal: v.goal || undefined };
    // Já criado numa tentativa anterior (o acesso falhou)? Atualiza em vez de duplicar.
    const existingId = employee?.id ?? createdId;
    let id: string;
    if (existingId) {
      teamApi.updateEmployee(existingId, data);
      id = existingId;
    } else {
      id = teamApi.createEmployee(data).id;
      setCreatedId(id);
    }

    const owner = useAuth.getState().session?.name ?? "Dono";
    const cred = useTeam.getState().credentials[id];
    const canAccess = hasFeature(useUI.getState().plan, "perfis-acesso");
    let created: { username: string; password: string } | null = null;
    if (canAccess && access.enabled) {
      try {
        // Só o hash vai para o store; a senha em claro some quando o modal fecha
        const c = await teamApi.setAccess(id, { username: access.username, password: cred ? undefined : access.password, profile: access.profile, perms, mustChange: access.mustChange });
        teamApi.log("owner", owner, cred ? "Alterou acesso" : "Criou acesso", `${v.name} · ${PROFILE_LABEL[access.profile]}`);
        if (!cred) created = { username: c.username, password: access.password };
      } catch (e) {
        setError("access.username", { message: e instanceof AccessError ? e.message : "Não deu para salvar o acesso agora." });
        return;
      }
    } else if (cred && !access.enabled) {
      teamApi.removeAccess(id);
      teamApi.log("owner", owner, "Removeu acesso", v.name);
    }

    if (created) {
      const text = credentialsText(created.username, created.password);
      toast.success(`${employee ? "Funcionário salvo" : "Funcionário cadastrado"} com acesso`, {
        description: `Usuário "${created.username}". Passe a senha pessoalmente.`,
        action: { label: "Copiar credenciais", onClick: () => void navigator.clipboard?.writeText(text) },
        duration: 10000,
      });
    } else if (employee) toast.success("Funcionário salvo");
    else toast.success("Funcionário cadastrado", { description: `${v.name}. Eu te lembro do pagamento na véspera.` });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={employee ? "Editar funcionário" : "Novo funcionário"}
      description="CPF e chave Pix ficam escondidos na lista e só aparecem quando você pede."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="employee-form" loading={isSubmitting}>
            {employee ? "Salvar" : "Cadastrar"}
          </Button>
        </>
      }
    >
      <form id="employee-form" onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Nome" htmlFor="em-name" error={errors.name?.message}>
          <Input
            id="em-name"
            data-autofocus
            placeholder="Ana Souza"
            invalid={!!errors.name}
            {...register("name", {
              onChange: (e) => {
                // sugestão de usuário pelo nome, até o dono mexer no campo de usuário
                if (!initialCred && !getFieldState("access.username").isDirty && getValues("access.enabled")) setValue("access.username", teamApi.suggestUsername(e.target.value, employee?.id));
              },
            })}
          />
        </Field>
        <Field label="Função" htmlFor="em-role" error={errors.role?.message}>
          <Input id="em-role" placeholder="Atendente" invalid={!!errors.role} {...register("role")} />
        </Field>
        <Field label="CPF" htmlFor="em-cpf" error={errors.cpf?.message} optional>
          <Controller control={control} name="cpf" render={({ field }) => <Input id="em-cpf" inputMode="numeric" className="t-data" placeholder="000.000.000-00" invalid={!!errors.cpf} value={field.value} onBlur={field.onBlur} onChange={(e) => field.onChange(maskCPF(e.target.value))} />} />
        </Field>
        <Field label="Telefone" htmlFor="em-phone" error={errors.phone?.message} optional>
          <Controller control={control} name="phone" render={({ field }) => <Input id="em-phone" type="tel" inputMode="numeric" className="t-data" placeholder="(14) 99999-9999" invalid={!!errors.phone} value={field.value} onBlur={field.onBlur} onChange={(e) => field.onChange(maskPhone(e.target.value))} />} />
        </Field>
        <Field label="Chave Pix" htmlFor="em-pix" error={errors.pixKey?.message} optional hint="Para pagar pela conta (nível Avançado)" className="sm:col-span-2">
          <Input id="em-pix" placeholder="CPF, e-mail, telefone ou chave aleatória" invalid={!!errors.pixKey} {...register("pixKey")} />
        </Field>
        <Field label="Como recebe" htmlFor="em-type">
          <Select id="em-type" {...register("payType")}>
            <option value="mensal">Fixo mensal</option>
            <option value="diaria">Por diária</option>
            <option value="comissao">Só comissão</option>
          </Select>
        </Field>
        {payType !== "comissao" ? (
          <Field label={payType === "mensal" ? "Salário do mês" : "Valor da diária"} htmlFor="em-amount" error={errors.amount?.message}>
            <Controller control={control} name="amount" render={({ field }) => <MoneyInput id="em-amount" value={field.value} onChange={field.onChange} invalid={!!errors.amount} />} />
          </Field>
        ) : (
          <div />
        )}
        <Field label="Comissão sobre vendas (%)" htmlFor="em-pct" error={errors.commissionPct?.message} hint="Sobre as vendas em que ele é o vendedor">
          <Input id="em-pct" type="number" inputMode="decimal" min={0} max={100} step={0.5} className="t-data" invalid={!!errors.commissionPct} {...register("commissionPct", { valueAsNumber: true })} />
        </Field>
        <Field label="Dia do pagamento" htmlFor="em-day" error={errors.payDay?.message} hint="Dia 31 vira o último dia em meses curtos">
          <Input id="em-day" type="number" inputMode="numeric" min={1} max={31} step={1} className="t-data" invalid={!!errors.payDay} {...register("payDay", { valueAsNumber: true })} />
        </Field>
        <Field label="Meta de vendas do mês" htmlFor="em-goal" optional hint="Aparece no painel dele, com a barra de progresso">
          <Controller control={control} name="goal" render={({ field }) => <MoneyInput id="em-goal" value={field.value ?? 0} onChange={field.onChange} />} />
        </Field>
        {multiUnit ? (
          <Field label="Unidade" htmlFor="em-unit" optional>
            <Select id="em-unit" {...register("unitId")}>
              <option value="">Todas</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div />
        )}
        <Controller control={control} name="active" render={({ field }) => <Checkbox className="sm:col-span-2" checked={field.value} onChange={field.onChange} label="Ativo (aparece na agenda e nos lembretes)" />} />
        <AccessSection form={form} employee={employee} perms={perms} onPermsChange={setPerms} />
      </form>
    </Modal>
  );
}
