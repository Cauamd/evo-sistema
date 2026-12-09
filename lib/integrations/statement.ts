/**
 * Importação de extrato bancário (OFX/CSV). Deluxe ("conciliacao").
 * O parser roda de verdade no navegador (lib/domain/statement.ts).
 *
 * PONTO DE TROCA: para puxar o extrato direto do banco (Open Finance), implemente
 * StatementImporter no back-end e registre com setStatementImporter().
 */
import { parseCSV, parseOFX, mapCSV, type CSVMapping, type StatementLine } from "../domain/statement";

export type { StatementLine };

export interface StatementImporter {
  readonly formats: string[];
  parse(file: string, format: "ofx" | "csv", mapping?: CSVMapping): Promise<StatementLine[]>;
}

export class BrowserStatementImporter implements StatementImporter {
  readonly formats = ["ofx", "csv"];
  async parse(file: string, format: "ofx" | "csv", mapping?: CSVMapping) {
    if (format === "ofx") return parseOFX(file);
    const table = parseCSV(file);
    if (!mapping) throw new Error("Escolha quais colunas são data, descrição e valor.");
    return mapCSV(table, mapping);
  }
}

let importer: StatementImporter = new BrowserStatementImporter();
export const getStatementImporter = () => importer;
export const setStatementImporter = (i: StatementImporter) => {
  importer = i;
};
