/** Importação de extrato bancário para conciliação (OFX/CSV). Deluxe. */
export interface StatementLine {
  date: string;
  description: string;
  /** Positivo = entrada, negativo = saída */
  amount: number;
}

export interface StatementImporter {
  readonly formats: string[];
  parse(file: string, format: "ofx" | "csv"): Promise<StatementLine[]>;
}

/** MOCK: lê só CSV simples "data;descrição;valor". OFX fica para o importador real. */
export class MockStatementImporter implements StatementImporter {
  readonly formats = ["csv"];
  async parse(file: string, format: "ofx" | "csv") {
    if (format !== "csv") throw new Error("OFX ainda não suportado nesta versão.");
    return file
      .split(/\r?\n/)
      .map((l) => l.split(";"))
      .filter((c) => c.length >= 3 && !Number.isNaN(Number(c[2].replace(",", "."))))
      .map(([date, description, amount]) => ({ date, description, amount: Number(amount.replace(",", ".")) }));
  }
}

let importer: StatementImporter = new MockStatementImporter();
export const getStatementImporter = () => importer;
export const setStatementImporter = (i: StatementImporter) => {
  importer = i;
};
