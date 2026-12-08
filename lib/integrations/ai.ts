/** Assistente de IA (futuro). Nenhuma chamada a modelo é feita nesta versão. */
export interface AIProvider {
  readonly name: string;
  suggest(prompt: string): Promise<string>;
}

/** MOCK: devolve texto fixo, sem rede. */
export class MockAIProvider implements AIProvider {
  readonly name = "Assistente simulado";
  async suggest() {
    return "Sugestões inteligentes chegam numa próxima versão.";
  }
}

let ai: AIProvider = new MockAIProvider();
export const getAIProvider = () => ai;
export const setAIProvider = (p: AIProvider) => {
  ai = p;
};
