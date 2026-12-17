import { NextResponse } from "next/server";

export const ok = <T>(dados: T, status = 200) => NextResponse.json(dados, { status });
export const erro = (mensagem: string, status = 400) => NextResponse.json({ erro: mensagem }, { status });

export function baseUrl(req: Request): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
}
