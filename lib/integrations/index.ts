/**
 * Pontos de troca das integrações reais. HOJE TUDO É MOCK: nada sai do navegador,
 * nenhum dinheiro é movido, nenhuma mensagem é enviada e nenhum dado vai para terceiros.
 *
 * | Recurso (lib/plans.ts)  | Interface          | Mock atual                         | Troque com              |
 * |-------------------------|--------------------|------------------------------------|-------------------------|
 * | pagamento-equipe-pix    | PaymentProvider    | lib/payments/mock.ts               | setPaymentProvider()    |
 * | cobranca                | ChargeProvider     | ./charges.ts (MockChargeProvider)  | setChargeProvider()     |
 * | lembretes-whatsapp      | MessageProvider    | ./messages.ts (MockMessageProvider) | setMessageProvider()   |
 * | conciliacao             | StatementImporter  | ./statement.ts (parser no browser) | setStatementImporter()  |
 * | backup-diario           | BackupProvider     | ./backup.ts (localStorage)         | setBackupProvider()     |
 * | login de funcionário    | AuthProvider       | lib/auth/provider.ts (local)       | setAuthProvider()       |
 * | landing-dominio         | SitePublisher      | lib/store/site.ts (mock)           | setSitePublisher()      |
 * | (futuro) assistente     | AIProvider         | ./ai.ts                            | setAIProvider()         |
 *
 * Para ligar um provedor real: implemente a interface (no servidor, com webhook) e registre
 * com o `set...` correspondente. A Evo nunca guarda nem repassa dinheiro: o provedor é sempre
 * a conta do próprio cliente.
 */
export { getChargeProvider, setChargeProvider, type ChargeProvider } from "./charges";
export { getMessageProvider, setMessageProvider, type MessageProvider } from "./messages";
export { getStatementImporter, setStatementImporter, type StatementImporter, type StatementLine } from "./statement";
export { getBackupProvider, setBackupProvider, type BackupProvider } from "./backup";
export { getAIProvider, setAIProvider, type AIProvider } from "./ai";
