/**
 * Login com Google e sessões.
 * O cookie guarda um token aleatório; no banco fica só o hash dele (tabela sessoes), com validade.
 * `usuarioAtual()` é memorizado por requisição (cache do React): várias chamadas, uma consulta.
 */
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";

export const COOKIE_SESSAO = "radar_sessao";
const VALIDADE_DIAS = 30;
const DIA = 86_400_000;

export interface Usuario {
  id: number;
  email: string;
  nome: string;
  foto: string | null;
  admin: boolean;
}

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const agora = () => new Date().toISOString();

export const usuarioAtual = cache(async (): Promise<Usuario | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token || token.length < 32) return null;
  const db = await getDb();
  const r = await db
    .prepare(
      `SELECT u.id, u.email, u.nome, u.foto, u.admin, u.ultimo_acesso FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = ? AND s.expira_em > ?`,
    )
    .get<{ id: number; email: string; nome: string | null; foto: string | null; admin: boolean; ultimo_acesso: string | null }>(hash(token), agora());
  if (!r) return null;
  // Último acesso: grava no máximo uma vez por hora.
  if (!r.ultimo_acesso || Date.now() - new Date(r.ultimo_acesso).getTime() > 3_600_000) {
    await db.prepare("UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?").run(agora(), r.id).catch(() => {});
  }
  return { id: Number(r.id), email: r.email, nome: r.nome || r.email.split("@")[0], foto: r.foto, admin: Boolean(r.admin) };
});

/** Para páginas: sem login, volta para a página inicial (que tem o botão de entrar). */
export async function exigirUsuario(): Promise<Usuario> {
  const u = await usuarioAtual();
  if (!u) redirect("/");
  return u;
}

/** Cria (ou atualiza) o usuário que entrou pelo Google e devolve o id. */
export async function registrarUsuarioGoogle(p: { sub: string; email: string; nome: string | null; foto: string | null }): Promise<number> {
  const r = await (await getDb())
    .prepare(
      `INSERT INTO usuarios (google_sub, email, nome, foto, criado_em, ultimo_acesso) VALUES (?,?,?,?,?,?)
       ON CONFLICT (google_sub) DO UPDATE SET email = excluded.email, nome = excluded.nome, foto = excluded.foto, ultimo_acesso = excluded.ultimo_acesso
       RETURNING id`,
    )
    .get<{ id: number }>(p.sub, p.email, p.nome, p.foto, agora(), agora());
  return Number(r!.id);
}

/** Abre uma sessão e grava o cookie (só em Route Handlers / Server Actions). */
export async function abrirSessao(usuarioId: number, seguro: boolean) {
  const token = crypto.randomBytes(32).toString("base64url");
  const db = await getDb();
  await db.prepare("INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em) VALUES (?,?,?,?)").run(hash(token), usuarioId, agora(), new Date(Date.now() + VALIDADE_DIAS * DIA).toISOString());
  // Limpa sessões vencidas de vez em quando.
  if (Math.random() < 0.05) await db.prepare("DELETE FROM sessoes WHERE expira_em < ?").run(agora()).catch(() => {});
  (await cookies()).set(COOKIE_SESSAO, token, { httpOnly: true, sameSite: "lax", secure: seguro, path: "/", maxAge: VALIDADE_DIAS * 86_400 });
}

export async function encerrarSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await (await getDb()).prepare("DELETE FROM sessoes WHERE token_hash = ?").run(hash(token)).catch(() => {});
  jar.delete(COOKIE_SESSAO);
}

/** Endereço interno seguro para voltar depois do login (nunca outro site). */
export function destinoSeguro(v: string | null | undefined, padrao = "/painel"): string {
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || v.startsWith("/api/")) return padrao;
  return v;
}
