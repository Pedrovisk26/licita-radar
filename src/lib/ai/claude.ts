/**
 * Provedor Claude API (Anthropic).
 * Credenciais: ANTHROPIC_API_KEY no .env.local, ou `ant auth login` neste computador.
 */
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import type { AnaliseEdital } from "../types";
import {
  ErroIA,
  SCHEMA_ANALISE,
  SCHEMA_QUALIFICACAO,
  SISTEMA_ANALISE,
  SISTEMA_QUALIFICACAO,
  entradaQualificacao,
  instrucaoAnalise,
  lerJson,
  prepararDocumentos,
  type ProvedorIA,
  type RespostaQualificacao,
} from "./comum";

const MODELO = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const ESFORCO_ANALISE = (process.env.CLAUDE_EFFORT as "low" | "medium" | "high" | "xhigh" | "max" | undefined) || "high";

let cliente: Anthropic | null = null;
function getCliente() {
  cliente ??= new Anthropic({ timeout: 15 * 60_000, maxRetries: 2 });
  return cliente;
}

/** Pasta onde `ant auth login` guarda o perfil (mesma regra do SDK). */
function pastaConfigAnthropic(): string | null {
  if (process.env.ANTHROPIC_CONFIG_DIR) return process.env.ANTHROPIC_CONFIG_DIR;
  if (process.platform === "win32") {
    const base = process.env.APPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, "AppData", "Roaming") : "");
    return base ? path.join(base, "Anthropic") : null;
  }
  const base = process.env.XDG_CONFIG_HOME || (process.env.HOME ? path.join(process.env.HOME, ".config") : "");
  return base ? path.join(base, "anthropic") : null;
}

function perfilAntConfigurado(): boolean {
  const pasta = pastaConfigAnthropic();
  if (!pasta) return false;
  let perfil = process.env.ANTHROPIC_PROFILE;
  if (!perfil) {
    try {
      perfil = fs.readFileSync(path.join(pasta, "active_config"), "utf8").trim() || "default";
    } catch {
      perfil = "default";
    }
  }
  return fs.existsSync(path.join(pasta, "configs", `${perfil}.json`)) || fs.existsSync(path.join(pasta, "credentials", `${perfil}.json`));
}

/** Há credencial: chave/token no ambiente (.env.local) ou login feito com `ant auth login`. */
function credencialConfigurada(): boolean {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return true;
  try {
    return perfilAntConfigurado();
  } catch {
    return false;
  }
}

function traduzirErro(e: unknown): ErroIA {
  if (e instanceof ErroIA) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return new ErroIA("Credencial da Claude API inválida ou sem permissão. Confira ANTHROPIC_API_KEY no arquivo .env.local (ou rode `ant auth login`).");
  }
  if (e instanceof Anthropic.RateLimitError) return new ErroIA("Limite de uso da Claude API atingido. Aguarde alguns minutos e tente de novo.");
  if (e instanceof Anthropic.BadRequestError) return new ErroIA(`A Claude API recusou a requisição: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError) return new ErroIA("Sem conexão com a Claude API. Verifique a internet.");
  if (e instanceof Anthropic.APIError) return new ErroIA(`Erro da Claude API (${e.status ?? "?"}): ${e.message}`);
  const msg = (e as Error)?.message || String(e);
  if (/auth|api key|credential/i.test(msg)) {
    return new ErroIA("Claude API sem credencial. Crie o arquivo .env.local com ANTHROPIC_API_KEY=... (veja .env.example) ou rode `ant auth login`, e reinicie o servidor.");
  }
  return new ErroIA(msg);
}

function textoResposta(msg: Anthropic.Beta.BetaMessage): string {
  if (msg.stop_reason === "refusal") throw new ErroIA("A IA recusou processar este conteúdo. Tente com outros arquivos.");
  if (msg.stop_reason === "max_tokens") throw new ErroIA("A resposta da IA ficou longa demais e foi cortada. Tente analisar menos arquivos por vez.");
  return msg.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

export const claude: ProvedorIA = {
  id: "claude",
  nome: "Claude (Anthropic)",
  modelo: MODELO,
  configurado: credencialConfigurada,
  comoConfigurar:
    "rode `ant auth login` no terminal do projeto (login pelo navegador numa conta do Claude Console) ou ponha ANTHROPIC_API_KEY=… no arquivo .env.local",

  async analisar(licitacao, partes, empresa) {
    const avisos: string[] = [];
    const docs = prepararDocumentos(partes, avisos);
    if (!docs.length) throw new ErroIA("Nenhum conteúdo legível nos arquivos selecionados.");
    const blocos: Anthropic.Beta.BetaContentBlockParam[] = docs.map((d) =>
      d.tipo === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: d.base64 }, title: d.nome }
        : { type: "text", text: d.texto },
    );
    try {
      const stream = getCliente().beta.messages.stream({
        model: MODELO,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: ESFORCO_ANALISE, format: { type: "json_schema", schema: SCHEMA_ANALISE } },
        system: SISTEMA_ANALISE,
        messages: [{ role: "user", content: [...blocos, { type: "text", text: instrucaoAnalise(licitacao, empresa) }] }],
      });
      const msg = await stream.finalMessage();
      return {
        resultado: lerJson<AnaliseEdital>(textoResposta(msg), "um relatório"),
        avisos,
        tokensEntrada: (msg.usage.input_tokens ?? 0) + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0),
        tokensSaida: msg.usage.output_tokens ?? 0,
        modelo: msg.model,
      };
    } catch (e) {
      throw traduzirErro(e);
    }
  },

  async qualificar(exigencias, docs, licitacao) {
    try {
      const stream = getCliente().beta.messages.stream({
        model: MODELO,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA_QUALIFICACAO } },
        system: SISTEMA_QUALIFICACAO,
        messages: [{ role: "user", content: entradaQualificacao(exigencias, docs, licitacao) }],
      });
      const msg = await stream.finalMessage();
      return lerJson<RespostaQualificacao>(textoResposta(msg), "a qualificação");
    } catch (e) {
      throw traduzirErro(e);
    }
  },
};
