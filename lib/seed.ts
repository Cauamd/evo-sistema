import type { CashSession, Customer, Product, Purchase, Sale, StockMovement, Supplier } from "./types";
import { completeCNPJ, completeCPF } from "./validators";
import { CATEGORIES_BY_TYPE, type BusinessType } from "./business";

/** PRNG determinístico (mulberry32): o seed sai igual em toda máquina */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedData {
  customers: Customer[];
  products: Product[];
  sales: Sale[];
  suppliers: Supplier[];
  purchases: Purchase[];
  counters: { sale: number; purchase: number };
  /** Categorias de produto (iniciais + as que o cliente escreveu em "Outro…") */
  categories: string[];
  /** Formas de pagamento das compras (iniciais + as escritas em "Outro…") */
  paymentMethods: string[];
  /** Histórico de entradas, saídas, ajustes e perdas do estoque */
  stockMovements: StockMovement[];
  /** Caixas abertos e fechados (o aberto é o que não tem closedAt) */
  cashSessions: CashSession[];
}

export const DEFAULT_CATEGORIES = ["Embalagens", "Alimentos", "Bebidas", "Roupas e acessórios", "Beleza e cuidados", "Eletrônicos", "Casa e decoração"];
export const DEFAULT_PAYMENTS = ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto", "Transferência"];

// [nome, categoria, custo, venda, estoque, serviço?]. Margens variadas; saco zip e etiqueta com margem baixa.
type CatalogRow = [string, string, number, number, number, boolean?];
const PRODUCTS: CatalogRow[] = [
  ["Caixa de papelão P (16×11×6)", "Embalagens", 0.95, 1.9, 240],
  ["Caixa de papelão M (27×18×9)", "Embalagens", 1.6, 3.2, 90],
  ["Caixa de papelão G (40×30×20)", "Embalagens", 3.1, 5.8, 4],
  ["Caixa para presente kraft", "Casa e decoração", 3.9, 7.5, 38],
  ["Sacola kraft com alça P", "Embalagens", 0.8, 1.6, 310],
  ["Sacola kraft com alça M", "Embalagens", 1.2, 2.3, 150],
  ["Sacola plástica personalizada", "Embalagens", 0.55, 0.9, 0],
  ["Envelope de segurança 26×36", "Embalagens", 0.35, 0.75, 520],
  ["Saco zip 15×20 (pct 100)", "Embalagens", 13.9, 14.9, 3],
  ["Plástico bolha 1m × 10m", "Embalagens", 12.5, 24.9, 22],
  ["Fita adesiva transparente 45mm", "Embalagens", 2.4, 4.5, 64],
  ["Etiqueta térmica 100×150 (rolo)", "Embalagens", 28.9, 32.0, 12],
  ["Papel de seda (pct 50)", "Casa e decoração", 9.5, 18.5, 5],
  ["Laço de cetim pronto (pct 20)", "Casa e decoração", 6.2, 12.9, 45],
  ["Tag para roupa com barbante (pct 100)", "Roupas e acessórios", 8.4, 19.9, 30],
];

const S = true; // serviço

/** Catálogo de exemplo coerente com o tipo de negócio do onboarding */
const CATALOGS: Partial<Record<BusinessType, CatalogRow[]>> = {
  alimentacao: [
    ["Brigadeiro gourmet", "Doces", 0.9, 3.5, 120],
    ["Bolo de pote", "Doces", 3.2, 9, 18],
    ["Coxinha (cento)", "Salgados", 38, 85, 6],
    ["Kibe (cento)", "Salgados", 35, 80, 4],
    ["Bolo de aniversário 1 kg", "Bolos e tortas", 28, 75, 0],
    ["Torta de limão", "Bolos e tortas", 22, 55, 3],
    ["Marmita P", "Marmitas", 9, 18, 25],
    ["Marmita G", "Marmitas", 11.5, 22, 30],
    ["Suco natural 500 ml", "Bebidas", 2.8, 8, 40],
    ["Refrigerante lata", "Bebidas", 2.9, 6, 48],
    ["Caixa para doces (pct 50)", "Embalagens", 14, 25, 10],
  ],
  "beleza-saude": [
    ["Corte feminino", "Cabelo", 8, 70, 0, S],
    ["Escova", "Cabelo", 5, 45, 0, S],
    ["Coloração", "Cabelo", 35, 160, 0, S],
    ["Manicure", "Unhas", 4, 35, 0, S],
    ["Pedicure", "Unhas", 5, 40, 0, S],
    ["Alongamento em gel", "Unhas", 22, 150, 0, S],
    ["Limpeza de pele", "Estética", 18, 120, 0, S],
    ["Design de sobrancelha", "Estética", 3, 40, 0, S],
    ["Shampoo profissional 300 ml", "Produtos de revenda", 28, 59, 12],
    ["Máscara de hidratação", "Produtos de revenda", 34, 79, 4],
    ["Esmalte", "Produtos de revenda", 3.5, 9, 60],
  ],
  servicos: [
    ["Instalação de ar-condicionado", "Instalação", 60, 350, 0, S],
    ["Limpeza de ar-condicionado", "Manutenção", 25, 180, 0, S],
    ["Visita técnica", "Manutenção", 10, 90, 0, S],
    ["Consultoria (hora)", "Consultoria", 0, 150, 0, S],
    ["Tubulação de cobre (metro)", "Materiais", 38, 65, 40],
    ["Suporte para condensadora", "Materiais", 45, 95, 6],
    ["Gás R410A (kg)", "Materiais", 85, 160, 3],
  ],
  oficina: [
    ["Troca de óleo", "Mão de obra", 0, 60, 0, S],
    ["Alinhamento e balanceamento", "Mão de obra", 8, 120, 0, S],
    ["Revisão completa", "Revisão", 20, 380, 0, S],
    ["Diagnóstico eletrônico", "Diagnóstico", 0, 150, 0, S],
    ["Óleo 5W30 (litro)", "Peças", 28, 49, 36],
    ["Filtro de óleo", "Peças", 18, 39, 14],
    ["Pastilha de freio (jogo)", "Peças", 62, 129, 5],
    ["Palheta do limpador", "Acessórios", 22, 45, 0],
    ["Lâmpada H4", "Acessórios", 15, 35, 20],
  ],
  producao: [
    ["Caneca personalizada", "Peças prontas", 14, 39, 30],
    ["Camiseta estampada", "Peças prontas", 22, 59, 24],
    ["Quadro decorativo 30×40", "Peças prontas", 28, 89, 8],
    ["Vela aromática", "Peças prontas", 9, 32, 40],
    ["Chaveiro personalizado", "Peças prontas", 3, 15, 110],
    ["Kit festa (10 peças)", "Kits", 35, 120, 5],
    ["Topo de bolo personalizado", "Sob encomenda", 6, 35, 0],
    ["Embalagem para presente", "Embalagens", 2.5, 6, 80],
  ],
  autonomo: [
    ["Identidade visual", "Projetos", 0, 1200, 0, S],
    ["Pacote de 10 posts", "Pacotes", 0, 450, 0, S],
    ["Hora de consultoria", "Horas", 0, 150, 0, S],
    ["Landing page simples", "Projetos", 0, 900, 0, S],
    ["Manutenção mensal de site", "Pacotes", 0, 300, 0, S],
    ["Ensaio fotográfico", "Projetos", 40, 600, 0, S],
  ],
};

export const catalogFor = (type: BusinessType | null | undefined): CatalogRow[] => (type && CATALOGS[type]) || PRODUCTS;

/** Categorias iniciais: as do tipo de negócio + as que o catálogo de exemplo usa */
export function categoriesFor(type: BusinessType | null | undefined, catalog = catalogFor(type)) {
  const base = type ? CATEGORIES_BY_TYPE[type] : DEFAULT_CATEGORIES;
  return [...new Set([...base, ...catalog.map((r) => r[1])])];
}

const CUSTOMERS: [string, string, string, string][] = [
  ["Mariana Okada", "Marília", "Centro", "Rua Nove de Julho"],
  ["Ana Paula Ribeiro", "Bauru", "Vila Universitária", "Rua Gustavo Maciel"],
  ["Carlos Henrique Souza", "Assis", "Vila Operária", "Av. Rui Barbosa"],
  ["Juliana Martins", "Ourinhos", "Jardim Matilde", "Rua Paraná"],
  ["Rafael Lima", "Garça", "Centro", "Rua Carlos Ferrari"],
  ["Beatriz Almeida", "Tupã", "Centro", "Av. Tamoios"],
  ["Lucas Ferreira", "Lins", "Vila Ramos", "Rua Rio Branco"],
  ["Fernanda Costa", "Botucatu", "Vila dos Lavradores", "Rua Amando de Barros"],
  ["Thiago Nascimento", "Jaú", "Centro", "Rua Edgard Ferraz"],
  ["Camila Rocha", "Pompéia", "Centro", "Av. Expedicionários"],
  ["Gustavo Pereira", "Marília", "Fragata", "Av. Sampaio Vidal"],
  ["Larissa Gomes", "Bauru", "Jardim Estoril", "Av. Getúlio Vargas"],
  ["Doces da Lu", "Marília", "Palmital", "Rua Bahia"],
  ["Ateliê Flor de Lis", "Assis", "Centro", "Rua Floriano Peixoto"],
  ["Pedro Augusto Dias", "Presidente Prudente", "Vila Nova", "Av. Washington Luiz"],
  ["Renata Vieira", "Ourinhos", "Vila Odilon", "Rua Antônio Prado"],
];

const DDD: Record<string, string> = {
  "Marília": "14", Bauru: "14", Assis: "18", Ourinhos: "14", "Garça": "14", "Tupã": "14",
  Lins: "14", Botucatu: "14", "Jaú": "14", "Pompéia": "14", "Presidente Prudente": "18",
};

const pad = (n: number, l: number) => String(n).padStart(l, "0");

export function buildSeed(now = new Date(), businessType: BusinessType | null = null): SeedData {
  const catalog = catalogFor(businessType);
  const isDefault = catalog === PRODUCTS;
  const r = rng(20261206);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const daysAgo = (d: number, h = 10) => {
    const x = new Date(now);
    x.setDate(x.getDate() - d);
    x.setHours(h, between(0, 59), 0, 0);
    return x.toISOString();
  };

  const products: Product[] = catalog.map(([name, category, cost, price, stock, service], i) => ({
    ...(service ? { service: true } : {}),
    id: `p${i + 1}`,
    name,
    category,
    cost,
    price,
    stock,
    priceHistory: [],
    createdAt: daysAgo(400 - i),
  }));

  const customers: Customer[] = CUSTOMERS.map(([name, city, district, street], i) => {
    const isCompany = name.startsWith("Doces") || name.startsWith("Ateliê");
    const digits = pad(between(10_000_000, 99_999_999), 8);
    const email =
      name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z ]/g, "")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .join(".") + "@gmail.com";
    const ddd = DDD[city] ?? "14";
    return {
      id: `c${i + 1}`,
      name,
      cep: `${pad(between(17500, 19099), 5)}-${pad(between(0, 999), 3)}`,
      street,
      number: String(between(12, 1890)),
      district,
      city: `${city} - SP`,
      cpf: isCompany ? "" : formatCPF(completeCPF(pad(between(100_000_000, 999_999_999), 9))),
      cnpj: isCompany ? formatCNPJ(completeCNPJ(pad(between(10_000_000, 99_999_999), 8) + "0001")) : "",
      email,
      phone: `(${ddd}) 9${digits.slice(0, 4)}-${digits.slice(4)}`,
      stage: i < 7 ? "finalizado" : i < 11 ? "andamento" : "conversando",
      stageSince: daysAgo(i >= 12 ? between(6, 14) : between(1, 30)),
      createdAt: daysAgo(380 - i * 12),
    };
  });

  // Vendas: 12 meses, com crescimento leve e sazonalidade em nov/dez
  const sales: Sale[] = [];
  let code = 1000;
  const buyers = customers.slice(0, 14);
  for (let d = 360; d >= 0; d--) {
    const date = new Date(now);
    date.setDate(date.getDate() - d);
    const month = date.getMonth();
    const growth = 1 + (360 - d) / 520;
    const season = month === 10 || month === 11 ? 1.35 : month === 0 || month === 1 ? 0.8 : 1;
    const chance = 0.42 * growth * season;
    const count = r() < chance ? (r() < 0.25 ? 2 : 1) : 0;
    for (let k = 0; k < count; k++) {
      const nItems = between(1, 3);
      const used = new Set<string>();
      const items = [];
      for (let j = 0; j < nItems; j++) {
        const p = pick(products);
        if (used.has(p.id)) continue;
        used.add(p.id);
        const bulk = p.service ? (p.price >= 300 ? 1 : between(1, 2)) : p.price < 3 ? between(20, 120) : p.price < 10 ? between(5, 40) : between(1, 6);
        const unitPrice = Math.round(p.price * (r() < 0.2 ? 0.92 : 1) * 100) / 100;
        // custo de antes de 6 meses era ~6% menor (o lucro antigo fica gravado na venda)
        const unitCost = Math.round(p.cost * (d > 180 ? 0.94 : 1) * 100) / 100;
        items.push({ productId: p.id, name: p.name, qty: bulk, unitPrice, unitCost });
      }
      const total = Math.round(items.reduce((s, it) => s + it.qty * it.unitPrice, 0) * 100) / 100;
      const id = `s${code}`;
      sales.push({
        id,
        code: code++,
        customerId: pick(buyers).id,
        date: daysAgo(d, between(8, 18)),
        items,
        total,
        status: d < 6 && r() < 0.4 ? "a-receber" : "recebida",
      });
      for (const it of items) {
        const p = products.find((x) => x.id === it.productId)!;
        p.priceHistory.push({ date: sales[sales.length - 1].date, price: it.unitPrice, saleId: id });
      }
    }
  }
  for (const p of products) p.priceHistory = p.priceHistory.slice(-12);

  const suppliers: Supplier[] = !isDefault
    ? genericSuppliers(daysAgo)
    : [
    {
      id: "f1",
      name: "Embalagens Paulista",
      phone: "(11) 98877-4521",
      notes: "Entrega em 3 a 5 dias úteis. Pedido mínimo de R$ 150.",
      link: "https://www.mercadolivre.com.br/pagina/embalagenspaulista",
      createdAt: daysAgo(300),
      items: [
        { id: "fi1", name: "Caixa de papelão M", channel: "mercado-livre", url: "https://www.mercadolivre.com.br/caixa-papelao-27x18x9" },
        { id: "fi2", name: "Caixa de papelão G", channel: "mercado-livre", url: "https://www.mercadolivre.com.br/caixa-papelao-40x30x20" },
        { id: "fi3", name: "Fita adesiva 45mm", channel: "site", url: "https://www.embalagenspaulista.com.br/fitas" },
      ],
    },
    {
      id: "f2",
      name: "Kraft & Cia",
      phone: "(14) 99654-2210",
      notes: "Fábrica em Bauru. Dá para retirar no local.",
      link: "https://shopee.com.br/kraftecia",
      createdAt: daysAgo(260),
      items: [
        { id: "fi4", name: "Sacola kraft P e M", channel: "shopee", url: "https://shopee.com.br/sacola-kraft-alca" },
        { id: "fi5", name: "Caixa para presente", channel: "whatsapp", url: "https://wa.me/5514996542210" },
      ],
    },
    {
      id: "f3",
      name: "Rolo Certo Etiquetas",
      phone: "(19) 99120-7788",
      notes: "Etiqueta térmica compatível com Zebra e Elgin.",
      link: "https://www.amazon.com.br/s?k=rolo+certo+etiquetas",
      createdAt: daysAgo(200),
      items: [
        { id: "fi6", name: "Etiqueta térmica 100×150", channel: "amazon", url: "https://www.amazon.com.br/dp/B0EXEMPLO1" },
        { id: "fi7", name: "Plástico bolha", channel: "mercado-livre", url: "https://www.mercadolivre.com.br/plastico-bolha-1m" },
      ],
    },
    {
      id: "f4",
      name: "Distribuidora Seda Fina",
      phone: "(14) 3433-5120",
      notes: "Atende só por telefone de manhã.",
      link: "",
      createdAt: daysAgo(90),
      items: [{ id: "fi8", name: "Papel de seda colorido", channel: "outro", url: "" }],
    },
      ];

  const purchases: Purchase[] = [];
  let pcode = 500;
  const pTemplates: PurchaseTemplate[] = !isDefault
    ? genericTemplates(products)
    : [
    ["f1", "Boleto", undefined, [["Caixa de papelão M", 200, 1.6, "p2"], ["Fita adesiva 45mm", 24, 2.4, "p11"]]],
    ["f2", "Pix", undefined, [["Sacola kraft com alça P", 300, 0.8, "p5"]]],
    ["f3", "Cartão de crédito", 3, [["Etiqueta térmica 100×150", 10, 28.9, "p12"]]],
    ["f1", "Boleto", undefined, [["Caixa de papelão G", 100, 3.1, "p3"]]],
    ["f2", "Pix", undefined, [["Caixa para presente kraft", 50, 3.9, "p4"], ["Sacola kraft com alça M", 150, 1.2, "p6"]]],
    ["f4", "Dinheiro", undefined, [["Papel de seda (pct 50)", 20, 9.5, "p13"], ["Laço de cetim pronto", 30, 6.2, "p14"]]],
    ["f3", "Cartão de crédito", 2, [["Plástico bolha 1m × 10m", 15, 12.5, "p10"]]],
    ["f1", "Transferência", undefined, [["Envelope de segurança 26×36", 500, 0.35, "p8"]]],
      ];
  const offsets = [150, 120, 95, 70, 40, 18, 9, 3].slice(-pTemplates.length);
  pTemplates.forEach(([supplierId, payment, installments, its], i) => {
    const items = its.map(([name, qty, unitPrice, productId]) => ({ name, qty, unitPrice, productId }));
    const total = Math.round(items.reduce((s, it) => s + it.qty * it.unitPrice, 0) * 100) / 100;
    const pending = offsets[i] < 25;
    const date = daysAgo(offsets[i]);
    const due = new Date(date);
    due.setDate(due.getDate() + (i === 6 ? 12 : 28));
    purchases.push({
      id: `c-${pcode}`,
      code: pcode++,
      supplierId,
      items,
      total,
      date,
      dueDate: due.toISOString(),
      status: pending ? "pendente" : "pago",
      received: offsets[i] > 5,
      payment,
      ...(installments ? { installments } : {}),
    });
  });

  return {
    customers,
    products,
    sales,
    suppliers,
    purchases,
    counters: { sale: code, purchase: pcode },
    categories: categoriesFor(businessType, catalog),
    paymentMethods: [...DEFAULT_PAYMENTS],
    // o histórico começa com o saldo atual de cada item (as vendas de exemplo são anteriores ao controle)
    stockMovements: products
      .filter((p) => !p.service && p.stock > 0)
      .map((p, i) => ({ id: `mv-seed-${i}`, productId: p.id, type: "entrada" as const, delta: p.stock, balance: p.stock, reason: "Saldo inicial", date: daysAgo(30) })),
    cashSessions: [],
  };
}

function formatCPF(d: string) {
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}
function formatCNPJ(d: string) {
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function emptyData(): SeedData {
  return {
    customers: [],
    products: [],
    sales: [],
    suppliers: [],
    purchases: [],
    counters: { sale: 1000, purchase: 500 },
    categories: [...DEFAULT_CATEGORIES],
    paymentMethods: [...DEFAULT_PAYMENTS],
    stockMovements: [],
    cashSessions: [],
  };
}

type PurchaseTemplate = [string, string, number | undefined, [string, number, number, string?][]];

function genericSuppliers(daysAgo: (d: number) => string): Supplier[] {
  return [
    { id: "f1", name: "Distribuidora Central", phone: "(14) 3422-1180", notes: "Entrega em 2 dias úteis. Pedido mínimo de R$ 200.", link: "", createdAt: daysAgo(280), items: [] },
    { id: "f2", name: "Atacado Bom Preço", phone: "(14) 99701-3344", notes: "Dá para retirar no local. Aceita Pix.", link: "", createdAt: daysAgo(160), items: [] },
  ];
}

/** Compras de exemplo com os itens que têm estoque (serviço não se compra) */
function genericTemplates(products: Product[]): PurchaseTemplate[] {
  const stocked = products.filter((p) => !p.service);
  const payments = ["Boleto", "Pix", "Cartão de crédito", "Pix", "Dinheiro", "Transferência"];
  return stocked.slice(0, 6).map((p, i) => {
    const qty = p.cost < 5 ? 100 : p.cost < 20 ? 30 : 10;
    return [i % 2 ? "f2" : "f1", payments[i], payments[i] === "Cartão de crédito" ? 2 : undefined, [[p.name, qty, p.cost, p.id]]];
  });
}
