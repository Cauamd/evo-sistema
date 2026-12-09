import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, generatePassword, registerFailure, registerSuccess, isLocked, minutesLeft, MAX_ATTEMPTS, type LockState } from "@/lib/auth/password";
import { can, canSpecial, exportColumns, presetFor, stripCost, PROFILE_PRESETS } from "@/lib/permissions";
import { lineHash, mapCSV, guessMapping, parseAmount, parseCSV, parseDate, parseOFX, scoreMatch, suggestFor, type Candidate } from "@/lib/domain/statement";
import { buildDRE, cashflow, firstNegativeDay, monthRange, occurrences, type Expense } from "@/lib/domain/finance";
import { encryptBackup, openBackup, parseBackupFile, plainBackup, collectStores, restoreStores, summarizeBackup, BackupError } from "@/lib/domain/backup";
import { addBusinessHours, businessMinutesLeft } from "@/lib/domain/support";
import { accessibleBrand, contrast } from "@/lib/color";
import { fillTemplate, reminderSchedule, DEFAULT_RULES } from "@/lib/domain/reminders";

/* ───────────── Senha: hash e bloqueio ───────────── */
describe("senha (PBKDF2)", () => {
  it("guarda só hash + salt e confere a senha certa", async () => {
    const h = await hashPassword("Equipe@2026", undefined, 1000);
    expect(h.hash).not.toContain("Equipe");
    expect(h.salt).toBeTruthy();
    expect(await verifyPassword("Equipe@2026", h)).toBe(true);
    expect(await verifyPassword("equipe@2026", h)).toBe(false);
  });
  it("mesmo texto com salts diferentes gera hashes diferentes", async () => {
    const a = await hashPassword("abc12345", undefined, 1000);
    const b = await hashPassword("abc12345", undefined, 1000);
    expect(a.hash).not.toBe(b.hash);
  });
  it("gera senha com o tamanho pedido", () => {
    expect(generatePassword(14)).toHaveLength(14);
  });
});

describe("bloqueio por tentativas", () => {
  it(`bloqueia na ${MAX_ATTEMPTS}ª tentativa errada por 5 minutos`, () => {
    const now = new Date("2026-12-08T10:00:00");
    let s: LockState = { failed: 0 };
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) s = registerFailure(s, now);
    expect(isLocked(s, now)).toBe(false);
    s = registerFailure(s, now);
    expect(isLocked(s, now)).toBe(true);
    expect(minutesLeft(s, now)).toBe(5);
    expect(isLocked(s, new Date(now.getTime() + 5 * 60000 + 1))).toBe(false);
  });
  it("acerto zera o contador", () => {
    expect(registerSuccess()).toEqual({ failed: 0 });
  });
});

/* ───────────── Permissões ───────────── */
describe("permissões", () => {
  it("dono (null) pode tudo", () => {
    expect(can(null, "equipe", "excluir")).toBe(true);
    expect(canSpecial(null, "verLucro")).toBe(true);
  });
  it("vendedor e caixa não veem lucro; gerente vê", () => {
    expect(PROFILE_PRESETS.vendedor.special.verLucro).toBe(false);
    expect(PROFILE_PRESETS.caixa.special.verLucro).toBe(false);
    expect(PROFILE_PRESETS.gerente.special.verLucro).toBe(true);
  });
  it("vendedor vende mas não exclui nem abre equipe", () => {
    const v = presetFor("vendedor");
    expect(can(v, "vendas", "criar")).toBe(true);
    expect(can(v, "vendas", "excluir")).toBe(false);
    expect(can(v, "equipe")).toBe(false);
  });
  it("relatórios exigem a permissão especial", () => {
    const g = presetFor("gerente");
    g.special.verRelatorios = false;
    expect(can(g, "relatorios")).toBe(false);
  });
  it("esconde custo e lucro de linhas e exportações sem permissão", () => {
    const v = presetFor("vendedor");
    const row = { produto: "Caixa", venda: 10, custo: 4, lucro: 6 };
    expect(stripCost(v, row, ["custo", "lucro"])).toEqual({ produto: "Caixa", venda: 10 });
    expect(stripCost(null, row, ["custo", "lucro"])).toEqual(row);
    const cols = [{ k: "venda" }, { k: "custo", cost: true }, { k: "lucro", cost: true }];
    expect(exportColumns(v, cols).map((c) => c.k)).toEqual(["venda"]);
  });
  it("presetFor devolve cópia (editar um funcionário não muda o perfil)", () => {
    const a = presetFor("caixa");
    a.special.verLucro = true;
    expect(PROFILE_PRESETS.caixa.special.verLucro).toBe(false);
  });
});

/* ───────────── Extrato: OFX e CSV ───────────── */
const OFX = `OFXHEADER:100
<OFX><BANKTRANLIST>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261202120000[-3:BRT]<TRNAMT>180.00<FITID>A1<MEMO>PIX RECEBIDO MARINA</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261203
<TRNAMT>-640.50
<FITID>A2
<NAME>DISTRIBUIDORA SOL
</STMTTRN>
</BANKTRANLIST></OFX>`;

describe("parser de extrato", () => {
  it("valores brasileiros e internacionais", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("-1234.56")).toBe(-1234.56);
    expect(parseAmount("R$ 10,00")).toBe(10);
    expect(parseAmount("(50,00)")).toBe(-50);
  });
  it("datas dd/mm/aaaa e ISO", () => {
    expect(new Date(parseDate("05/12/2026")!).getDate()).toBe(5);
    expect(new Date(parseDate("2026-12-05")!).getMonth()).toBe(11);
    expect(parseDate("ontem")).toBeNull();
  });
  it("OFX: lê blocos SGML com e sem quebra de linha", () => {
    const l = parseOFX(OFX);
    expect(l).toHaveLength(2);
    expect(l[0]).toMatchObject({ amount: 180, bankId: "A1", description: "PIX RECEBIDO MARINA" });
    expect(l[1].amount).toBe(-640.5);
    expect(l[1].description).toContain("DISTRIBUIDORA");
  });
  it("CSV: detecta ; e aspas, adivinha e aplica o mapeamento", () => {
    const t = parseCSV(`Data;Histórico;Valor\n02/12/2026;"PIX; MARINA";180,00\n03/12/2026;ALUGUEL;-1.800,00\n`);
    expect(t.delimiter).toBe(";");
    expect(t.rows[0][1]).toBe("PIX; MARINA");
    const m = guessMapping(t.header);
    expect(m).toEqual({ date: 0, description: 1, amount: 2 });
    const lines = mapCSV(t, m as { date: number; description: number; amount: number });
    expect(lines.map((x) => x.amount)).toEqual([180, -1800]);
  });
  it("hash de linha estável: reimportar não duplica", () => {
    const [a] = parseOFX(OFX);
    expect(lineHash(a)).toBe(lineHash({ ...a }));
    expect(lineHash({ date: a.date, amount: 1, description: "x" })).not.toBe(lineHash({ date: a.date, amount: 2, description: "x" }));
  });
});

/* ───────────── Conciliação ───────────── */
describe("conciliação", () => {
  const line = { date: new Date(2026, 11, 2, 12).toISOString(), description: "PIX RECEBIDO MARINA COSTA", amount: 180 };
  const c = (p: Partial<Candidate>): Candidate => ({ id: "v1", kind: "venda", label: "Venda #12 Marina Costa", date: line.date, amount: 180, ...p });
  it("mesmo valor + mesmo dia + nome em comum = confiança alta", () => {
    const s = scoreMatch(line, c({}))!;
    expect(s.confidence).toBeGreaterThanOrEqual(0.85);
    expect(s.reasons).toContain("Mesmo dia");
  });
  it("valor diferente nunca vira sugestão", () => {
    expect(scoreMatch(line, c({ amount: 181 }))).toBeNull();
  });
  it("ordena pela confiança e pula candidatos já usados", () => {
    const far = c({ id: "v2", label: "Outra", date: new Date(2026, 11, 9, 12).toISOString() });
    const best = suggestFor(line, [far, c({})]);
    expect(best[0].candidate.id).toBe("v1");
    expect(suggestFor(line, [far, c({})], new Set(["v1"])).map((x) => x.candidate.id)).toEqual(["v2"]);
  });
});

/* ───────────── DRE e fluxo de caixa ───────────── */
describe("DRE", () => {
  const range = monthRange(2026, 11);
  const sale = (d: number, qty: number, price: number, cost: number, canceled = false) => ({
    date: new Date(2026, 11, d, 12).toISOString(),
    items: [{ productId: "p1", name: "Caixa", qty, unitPrice: price, unitCost: cost }],
    canceledAt: canceled ? new Date(2026, 11, d, 13).toISOString() : undefined,
  });
  const rent: Expense = { id: "x1", description: "Aluguel", category: "Aluguel", amount: 500, kind: "fixa", recurrence: "mensal", date: new Date(2026, 0, 10, 12).toISOString() };
  it("usa o custo gravado na venda, ignora canceladas e soma despesas recorrentes", () => {
    const dre = buildDRE({ sales: [sale(2, 10, 20, 8), sale(3, 5, 18, 8), sale(4, 99, 99, 1, true)], expenses: [rent], range, listPrice: () => 20, payroll: [{ date: new Date(2026, 11, 5).toISOString(), amount: 300 }] });
    expect(dre.grossRevenue).toBe(300); // a preço de tabela
    expect(dre.discounts).toBe(10); // 5 × (20 − 18)
    expect(dre.netRevenue).toBe(290);
    expect(dre.cogs).toBe(120); // 15 × 8
    expect(dre.grossProfit).toBe(170);
    expect(dre.expenses).toBe(800); // aluguel + equipe
    expect(dre.netProfit).toBe(-630);
  });
  it("despesa mensal cai uma vez por mês; semanal, toda semana", () => {
    expect(occurrences(rent, range)).toHaveLength(1);
    expect(occurrences({ ...rent, recurrence: "semanal", date: new Date(2026, 11, 1, 12).toISOString() }, range).length).toBeGreaterThanOrEqual(4);
  });
});

describe("fluxo de caixa", () => {
  it("acumula o saldo e acha o primeiro dia negativo projetado", () => {
    const range = monthRange(2026, 11);
    const at = (d: number) => new Date(2026, 11, d, 12).toISOString();
    const days = cashflow(
      [
        { date: at(2), amount: 200, label: "venda", kind: "realizado" },
        { date: at(18), amount: -900, label: "fornecedor", kind: "projetado" },
        { date: at(20), amount: 1000, label: "a receber", kind: "projetado" },
      ],
      range,
      500,
      new Date(2026, 11, 10),
    );
    expect(days).toHaveLength(31);
    expect(days[1].balance).toBe(700);
    const neg = firstNegativeDay(days)!;
    expect(new Date(neg.date).getDate()).toBe(18);
    expect(neg.balance).toBe(-200);
    expect(days.at(-1)!.balance).toBe(800);
  });
});

/* ───────────── Backup ───────────── */
const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), dump: () => Object.fromEntries(m) };
};

describe("backup", () => {
  const store = mem({ "evo-data": JSON.stringify({ state: { customers: [{ id: "c1" }, { id: "c2" }], products: [{ id: "p1" }] } }), "evo-auth": JSON.stringify({ secret: 1 }), outro: "x" });
  it("coleta só os dados da Evo, sem a sessão", () => {
    const d = collectStores(store);
    expect(Object.keys(d.stores)).toEqual(["evo-data"]);
  });
  it("criptografa com senha, recusa senha errada e restaura com prévia", async () => {
    const file = await encryptBackup(collectStores(store), "Dono@123");
    expect(file.encrypted).toBe(true);
    expect(file.payload).not.toContain("customers");
    const parsed = parseBackupFile(JSON.stringify(file));
    await expect(openBackup(parsed, "errada")).rejects.toBeInstanceOf(BackupError);
    const data = await openBackup(parsed, "Dono@123");
    expect(summarizeBackup(data).find((s) => s.label === "Clientes")?.count).toBe(2);
    const target = mem();
    restoreStores(data, target);
    expect(JSON.parse(target.getItem("evo-data")!).state.products).toHaveLength(1);
  });
  it("valida o arquivo: rejeita JSON qualquer e chaves estranhas", async () => {
    expect(() => parseBackupFile("{}")).toThrow(BackupError);
    expect(() => parseBackupFile("não é json")).toThrow(BackupError);
    const bad = plainBackup({ stores: { "malicioso": "{}" } });
    await expect(openBackup(bad)).rejects.toBeInstanceOf(BackupError);
  });
});

/* ───────────── Suporte, marca e lembretes ───────────── */
describe("horário comercial (SLA de 2h úteis)", () => {
  it("chamado aberto sexta 17h vence segunda 10h", () => {
    const fri = new Date(2026, 11, 4, 17, 0);
    const due = addBusinessHours(fri, 2);
    expect(due.getDay()).toBe(1);
    expect(due.getHours()).toBe(10);
    expect(businessMinutesLeft(fri, due)).toBe(120);
  });
});

describe("marca com contraste AA", () => {
  it("cor de tom médio (ilegível com branco e com escuro) é ajustada até 4.5:1", () => {
    expect(accessibleBrand("#FFE066").adjusted).toBe(false); // amarelo já passa com texto escuro
    const c = accessibleBrand("#777777");
    expect(c.adjusted).toBe(true);
    expect(c.ratio).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.brand, c.contrastText)).toBeGreaterThanOrEqual(4.5);
  });
  it("índigo da Evo já passa", () => {
    expect(accessibleBrand("#363B6C").adjusted).toBe(false);
  });
});

describe("lembretes", () => {
  it("preenche as variáveis e agenda antes, no dia e depois", () => {
    expect(fillTemplate("Oi {cliente}, {valor} vence {vencimento}: {link}", { cliente: "Ana", valor: "R$ 10,00", vencimento: "10/12", link: "x" })).toBe("Oi Ana, R$ 10,00 vence 10/12: x");
    const s = reminderSchedule(new Date(2026, 11, 10, 12).toISOString(), DEFAULT_RULES);
    expect(s.map((x) => x.kind)).toEqual(["antes", "no-dia", "depois"]);
    expect(s[0].at.getDate()).toBe(10 - DEFAULT_RULES.daysBefore);
    expect(s[0].at.getHours()).toBe(9);
  });
});
