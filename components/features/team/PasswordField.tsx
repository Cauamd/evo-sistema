"use client";

import { forwardRef, useState } from "react";
import { Eye, EyeOff, Lock, Wand2 } from "lucide-react";
import { Input } from "@/components/ui/Field";
import { passwordStrength } from "@/lib/validators";
import { generatePassword } from "@/lib/auth/password";
import { cn } from "@/lib/format";

const BAR = ["bg-erro", "bg-erro", "bg-aviso", "bg-info", "bg-sucesso"];

/** Senha com mostrar/ocultar, medidor de força e "Gerar senha" */
export const PasswordField = forwardRef<HTMLInputElement, { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; onBlur?: () => void; generate?: boolean; autoComplete?: string; placeholder?: string }>(
  function PasswordField({ id, value, onChange, invalid, onBlur, generate = true, autoComplete = "new-password", placeholder = "Mínimo 8 caracteres" }, ref) {
    const [show, setShow] = useState(false);
    const s = passwordStrength(value);
    return (
      <div className="space-y-2">
        <Input
          ref={ref}
          id={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          invalid={invalid}
          className="t-data"
          leading={<Lock className="h-4 w-4" strokeWidth={1.75} />}
          trailing={
            <span className="flex items-center gap-0.5">
              {generate && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(generatePassword());
                    setShow(true);
                  }}
                  title="Gerar senha forte"
                  aria-label="Gerar senha forte"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-soft hover:bg-lav-clara hover:text-ink"
                >
                  <Wand2 className="h-4 w-4" strokeWidth={1.75} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={show}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-soft hover:bg-lav-clara hover:text-ink"
              >
                {show ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
              </button>
            </span>
          }
        />
        {value && (
          <div className="flex items-center gap-2" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i < Math.max(1, s.level) ? BAR[s.level] : "bg-indigo/10")} />
              ))}
            </div>
            <span className="t-caption text-ink-soft">Força: {s.label}</span>
          </div>
        )}
      </div>
    );
  },
);
