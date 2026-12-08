import type { CashEntry, CashSession, Sale } from "../types";
import { sumProfit, type ProfitSummary } from "../profit";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A forma de pagamento que vai para a gaveta e é contada no fechamento */
export const CASH_METHOD = "Dinheiro";

export const isCash = (payment: string) => payment.trim().toLowerCase() === CASH_METHOD.toLowerCase();

/** Sinal de cada lançamento no saldo do caixa */
export const entrySign = (e: Pick<CashEntry, "type">) => (e.type === "venda" || e.type === "suprimento" ? 1 : -1);

export interface CashSummary {
  opening: number;
  /** Vendas recebidas, por forma de pagamento (já sem os estornos) */
  byPayment: Record<string, number>;
  sales: number;
  refunds: number;
  withdrawals: number;
  deposits: number;
  /** Tudo o que entrou menos o que saiu, todas as formas */
  netTotal: number;
  /** Dinheiro que deveria estar na gaveta: abertura + dinheiro das vendas + suprimentos − sangrias − estornos em dinheiro */
  expectedCash: number;
  counted?: number;
  /** contado − esperado (negativo = falta dinheiro) */
  difference?: number;
  /** Lucro das vendas que entraram neste caixa e não foram canceladas */
  profit: ProfitSummary;
}

export function cashSummary(session: CashSession, sales: Pick<Sale, "id" | "items" | "canceledAt">[], counted?: number): CashSummary {
  const byPayment: Record<string, number> = {};
  let salesTotal = 0;
  let refunds = 0;
  let withdrawals = 0;
  let deposits = 0;
  let cashMoves = 0;
  for (const e of session.entries) {
    const signed = entrySign(e) * e.amount;
    if (e.type === "venda" || e.type === "estorno") {
      byPayment[e.payment] = round2((byPayment[e.payment] ?? 0) + signed);
      if (e.type === "venda") salesTotal += e.amount;
      else refunds += e.amount;
    }
    if (e.type === "sangria") withdrawals += e.amount;
    if (e.type === "suprimento") deposits += e.amount;
    // sangria e suprimento são sempre em dinheiro; vendas e estornos só se a forma for dinheiro
    if (e.type === "sangria" || e.type === "suprimento" || isCash(e.payment)) cashMoves += signed;
  }
  const refunded = new Set(session.entries.filter((e) => e.type === "estorno" && e.saleId).map((e) => e.saleId));
  const saleIds = new Set(session.entries.filter((e) => e.type === "venda" && e.saleId && !refunded.has(e.saleId)).map((e) => e.saleId));
  const profit = sumProfit(sales.filter((s) => saleIds.has(s.id) && !s.canceledAt).flatMap((s) => s.items));
  const expectedCash = round2(session.openingAmount + cashMoves);
  const c = counted ?? session.countedAmount;
  return {
    opening: session.openingAmount,
    byPayment,
    sales: round2(salesTotal),
    refunds: round2(refunds),
    withdrawals: round2(withdrawals),
    deposits: round2(deposits),
    netTotal: round2(session.openingAmount + session.entries.reduce((s, e) => s + entrySign(e) * e.amount, 0)),
    expectedCash,
    counted: c,
    difference: c === undefined ? undefined : round2(c - expectedCash),
    profit,
  };
}

export const openSession = (sessions: CashSession[]) => sessions.find((s) => !s.closedAt);
