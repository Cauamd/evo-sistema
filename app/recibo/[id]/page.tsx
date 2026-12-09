"use client";

import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Cube, LogoHorizontal } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { ToneProvider } from "@/components/ui/tone";
import { useMounted } from "@/lib/useMounted";
import { sessionIsValid, useAuth } from "@/lib/store/auth";
import { useTeam } from "@/lib/store/team";
import { useUI } from "@/lib/store/ui";
import { hasFeature } from "@/lib/plans";
import { maskCPFView, maskPixView, periodLabel } from "@/lib/domain/payroll";
import { dateBR, dateTimeBR, money } from "@/lib/format";
import { brandName, useActiveBrand } from "@/lib/store/brand";
import { accessibleBrand } from "@/lib/color";
import { BrandLogo } from "@/components/features/brand/BrandPreview";

/** Valor por extenso não é obrigatório; o recibo traz valor, período, discriminação e assinatura. */
function Receipt() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const proof = params.get("tipo") === "comprovante";
  const session = useAuth((s) => s.session);
  const p = useTeam((s) => s.payments.find((x) => x.id === id));
  const e = useTeam((s) => s.employees.find((x) => x.id === p?.employeeId));
  const watermark = useUI((s) => !hasFeature(s.plan, "recibo-sem-marca"));
  // marca própria (Deluxe): logo, nome, cor e rodapé do negócio
  const brand = useActiveBrand();
  const branded = !!brand.logo || !!brand.businessName;
  const accent = accessibleBrand(brand.primary).brand;

  useEffect(() => {
    document.title = p ? `${proof ? "Comprovante" : "Recibo"} #${p.code} · ${p.employeeName}` : "Recibo · Evo";
  }, [p, proof]);

  if (!sessionIsValid(session)) return <p className="p-10 text-center">Entre na sua conta para ver o recibo.</p>;
  if (!p) return <p className="p-10 text-center">Recibo não encontrado neste navegador.</p>;
  if (p.status !== "pago") return <p className="p-10 text-center">Este pagamento ainda não foi pago. O recibo aparece depois de pago.</p>;

  const rows: [string, number, number][] = [
    [p.days !== undefined ? `Diárias (${p.days})` : "Salário / base", p.base, 1],
    ["Comissão sobre vendas", p.commission, 1],
    ["Vales / adiantamentos", p.advances, -1],
    ["Descontos", p.discounts, -1],
  ];

  return (
    <div className="min-h-dvh bg-[#f4f5fb] py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[720px] justify-end px-4">
        <ToneProvider value="light">
          <Button variant="primary" onClick={() => window.print()} icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}>
            Baixar PDF / imprimir
          </Button>
        </ToneProvider>
      </div>
      <article className="relative mx-auto max-w-[720px] overflow-hidden bg-white p-8 text-ink shadow-[var(--shadow-soft-md)] print:max-w-none print:shadow-none sm:p-12">
        {watermark && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex select-none items-center justify-center text-[56px] font-semibold tracking-[-0.02em] text-indigo/[0.06] [transform:rotate(-24deg)]">
            Feito com Evo
          </span>
        )}
        <header className="flex items-start justify-between gap-4 border-b pb-5" style={{ borderColor: branded ? accent : undefined }}>
          <div className="flex items-start gap-3">
            {branded && <BrandLogo brand={brand} size={48} />}
            <div>
              <p className="t-caption text-ink-soft">{proof ? "Comprovante de pagamento" : "Recibo de pagamento"}</p>
              <h1 className="t-h3 mt-1">{brandName(brand, session!.business)}</h1>
              {(brand.business.doc || brand.business.address) && <p className="t-caption text-ink-soft">{[brand.business.doc, brand.business.address, brand.business.phone].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="t-data text-[14px]">Nº {String(p.code).padStart(4, "0")}</p>
            <p className="t-caption text-ink-soft">Pago em {dateBR(p.paidAt ?? p.dueDate)}</p>
          </div>
        </header>

        {proof ? (
          <dl className="mt-6 grid gap-3 text-[15px] sm:grid-cols-2">
            {[
              ["Favorecido", p.employeeName],
              ["Chave Pix", e?.pixKey ? maskPixView(e.pixKey) : "—"],
              ["Valor", money(p.total)],
              ["Data e hora", p.paidAt ? dateTimeBR(p.paidAt) : "—"],
              ["Forma", p.method === "conta" ? "Pix pela conta da empresa" : "Pago por fora (marcado manualmente)"],
              ["Identificador", p.receiptId ?? p.providerRef ?? "—"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="t-caption text-ink-soft">{k}</dt>
                <dd className="t-data mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <>
            <p className="mt-6 text-[15px] leading-7">
              Recebi de <strong>{session!.business}</strong> a quantia de <strong className="t-data">{money(p.total)}</strong>, referente ao trabalho de{" "}
              {periodLabel(p.period)}, conforme discriminado abaixo.
            </p>
            <table className="mt-6 w-full text-[14px]">
              <tbody>
                {rows
                  .filter(([, v]) => v > 0)
                  .map(([k, v, sign]) => (
                    <tr key={k} className="border-b border-[var(--line-light)]">
                      <td className="py-2">{k}</td>
                      <td className="t-data py-2 text-right">
                        {sign < 0 ? "−" : ""}
                        {money(v)}
                      </td>
                    </tr>
                  ))}
                <tr>
                  <td className="py-3 font-semibold">Total recebido</td>
                  <td className="t-data py-3 text-right text-[16px] font-semibold">{money(p.total)}</td>
                </tr>
              </tbody>
            </table>
            <dl className="mt-4 grid gap-2 text-[13px] text-ink-soft sm:grid-cols-2">
              <div>
                Nome: <span className="text-ink">{p.employeeName}</span>
              </div>
              {e?.cpf && (
                <div>
                  CPF: <span className="t-data text-ink">{maskCPFView(e.cpf)}</span>
                </div>
              )}
              {e?.role && (
                <div>
                  Função: <span className="text-ink">{e.role}</span>
                </div>
              )}
            </dl>
            <div className="mt-16 grid gap-10 sm:grid-cols-2">
              <div className="border-t border-ink pt-2 text-center text-[13px]">{p.employeeName}</div>
              <div className="border-t border-ink pt-2 text-center text-[13px]">{session!.business}</div>
            </div>
          </>
        )}

        <footer className="mt-10 flex items-center justify-between border-t border-[var(--line-light)] pt-4 text-[12px] text-ink-soft">
          {watermark && <strong className="mr-1 text-ink">Feito com Evo.</strong>}
          <span>
            {branded && brand.business.receiptFooter && <strong className="mr-1 text-ink">{brand.business.receiptFooter}</strong>}
            Documento gerado pela Evo. Não substitui folha de pagamento, eSocial ou obrigações trabalhistas.
          </span>
          {!branded && <LogoHorizontal height={18} />}
        </footer>
      </article>
    </div>
  );
}

export default function ReceiptPage() {
  const mounted = useMounted();
  if (!mounted)
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Carregando">
        <Cube size={40} className="animate-pulse" />
      </div>
    );
  return (
    <Suspense>
      <Receipt />
    </Suspense>
  );
}
