import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_OAUTH, concluirLogin, conexaoSegura, type EstadoOAuth } from "@/lib/google";
import { abrirSessao, destinoSeguro, registrarUsuarioGoogle } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Volta do Google: confere tudo, cria/atualiza o usuário, abre a sessão e segue para onde ia. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const bruto = jar.get(COOKIE_OAUTH)?.value;
  jar.delete({ name: COOKIE_OAUTH, path: "/api/auth" });
  const falha = (msg: string) => NextResponse.redirect(new URL(`/?erro_login=${encodeURIComponent(msg)}`, url));

  if (url.searchParams.get("error")) return falha("O login com Google foi cancelado.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  let estado: EstadoOAuth | null = null;
  try {
    estado = bruto ? (JSON.parse(bruto) as EstadoOAuth) : null;
  } catch {
    estado = null;
  }
  if (!code || !state || !estado) return falha("A sessão de login expirou. Tente de novo.");

  try {
    const perfil = await concluirLogin(req, code, state, estado);
    const id = await registrarUsuarioGoogle(perfil);
    await abrirSessao(id, conexaoSegura(req));
    return NextResponse.redirect(new URL(destinoSeguro(estado.voltar), url));
  } catch (e) {
    console.error("[login]", (e as Error).message);
    return falha((e as Error).message);
  }
}
