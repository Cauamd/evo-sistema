/**
 * Pontos de troca das integrações reais. HOJE TUDO É MOCK: nada sai do navegador,
 * nenhum dinheiro é movido e nenhum dado vai para terceiros.
 *
 * | Recurso (lib/plans.ts)        | Interface              | Mock atual                 |
 * |-------------------------------|------------------------|----------------------------|
 * | pagamento-equipe-pix          | PaymentProvider        | lib/payments/mock.ts       |
 * | cobranca, lembretes-whatsapp  | ChargeProvider         | ./charges.ts               |
 * | conciliacao                   | StatementImporter      | ./statement.ts (CSV local) |
 * | (futuro) assistente           | AIProvider             | ./ai.ts                    |
 *
 * Para ligar um provedor real: implemente a interface (de preferência no servidor, com
 * webhook) e registre com o `set...Provider` correspondente. A Evo nunca guarda nem repassa
 * dinheiro: o provedor é sempre a conta do próprio cliente.
 */
export { getChargeProvider, setChargeProvider, type ChargeProvider, type Charge } from "./charges";
export { getStatementImporter, setStatementImporter, type StatementImporter, type StatementLine } from "./statement";
export { getAIProvider, setAIProvider, type AIProvider } from "./ai";
