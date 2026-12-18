import { NextResponse } from "next/server";
import { COOKIE_OAUTH, conexaoSegura, googleConfigurado, inicioLogin } from "@/lib/google";
import { destinoSeguro } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** "Entrar com Google": guarda state/verifier/nonce num cookie curto e manda para o Google. */
export async function GET(req: Request) {
  const base = new URL(req.url);
  if (!googleConfigurado()) {
    return NextResponse.redirect(new URL(`/?erro_login=${encodeURIComponent("O login com Google ainda não foi configurado.")}`, base));
  }
  const voltar = destinoSeguro(base.searchParams.get("voltar"));
  const { url, estado } = inicioLogin(req, voltar);
  const res = NextResponse.redirect(url);
  res.cookies.set(COOKIE_OAUTH, JSON.stringify(estado), {
    httpOnly: true,
    sameSite: "lax",
    secure: conexaoSegura(req),
    path: "/api/auth",
    maxAge: 600,
  });
  return res;
}
