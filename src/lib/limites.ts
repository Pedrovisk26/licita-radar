/**
 * Limites do plano grátis (o administrador não tem limite).
 * Os números podem mudar pelas variáveis de ambiente, sem mexer no código.
 */
import { getDb } from "./db";
import type { Usuario } from "./sessao";

/** Usos de IA por mês (análise de edital + qualificação com IA). */
export const LIMITE_IA_MENSAL = Number(process.env.IA_LIMITE_MENSAL) || 5;
/** Perfis ativos por usuário (cada um roda uma vez por dia no agendador). */
export const LIMITE_PERFIS_ATIVOS = Number(process.env.PERFIS_LIMITE_ATIVOS) || 5;
/** Documentos da empresa por usuário, e espaço total dos arquivos anexados. */
export const LIMITE_DOCUMENTOS = Number(process.env.DOCUMENTOS_LIMITE) || 40;
export const LIMITE_ARQUIVOS_MB = Number(process.env.DOCUMENTOS_LIMITE_MB) || 25;

export class ErroLimite extends Error {}

/** Começo do mês corrente no horário de Brasília (UTC-3), em ISO. */
function inicioDoMes(): { inicio: string; proximo: string } {
  const br = new Date(Date.now() - 3 * 3_600_000);
  const a = br.getUTCFullYear();
  const m = br.getUTCMonth();
  return { inicio: new Date(Date.UTC(a, m, 1, 3)).toISOString(), proximo: new Date(Date.UTC(a, m + 1, 1, 3)).toISOString() };
}

export interface UsoIa {
  usados: number;
  limite: number;
  ilimitado: boolean;
  /** Quando o contador zera (1º dia do mês seguinte). */
  renovaEm: string;
}

export async function usoIa(u: Usuario): Promise<UsoIa> {
  const { inicio, proximo } = inicioDoMes();
  const r = await (await getDb()).prepare("SELECT COUNT(*) AS n FROM uso_ia WHERE usuario_id = ? AND criado_em >= ?").get<{ n: number }>(u.id, inicio);
  return { usados: Number(r?.n ?? 0), limite: LIMITE_IA_MENSAL, ilimitado: u.admin, renovaEm: proximo };
}

const dataBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/**
 * Reserva um uso de IA antes de chamar o modelo (ErroLimite se acabou).
 * Devolve `devolver()`, para estornar o uso se a IA falhar.
 */
export async function reservarIa(u: Usuario, tipo: "analise" | "qualificacao"): Promise<() => Promise<void>> {
  const uso = await usoIa(u);
  if (!uso.ilimitado && uso.usados >= uso.limite) {
    throw new ErroLimite(`Você atingiu o limite de ${uso.limite} usos de IA deste mês (análises de edital e qualificações com IA). O limite renova em ${dataBR(uso.renovaEm)}.`);
  }
  const db = await getDb();
  const r = await db.prepare("INSERT INTO uso_ia (usuario_id, tipo, criado_em) VALUES (?,?,?) RETURNING id").get<{ id: number }>(u.id, tipo, new Date().toISOString());
  return async () => {
    await db.prepare("DELETE FROM uso_ia WHERE id = ?").run(r!.id).catch(() => {});
  };
}
