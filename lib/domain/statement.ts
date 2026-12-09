/** Extrato bancário: leitura de OFX e CSV, hash de linha e sugestão de conciliação. */

export interface StatementLine {
  /** ISO (meio-dia local, para não pular de dia com fuso) */
  date: string;
  description: string;
  /** Positivo = entrada, negativo = saída */
  amount: number;
  /** Id da transação no banco (OFX FITID), quando existe */
  bankId?: string;
}

const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString();

/* ───────────── Valores e datas em formato brasileiro ou internacional ───────────── */

/** "1.234,56" · "-1234.56" · "R$ 10,00" · "(50,00)" → número */
export function parseAmount(raw: string): number {
  let s = raw.trim().replace(/[R$\s]/g, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith("-")) {
    neg = true;
    s = s.slice(0, -1);
  }
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  if (!Number.isFinite(n) || s === "") return NaN;
  return Math.round((neg ? -n : n) * 100) / 100;
}

/** "31/12/2026" · "31-12-26" · "2026-12-31" · "20261231" → ISO */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return noon(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return noon(y, +m[2], +m[1]);
  }
  return null;
}

/* ───────────── OFX (SGML ou XML) ───────────── */

export function parseOFX(text: string): StatementLine[] {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const tag = (b: string, name: string) => b.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() ?? "";
  const out: StatementLine[] = [];
  for (const raw of blocks) {
    const b = raw.split(/<\/STMTTRN>/i)[0];
    const date = parseDate(tag(b, "DTPOSTED"));
    const amount = parseAmount(tag(b, "TRNAMT"));
    if (!date || Number.isNaN(amount)) continue;
    const description = [tag(b, "MEMO"), tag(b, "NAME")].filter(Boolean).join(" · ") || tag(b, "TRNTYPE") || "Lançamento";
    out.push({ date, amount, description, bankId: tag(b, "FITID") || undefined });
  }
  if (!out.length) throw new Error("Não achei lançamentos nesse OFX. Confira se é o extrato da conta (e não da fatura).");
  return out;
}

/* ───────────── CSV ───────────── */

export interface CSVTable {
  header: string[];
  rows: string[][];
  delimiter: string;
}

export function detectDelimiter(line: string) {
  const counts = [";", ",", "\t", "|"].map((d) => [d, line.split(d).length - 1] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ";";
}

/** CSV com aspas, separador detectado sozinho (; , tab |) */
export function parseCSV(text: string): CSVTable {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((x) => x)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((x) => x)) rows.push(row);
  if (!rows.length) throw new Error("O arquivo está vazio.");
  const [header, ...body] = rows;
  return { header, rows: body, delimiter };
}

export interface CSVMapping {
  date: number;
  description: number;
  amount: number;
}

/** Adivinha as colunas pelo nome do cabeçalho (a pessoa confere na tela de mapear) */
export function guessMapping(header: string[]): Partial<CSVMapping> {
  const find = (re: RegExp) => {
    const i = header.findIndex((h) => re.test(h.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()));
    return i >= 0 ? i : undefined;
  };
  return { date: find(/data|date|dt/), description: find(/descri|histor|memo|lancamento|detalhe/), amount: find(/valor|amount|quantia|montante/) };
}

export function mapCSV(t: CSVTable, m: CSVMapping): StatementLine[] {
  const out: StatementLine[] = [];
  for (const r of t.rows) {
    const date = parseDate(r[m.date] ?? "");
    const amount = parseAmount(r[m.amount] ?? "");
    if (!date || Number.isNaN(amount)) continue;
    out.push({ date, amount, description: (r[m.description] ?? "").trim() || "Lançamento" });
  }
  if (!out.length) throw new Error("Nenhuma linha com data e valor válidos. Confira o mapeamento das colunas.");
  return out;
}

/* ───────────── Duplicidade ───────────── */

/** Hash estável da linha (FNV-1a): reimportar o mesmo arquivo não duplica nada */
export function lineHash(l: StatementLine) {
  const key = l.bankId ? `id:${l.bankId}` : `${l.date.slice(0, 10)}|${l.amount.toFixed(2)}|${l.description.trim().toLowerCase().replace(/\s+/g, " ")}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `ln_${(h >>> 0).toString(36)}`;
}

/* ───────────── Sugestão de par ───────────── */

export interface Candidate {
  id: string;
  kind: "venda" | "compra" | "cobranca" | "pagamento-equipe" | "despesa";
  label: string;
  date: string;
  /** Mesmo sinal do extrato: + entrada, − saída */
  amount: number;
}

export interface MatchSuggestion {
  candidate: Candidate;
  /** 0 a 1 */
  confidence: number;
  reasons: string[];
}

const words = (s: string) =>
  new Set(
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3),
  );

/**
 * Pontua cada candidato: valor (o que mais pesa), data próxima e palavras em comum.
 * Valor diferente em mais de 1 centavo nunca vira sugestão.
 */
export function scoreMatch(line: StatementLine, c: Candidate): MatchSuggestion | null {
  if (Math.abs(line.amount - c.amount) > 0.01) return null;
  const reasons = ["Mesmo valor"];
  let score = 0.6;
  const days = Math.abs(new Date(line.date).getTime() - new Date(c.date).getTime()) / 86400000;
  if (days <= 0.5) {
    score += 0.25;
    reasons.push("Mesmo dia");
  } else if (days <= 3) {
    score += 0.18;
    reasons.push(`${Math.round(days)} dia(s) de diferença`);
  } else if (days <= 10) score += 0.06;
  else score -= 0.2;
  const a = words(line.description);
  const common = [...words(c.label)].filter((w) => a.has(w));
  if (common.length) {
    score += Math.min(0.15, common.length * 0.07);
    reasons.push(`Descrição parecida (${common.slice(0, 2).join(", ")})`);
  }
  return { candidate: c, confidence: Math.max(0, Math.min(1, Math.round(score * 100) / 100)), reasons };
}

/** Melhores sugestões para a linha, sem repetir candidatos já usados */
export function suggestFor(line: StatementLine, candidates: Candidate[], used: Set<string> = new Set(), limit = 3): MatchSuggestion[] {
  return candidates
    .filter((c) => !used.has(c.id))
    .map((c) => scoreMatch(line, c))
    .filter((x): x is MatchSuggestion => !!x && x.confidence >= 0.5)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);
}

export const confidenceLabel = (c: number) => (c >= 0.85 ? "Alta" : c >= 0.7 ? "Média" : "Baixa");
