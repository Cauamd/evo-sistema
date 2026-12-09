import { describe, expect, it, beforeEach } from "vitest";
import { hashPassword, verifyPassword, PBKDF2_ITERATIONS } from "@/lib/auth/password";
import { exportColumns, presetFor, stripCost } from "@/lib/permissions";
import { AccessError, normUser, teamApi, useTeam } from "@/lib/store/team";
import { applyBrandTokens, brandTokens, BRAND_VAR_KEYS } from "@/lib/brandTokens";
import { EVO_BRAND } from "@/lib/store/brand";
import { contrast } from "@/lib/color";

describe("verifyPassword (lib/auth/password)", () => {
  it("aceita a senha certa e recusa a errada", async () => {
    const h = await hashPassword("Equipe@2026", undefined, 1000);
    expect(await verifyPassword("Equipe@2026", h)).toBe(true);
    expect(await verifyPassword("equipe@2026", h)).toBe(false);
    expect(await verifyPassword("Equipe@2026 ", h)).toBe(false); // senha não é alterada (sem trim)
  });

  it("depende de salt e iterações guardados junto do hash", async () => {
    const h = await hashPassword("Senha123!", "00112233445566778899aabbccddeeff", 1000);
    expect(await verifyPassword("Senha123!", { ...h, iterations: 1001 })).toBe(false);
    expect(await verifyPassword("Senha123!", { ...h, salt: "ffeeddccbbaa99887766554433221100" })).toBe(false);
    expect(await verifyPassword("Senha123!", { ...h, hash: "" })).toBe(false);
  });

  it("fallback JS (@noble) gera o mesmo hash que o Web Crypto", async () => {
    const salt = "0a0b0c0d0e0f10111213141516171819";
    const web = await hashPassword("Troca#Rapida9", salt, 2000);
    const js = await hashPassword("Troca#Rapida9", salt, 2000, { forceJs: true });
    expect(js.hash).toBe(web.hash);
    expect(await verifyPassword("Troca#Rapida9", web, { forceJs: true })).toBe(true);
  });

  it("usa 120 mil iterações por padrão e hash hex de 32 bytes", async () => {
    const h = await hashPassword("abc12345");
    expect(h.iterations).toBe(PBKDF2_ITERATIONS);
    expect(h.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(h.salt).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("login de funcionário: erros e bloqueio por tentativas", () => {
  beforeEach(() => {
    useTeam.setState({ employees: [], credentials: {}, sessions: [] });
  });

  const setup = async () => {
    const e = teamApi.createEmployee({ name: "Joana Sá", role: "Caixa", cpf: "", phone: "", pixKey: "", payType: "mensal", amount: 1500, commissionPct: 0, payDay: 5, active: true });
    await teamApi.setAccess(e.id, { username: "joana.sa", password: "Caixa#2026", profile: "caixa" });
    return e;
  };
  const code = async (p: Promise<unknown>) => {
    try {
      await p;
      return "ok";
    } catch (err) {
      return err instanceof AccessError ? err.code : "outro";
    }
  };

  it("sem nenhum acesso cadastrado avisa isso", async () => {
    expect(await code(teamApi.checkLogin("ana", "x"))).toBe("sem-funcionarios");
  });

  it("normaliza o usuário (espaços, maiúsculas e acentos)", async () => {
    await setup();
    expect(normUser("  JOANA.Sá ")).toBe("joana.sa");
    const r = await teamApi.checkLogin("  Joana.SÁ ", "Caixa#2026");
    expect(r.employee.name).toBe("Joana Sá");
  });

  it("usuário inexistente, senha errada, 5 erros bloqueiam e conta bloqueada pelo dono", async () => {
    const e = await setup();
    expect(await code(teamApi.checkLogin("ninguem", "x"))).toBe("usuario");
    for (let i = 0; i < 4; i++) expect(await code(teamApi.checkLogin("joana.sa", "errada"))).toBe("senha");
    expect(await code(teamApi.checkLogin("joana.sa", "errada"))).toBe("bloqueado");
    // bloqueado mesmo com a senha certa
    expect(await code(teamApi.checkLogin("joana.sa", "Caixa#2026"))).toBe("bloqueado");
    // 6 minutos depois libera
    const later = new Date(Date.now() + 6 * 60000);
    expect(await code(teamApi.checkLogin("joana.sa", "Caixa#2026", later))).toBe("ok");
    teamApi.setBlocked(e.id, true);
    expect(await code(teamApi.checkLogin("joana.sa", "Caixa#2026", later))).toBe("desativado");
  });

  it("guarda só o hash, nunca a senha", async () => {
    const e = await setup();
    const c = useTeam.getState().credentials[e.id];
    expect(JSON.stringify(c)).not.toContain("Caixa#2026");
    expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("sugere usuário livre pelo nome", async () => {
    await setup();
    expect(teamApi.suggestUsername("Joana Sá")).toBe("joana.sa2");
    expect(teamApi.suggestUsername("Ana Maria Souza")).toBe("ana.souza");
  });
});

describe("permissões ocultam lucro e custo", () => {
  it("vendedor e caixa não veem lucro por padrão; gerente vê", () => {
    expect(presetFor("vendedor").special.verLucro).toBe(false);
    expect(presetFor("caixa").special.verLucro).toBe(false);
    expect(presetFor("gerente").special.verLucro).toBe(true);
  });
  it("tira colunas e campos de custo sem permissão", () => {
    const cols = [{ key: "nome" }, { key: "custo", cost: true }, { key: "lucro", cost: true }];
    expect(exportColumns(presetFor("caixa"), cols).map((c) => c.key)).toEqual(["nome"]);
    expect(exportColumns(presetFor("gerente"), cols)).toHaveLength(3);
    expect(stripCost(presetFor("vendedor"), { nome: "Bolo", cost: 10, profit: 5 }, ["cost", "profit"])).toEqual({ nome: "Bolo" });
  });
});

describe("BrandProvider: tokens da marca viram variáveis CSS", () => {
  const fakeRoot = () => {
    const props = new Map<string, string>();
    return {
      props,
      el: { style: { setProperty: (k: string, v: string) => props.set(k, v), removeProperty: (k: string) => props.delete(k) }, dataset: {} as Record<string, string> } as unknown as HTMLElement,
    };
  };

  it("cor própria escreve --brand, --brand-contrast, --brand-soft, --brand-secondary e o tema", () => {
    const { el, props } = fakeRoot();
    applyBrandTokens(el, brandTokens({ ...EVO_BRAND, primary: "#1f7a4d", secondary: "#e0b341", theme: "escuro", corners: "reto", font: "serifa" }));
    expect(props.get("--brand")).toBe("#1f7a4d");
    expect(props.get("--brand-contrast")).toBe("#ffffff");
    expect(props.get("--brand-secondary")).toBe("#e0b341");
    expect(props.get("--brand-soft")).toMatch(/^#[0-9a-f]{6}$/);
    expect(props.get("--radius-ui")).toBe("4px");
    expect(props.get("--font-ui")).toContain("serif");
    expect(el.dataset.theme).toBe("escuro");
    expect(contrast(props.get("--brand-on-dark")!, "#12143a")).toBeGreaterThanOrEqual(4.5);
  });

  it("cor sem contraste AA é ajustada e o texto em cima passa de 4,5:1", () => {
    const { el, props } = fakeRoot();
    applyBrandTokens(el, brandTokens({ ...EVO_BRAND, primary: "#ffe066" }));
    expect(contrast(props.get("--brand")!, props.get("--brand-contrast")!)).toBeGreaterThanOrEqual(4.5);
  });

  it("Restaurar padrão Evo limpa as variáveis (volta aos valores do CSS)", () => {
    const { el, props } = fakeRoot();
    applyBrandTokens(el, brandTokens({ ...EVO_BRAND, primary: "#0e6ba8" }));
    expect(props.size).toBeGreaterThan(0);
    applyBrandTokens(el, brandTokens(EVO_BRAND));
    for (const k of BRAND_VAR_KEYS) expect(props.has(k)).toBe(false);
    expect(el.dataset.theme).toBe("evo");
  });
});
