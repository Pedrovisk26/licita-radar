import { NextResponse } from "next/server";

export const ok = <T>(dados: T, status = 200) => NextResponse.json(dados, { status });
export const erro = (mensagem: string, status = 400) => NextResponse.json({ erro: mensagem }, { status });

export function baseUrl(req: Request): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  return origemDaRequisicao(req);
}

/** Endereço em que o usuário está agora (o login com Google precisa voltar para o mesmo, por causa do cookie). */
export function origemDaRequisicao(req: Request): string {
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Rota que exige login, sem sessão válida. */
export const semLogin = () => erro("Entre com sua conta para continuar.", 401);
