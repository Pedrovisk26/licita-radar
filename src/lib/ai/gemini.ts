/**
 * Provedor Gemini API (Google), pela API Interactions do SDK @google/genai.
 * Credencial: GEMINI_API_KEY no .env.local (chave criada no Google AI Studio).
 */
import { GoogleGenAI, type GoogleGenAIInteraction, type Interactions } from "@google/genai";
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

const MODELO = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
/** Usado quando o modelo principal está sobrecarregado ou sem cota. "nenhum" desliga. */
const RESERVA = process.env.GEMINI_MODEL_RESERVA?.trim() || "gemini-3.8-flash";
const MODELOS = [MODELO, ...(RESERVA && RESERVA !== "nenhum" && RESERVA !== MODELO ? [RESERVA] : [])];
type Nivel = "low" | "medium" | "high" | "xhigh";
const RACIOCINIO_ANALISE = (process.env.GEMINI_THINKING as Nivel | undefined) || "high";
const TEMPO_LIMITE_MS = 15 * 60_000;
/** Erros em que vale tentar o modelo reserva: sem cota (429) ou servidor sobrecarregado (5xx). */
const ERROS_TROCA_MODELO = [429, 500, 502, 503, 504];

/** Teto de saída (inclui o raciocínio). gemini-4-carbon/argon aceitam no máximo 32.768. */
function maxSaida(modelo: string, desejado: number) {
  return /carbon|argon/.test(modelo) ? Math.min(desejado, 32_000) : desejado;
}

/** "xhigh" só existe no gemini-4-neon e no gemini-4-hydrogen. */
function nivelPara(modelo: string, nivel: Nivel): Nivel {
  return nivel === "xhigh" && !/gemini-4-(neon|hydrogen)/.test(modelo) ? "high" : nivel;
}

function chave(): string | undefined {
  return process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || undefined;
}

let cliente: GoogleGenAI | null = null;
let chaveDoCliente: string | undefined;
function getCliente(): GoogleGenAI {
  const k = chave();
  if (!k) throw new ErroIA("Gemini sem chave. Ponha GEMINI_API_KEY=… no arquivo .env.local (veja .env.example) e reinicie o servidor.");
  if (!cliente || chaveDoCliente !== k) {
    cliente = new GoogleGenAI({ apiKey: k });
    chaveDoCliente = k;
  }
  return cliente;
}

function traduzirErro(e: unknown, modelo: string): ErroIA {
  if (e instanceof ErroIA) return e;
  const status = (e as { status?: number })?.status;
  const msg = (e as Error)?.message || String(e);
  if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key/i.test(msg))) {
    return new ErroIA("Chave do Gemini inválida ou sem permissão. Confira GEMINI_API_KEY no arquivo .env.local e reinicie o servidor.");
  }
  if (status === 404) return new ErroIA(`O modelo "${modelo}" não foi encontrado no Gemini. Confira GEMINI_MODEL no arquivo .env.local.`);
  if (status === 429) {
    return new ErroIA("Limite de uso do Gemini atingido (no plano gratuito o limite por minuto e por dia é baixo). Aguarde alguns minutos e tente de novo.");
  }
  if (status === 400) return new ErroIA(`O Gemini recusou a requisição: ${msg}`);
  if (status && status >= 500) return new ErroIA(`O Gemini está sobrecarregado ou instável no momento (erro ${status}). Tente de novo em alguns minutos.`);
  if (/fetch failed|ECONN|ENOTFOUND|ETIMEDOUT|network|socket/i.test(msg)) return new ErroIA("Sem conexão com o Gemini. Verifique a internet.");
  if (/timed? ?out|Continuation/i.test(msg)) return new ErroIA("A análise demorou demais e foi interrompida. Tente com menos arquivos.");
  return new ErroIA(`Erro do Gemini: ${msg}`);
}

/** Confere o fim da geração e devolve o texto. */
function textoResposta(r: GoogleGenAIInteraction): string {
  if (r.status === "incomplete") throw new ErroIA("A resposta da IA ficou longa demais e foi cortada. Tente analisar menos arquivos por vez.");
  if (r.status !== "completed") {
    const detalhe = r.errors?.map((x) => x.message).filter(Boolean).join("; ");
    throw new ErroIA(`O Gemini não concluiu a resposta (situação: ${r.status})${detalhe ? `: ${detalhe}` : ""}.`);
  }
  const texto = r.output_text?.trim();
  if (!texto) throw new ErroIA("O Gemini não devolveu resposta (o conteúdo pode ter sido bloqueado pelos filtros dele). Tente com outros arquivos.");
  return texto;
}

async function gerar(params: {
  sistema: string;
  entrada: Interactions.Content[];
  schema: Record<string, unknown>;
  raciocinio: Nivel;
  maxTokens: number;
}): Promise<{ r: GoogleGenAIInteraction; modelo: string; avisos: string[] }> {
  const avisos: string[] = [];
  const inicio = Date.now();
  for (let i = 0; i < MODELOS.length; i++) {
    const modelo = MODELOS[i];
    const ultimo = i === MODELOS.length - 1;
    try {
      const r = await getCliente().interactions.create(
        {
          model: modelo,
          system_instruction: params.sistema,
          input: params.entrada,
          response_format: { type: "text", mime_type: "application/json", schema: params.schema },
          generation_config: { thinking_level: nivelPara(modelo, params.raciocinio), max_output_tokens: maxSaida(modelo, params.maxTokens) },
          // Não guardar o pedido e a resposta nos servidores do Google
          store: false,
        },
        {
          timeout_ms: Math.max(60_000, TEMPO_LIMITE_MS - (Date.now() - inicio)),
          // Com modelo reserva disponível, insiste pouco no principal antes de trocar
          retries: ultimo
            ? undefined
            : { strategy: "attempt-count-backoff", maxRetries: 2, backoff: { initialInterval: 2000, maxInterval: 8000, exponent: 2, maxElapsedTime: 20_000 }, retryConnectionErrors: true },
        },
      );
      return { r, modelo, avisos };
    } catch (e) {
      const status = (e as { status?: number })?.status;
      if (!ultimo && status && ERROS_TROCA_MODELO.includes(status)) {
        avisos.push(
          `O modelo ${modelo} estava ${status === 429 ? "sem cota disponível" : "sobrecarregado"}; esta análise foi feita com o modelo reserva ${MODELOS[i + 1]}.`,
        );
        continue;
      }
      throw traduzirErro(e, modelo);
    }
  }
  throw new ErroIA("Nenhum modelo do Gemini disponível.");
}

export const gemini: ProvedorIA = {
  id: "gemini",
  nome: "Gemini (Google)",
  modelo: MODELO,
  configurado: () => Boolean(chave()),
  comoConfigurar: "ponha GEMINI_API_KEY=… (chave do Google AI Studio) no arquivo .env.local",

  async analisar(licitacao, partes, empresa) {
    const avisos: string[] = [];
    const docs = prepararDocumentos(partes, avisos);
    if (!docs.length) throw new ErroIA("Nenhum conteúdo legível nos arquivos selecionados.");
    const entrada: Interactions.Content[] = [];
    for (const d of docs) {
      if (d.tipo === "pdf") {
        entrada.push({ type: "text", text: `Documento a seguir (PDF): ${d.nome}` });
        entrada.push({ type: "document", data: d.base64, mime_type: "application/pdf" });
      } else {
        entrada.push({ type: "text", text: d.texto });
      }
    }
    entrada.push({ type: "text", text: instrucaoAnalise(licitacao, empresa) });

    const g = await gerar({ sistema: SISTEMA_ANALISE, entrada, schema: SCHEMA_ANALISE, raciocinio: RACIOCINIO_ANALISE, maxTokens: 60_000 });
    const resultado = lerJson<AnaliseEdital>(textoResposta(g.r), "um relatório");
    const u = g.r.usage;
    return {
      resultado,
      avisos: [...avisos, ...g.avisos],
      tokensEntrada: u?.total_input_tokens ?? 0,
      tokensSaida: (u?.total_output_tokens ?? 0) + (u?.total_thought_tokens ?? 0),
      modelo: g.r.model ?? g.modelo,
    };
  },

  async qualificar(exigencias, docs, licitacao) {
    const { r } = await gerar({
      sistema: SISTEMA_QUALIFICACAO,
      entrada: [{ type: "text", text: entradaQualificacao(exigencias, docs, licitacao) }],
      schema: SCHEMA_QUALIFICACAO,
      raciocinio: "low",
      maxTokens: 32_000,
    });
    return lerJson<RespostaQualificacao>(textoResposta(r), "a qualificação");
  },
};
