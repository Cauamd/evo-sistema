"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { employeeSchema, type EmployeeValues } from "@/lib/validators";
import { teamApi } from "@/lib/store/team";
import { maskCPF, maskPhone } from "@/lib/format";
import type { Employee } from "@/lib/domain/payroll";

const EMPTY: EmployeeValues = { name: "", role: "", cpf: "", phone: "", pixKey: "", payType: "mensal", amount: 0, commissionPct: 0, payDay: 5, active: true };

/** Cadastro/edição de funcionário. Montado de novo a cada abertura (key no pai). */
export function EmployeeForm({ open, onClose, employee }: { open: boolean; onClose: () => void; employee?: Employee | null }) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: employee
      ? { name: employee.name, role: employee.role, cpf: employee.cpf, phone: employee.phone, pixKey: employee.pixKey, payType: employee.payType, amount: employee.amount, commissionPct: employee.commissionPct, payDay: employee.payDay, active: employee.active }
      : EMPTY,
  });
  const payType = useWatch({ control, name: "payType" });

  const onSubmit = async (v: EmployeeValues) => {
    await new Promise((r) => setTimeout(r, 250));
    const data = { ...v, amount: v.payType === "comissao" ? 0 : v.amount };
    if (employee) {
      teamApi.updateEmployee(employee.id, data);
      toast.success("Funcionário salvo");
    } else {
      teamApi.createEmployee(data);
      toast.success("Funcionário cadastrado", { description: `${v.name}. Eu te lembro do pagamento na véspera.` });
    }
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
          <Input id="em-name" data-autofocus placeholder="Ana Souza" invalid={!!errors.name} {...register("name")} />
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
        <Controller control={control} name="active" render={({ field }) => <Checkbox className="sm:col-span-2" checked={field.value} onChange={field.onChange} label="Ativo (aparece na agenda e nos lembretes)" />} />
      </form>
    </Modal>
  );
}
