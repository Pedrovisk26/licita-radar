/**
 * Ponto único de acesso à IA. O provedor é escolhido por IA_PROVEDOR no .env.local
 * ("gemini" ou "claude"). Sem essa linha, usa o primeiro que tiver credencial
 * (Gemini, depois Claude).
 */
import { parseData } from "../text";
import type { DocumentoEmpresa, Empresa, ItemQualificacao, Licitacao } from "../types";
import { claude } from "./claude";
import { aplicarQualificacao, type Exigencia, type ProvedorIA, type ResultadoAnalise } from "./comum";
import type { ParteDocumento } from "./extract";
import { gemini } from "./gemini";

export { ErroIA, qualificarPorCategoria } from "./comum";

export function provedorAtual(): ProvedorIA {
  const escolhido = process.env.IA_PROVEDOR?.trim().toLowerCase();
  if (escolhido === "claude" || escolhido === "anthropic") return claude;
  if (escolhido === "gemini" || escolhido === "google") return gemini;
  if (gemini.configurado()) return gemini;
  if (claude.configurado()) return claude;
  return gemini;
}

export interface StatusIA {
  provedor: string;
  modelo: string;
  configurada: boolean;
  comoConfigurar: string;
}

export function statusIA(): StatusIA {
  const p = provedorAtual();
  return { provedor: p.nome, modelo: p.modelo, configurada: p.configurado(), comoConfigurar: p.comoConfigurar };
}

export function credencialConfigurada(): boolean {
  return provedorAtual().configurado();
}

export function analisarEdital(licitacao: Licitacao, partes: ParteDocumento[], empresa: Empresa): Promise<ResultadoAnalise> {
  return provedorAtual().analisar(licitacao, partes, empresa);
}

export async function qualificarComIA(exigencias: Exigencia[], docs: DocumentoEmpresa[], licitacao: Licitacao): Promise<ItemQualificacao[]> {
  const r = await provedorAtual().qualificar(exigencias, docs, licitacao);
  return aplicarQualificacao(r, exigencias, docs, parseData(licitacao.dataEncerramentoPropostas));
}
