"use client";

import { useMemo } from "react";
import { useProfile } from "./store/profile";
import { useAuth } from "./store/auth";
import { buildVocab, productTermFor, resolveCustomerTerm, type Vocab } from "./business";

export * from "./business";

/** Vocabulário do negócio: cliente/paciente/aluno e produto/serviço */
export function useVocab(): Vocab {
  const term = useProfile((s) => s.customerTerm);
  const type = useProfile((s) => s.businessType);
  const other = useProfile((s) => s.businessOther);
  const business = useAuth((s) => s.session?.business ?? "");
  return useMemo(
    () => buildVocab(resolveCustomerTerm({ customerTerm: term, businessType: type, businessOther: other }, business), productTermFor(type)),
    [term, type, other, business],
  );
}
