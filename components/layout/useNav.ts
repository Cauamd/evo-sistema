"use client";

import { useMemo } from "react";
import { NAV, NAV_SECTIONS, orderNav, type NavItem, type NavSection } from "@/lib/nav";
import { useUI } from "@/lib/store/ui";
import { useActor, useIsEmployee } from "@/lib/access";
import { can } from "@/lib/permissions";
import { featureById, hasFeature, minPlanFor, minPlanForFeature, modulesForPlan } from "@/lib/plans";
import { modulePriority } from "@/lib/profile";
import { useProfile } from "@/lib/store/profile";

export interface NavEntry extends NavItem {
  locked: boolean;
  /** Recurso exclusivo do Deluxe (selo discreto) */
  deluxe: boolean;
  /** Nome do plano que libera (tooltip) */
  planName: string;
}

/** Itens do menu que esta pessoa pode ver, com cadeado quando o plano não libera */
export function useNavEntries(): { section: NavSection; label: string; items: NavEntry[] }[] {
  const plan = useUI((s) => s.plan);
  const actor = useActor();
  const employee = useIsEmployee();
  const pains = useProfile((s) => s.pains);
  const channels = useProfile((s) => s.salesChannels);
  const teamSize = useProfile((s) => s.teamSize);

  return useMemo(() => {
    const allowed = modulesForPlan(plan);
    const visible = NAV.filter((n) => {
      if (n.staffOnly) return employee;
      if (n.ownerOnly) return !employee;
      return !employee || !n.perm || can(actor, n.perm, "ver");
    });
    const entries: NavEntry[] = visible.map((n) => {
      const moduleLocked = !!n.module && !allowed.includes(n.module);
      const featureLocked = !!n.feature && !hasFeature(plan, n.feature);
      return {
        ...n,
        locked: moduleLocked || featureLocked,
        deluxe: !!n.feature && featureById(n.feature).minPlan === "deluxe",
        planName: n.feature ? minPlanForFeature(n.feature).name : n.module ? minPlanFor(n.module).name : "",
      };
    });
    const priority = modulePriority({ pains, salesChannels: channels, teamSize });
    return NAV_SECTIONS.map((s) => ({
      section: s.id,
      label: s.label,
      items: s.id === "operacao" ? (orderNav(entries.filter((e) => e.section === s.id), priority) as NavEntry[]) : entries.filter((e) => e.section === s.id),
    })).filter((g) => g.items.length > 0);
  }, [plan, actor, employee, pains, channels, teamSize]);
}
