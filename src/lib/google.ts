/**
 * Login com Google (OpenID Connect, fluxo "authorization code" com PKCE).
 * Pede só openid, e-mail e perfil (nome e foto): não precisa de verificação do Google.
 */
import crypto from "node:crypto";
import { origemDaRequisicao } from "./api";

export const COOKIE_OAUTH = "radar_oauth";
const AUTORIZAR = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const EMISSORES = new Set(["https://accounts.google.com", "accounts.google.com"]);

export interface EstadoOAuth {
  state: string;
  verifier: string;
  nonce: string;
  voltar: string;
}

export function googleConfigurado() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export const urlRetorno = (req: Request) => `${origemDaRequisicao(req)}/api/auth/google/callback`;
export const conexaoSegura = (req: Request) => (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")) === "https";

const aleatorio = () => crypto.randomBytes(32).toString("base64url");

export function inicioLogin(req: Request, voltar: string): { url: string; estado: EstadoOAuth } {
  const estado: EstadoOAuth = { state: aleatorio(), verifier: aleatorio(), nonce: aleatorio(), voltar };
  const desafio = crypto.createHash("sha256").update(estado.verifier).digest("base64url");
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: urlRetorno(req),
    response_type: "code",
    scope: "openid email profile",
    state: estado.state,
    nonce: estado.nonce,
    code_challenge: desafio,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `${AUTORIZAR}?${p}`, estado };
}

const iguais = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface PerfilGoogle {
  sub: string;
  email: string;
  nome: string | null;
  foto: string | null;
}

/** Troca o código pelo id_token e confere emissor, destinatário, validade, nonce e e-mail verificado. */
export async function concluirLogin(req: Request, code: string, state: string, estado: EstadoOAuth): Promise<PerfilGoogle> {
  if (!iguais(state, estado.state)) throw new Error("A sessão de login expirou ou foi aberta em outra aba. Tente de novo.");
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: urlRetorno(req),
      grant_type: "authorization_code",
      code_verifier: estado.verifier,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const dados = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string; error_description?: string };
  if (!res.ok || !dados.id_token) throw new Error(`O Google recusou o login (${dados.error_description || dados.error || res.status}).`);

  // O id_token veio direto do Google por HTTPS (não pelo navegador): pela especificação do OpenID,
  // a conexão TLS já garante a origem; conferimos o conteúdo.
  const partes = dados.id_token.split(".");
  const c = JSON.parse(Buffer.from(partes[1] ?? "", "base64url").toString("utf8")) as {
    iss?: string;
    aud?: string;
    exp?: number;
    nonce?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!c.iss || !EMISSORES.has(c.iss)) throw new Error("Resposta do Google com emissor inválido.");
  if (c.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("Resposta do Google para outro aplicativo.");
  if (!c.exp || c.exp * 1000 < Date.now()) throw new Error("O login expirou. Tente de novo.");
  if (!c.nonce || !iguais(c.nonce, estado.nonce)) throw new Error("A sessão de login não confere. Tente de novo.");
  if (!c.sub || !c.email) throw new Error("O Google não informou o e-mail da conta.");
  if (c.email_verified !== true) throw new Error("O e-mail desta conta Google ainda não foi verificado.");
  return { sub: c.sub, email: c.email.toLowerCase(), nome: c.name ?? null, foto: c.picture ?? null };
}
