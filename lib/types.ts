export type ID = string;

export type FunnelStage = "conversando" | "andamento" | "finalizado";

export interface Customer {
  id: ID;
  name: string;
  cep: string;
  street: string;
  number: string;
  district: string;
  city: string;
  cpf: string;
  cnpj: string;
  email: string;
  phone: string;
  stage: FunnelStage;
  stageSince: string; // ISO
  createdAt: string; // ISO
}

export interface PricePoint {
  date: string;
  price: number;
  saleId: ID;
}

export interface Product {
  id: ID;
  name: string;
  category: string;
  /** Preço de compra (custo) */
  cost: number;
  /** Preço de venda (valor unitário) */
  price: number;
  stock: number;
  /** Serviço não tem estoque: não baixa, não bloqueia venda, não entra no Estoque */
  service?: boolean;
  /** Estoque mínimo: abaixo disso entra no alerta. Sem valor, usa LOW_STOCK. */
  minStock?: number;
  priceHistory: PricePoint[];
  createdAt: string;
}

export interface SaleItem {
  productId: ID;
  name: string;
  qty: number;
  /** Preço praticado na venda */
  unitPrice: number;
  /** Custo do produto no momento da venda (o lucro antigo não muda se o custo mudar) */
  unitCost: number;
}

export type SaleStatus = "recebida" | "a-receber";

export interface Sale {
  id: ID;
  code: number;
  customerId: ID;
  date: string; // ISO
  items: SaleItem[];
  total: number;
  status: SaleStatus;
  /** Forma de recebimento (Pix, Dinheiro…). Vai para o caixa aberto. */
  payment?: string;
  /** Funcionário que vendeu (comissão no módulo Equipe) */
  sellerId?: ID;
  /** Venda cancelada: sai dos totais e devolve o estoque */
  canceledAt?: string;
  /** Unidade onde a venda foi feita (Deluxe) */
  unitId?: ID;
}

export type SupplierChannel = "mercado-livre" | "shopee" | "amazon" | "site" | "whatsapp" | "outro";

export interface SupplierItem {
  id: ID;
  name: string;
  channel: SupplierChannel;
  url: string;
}

export interface Supplier {
  id: ID;
  name: string;
  phone: string;
  notes: string;
  link: string;
  items: SupplierItem[];
  createdAt: string;
}

export interface PurchaseItem {
  name: string;
  qty: number;
  unitPrice: number;
  productId?: ID;
}

export type PurchaseStatus = "pendente" | "pago";

export interface Purchase {
  id: ID;
  code: number;
  supplierId: ID;
  items: PurchaseItem[];
  total: number;
  date: string;
  dueDate: string;
  status: PurchaseStatus;
  received: boolean;
  /** Forma de pagamento (lista editável + texto livre) */
  payment: string;
  /** Nº de parcelas, só com Cartão de crédito */
  installments?: number;
}

export type PlanId = "teste" | "essencial" | "pro" | "completo" | "deluxe";

/** Nível de cada módulo dentro de um plano */
export type ModuleLevel = "basico" | "intermediario" | "avancado";

export type StockMovementType = "entrada" | "saida" | "ajuste" | "perda" | "venda" | "cancelamento" | "compra" | "inventario";

export interface StockMovement {
  id: ID;
  productId: ID;
  type: StockMovementType;
  /** Variação no saldo (+ entra, - sai) */
  delta: number;
  /** Saldo depois do movimento */
  balance: number;
  reason: string;
  date: string;
  /** Venda ou compra que gerou o movimento */
  refId?: ID;
}

export type CashEntryType = "venda" | "sangria" | "suprimento" | "estorno";

export interface CashEntry {
  id: ID;
  type: CashEntryType;
  /** Valor sempre positivo; o tipo diz se entra ou sai */
  amount: number;
  payment: string;
  note: string;
  date: string;
  saleId?: ID;
}

export interface CashSession {
  id: ID;
  openedAt: string;
  openingAmount: number;
  entries: CashEntry[];
  closedAt?: string;
  /** Dinheiro contado na gaveta ao fechar (só no nível Avançado) */
  countedAmount?: number;
}

export type ModuleId =
  | "dashboard"
  | "funil"
  | "vendas"
  | "relatorio-vendas"
  | "clientes"
  | "produtos"
  | "fornecedores"
  | "compras"
  | "relatorio-compras"
  | "estoque"
  | "caixa"
  | "equipe";
