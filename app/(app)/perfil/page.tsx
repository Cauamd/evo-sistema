"use client";

import { Suspense, useState } from "react";
import { Lock, User } from "lucide-react";
import { useAuth } from "@/lib/store/auth";
import { useHasFeature } from "@/lib/store/ui";
import { useQueryParam } from "@/lib/useQuery";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, PageHeader, PageSkeleton, SectionTag, Tabs, useSimulatedLoading } from "@/components/ui/primitives";
import { FeaturePreview } from "@/components/layout/LockedModuleModal";
import { BrandEditor } from "@/components/features/brand/BrandEditor";

function ProfileInner() {
  const loading = useSimulatedLoading();
  const session = useAuth((s) => s.session)!;
  const branded = useHasFeature("marca-propria");
  const [aba] = useQueryParam("aba");
  const [tab, setTab] = useState<"perfil" | "personalizacao">(aba === "personalizacao" ? "personalizacao" : "perfil");
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader tag={<SectionTag>Minha empresa</SectionTag>} first="Perfil e marca." second="Seus dados e a cara do seu negócio no sistema." />
      <Tabs
        id="perfil"
        value={tab}
        onChange={setTab}
        items={[
          { value: "perfil", label: "Meu perfil" },
          {
            value: "personalizacao",
            label: (
              <span className="inline-flex items-center gap-1.5">
                Personalização {!branded && <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-label="(bloqueado no seu plano)" />}
              </span>
            ),
          },
        ]}
      />
      {tab === "perfil" ? (
        <Card className="p-5 sm:p-6">
          <CardHeader icon={<User className="h-[18px] w-[18px]" strokeWidth={1.75} />} title={session.name} subtitle={session.business} />
          <dl className="mt-5 grid gap-3 text-[15px] sm:grid-cols-2">
            <div>
              <dt className="text-[13px] text-ink-soft">E-mail</dt>
              <dd className="text-ink">{session.email}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-soft">WhatsApp</dt>
              <dd className="t-data text-ink">{session.phone || "—"}</dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" href="/configuracoes">
              Editar meus dados
            </Button>
            <Button variant="primary" onClick={() => setTab("personalizacao")}>
              Personalizar a marca
            </Button>
          </div>
        </Card>
      ) : (
        <FeaturePreview feature="marca-propria">
          <BrandEditor />
        </FeaturePreview>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfileInner />
    </Suspense>
  );
}
