import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, tokenSessao } from "@/lib/auth";

/** Protege o sistema com senha quando APP_PASSWORD está definida. Links compartilhados ficam públicos. */
export async function proxy(req: NextRequest) {
  const senha = process.env.APP_PASSWORD;
  if (!senha) return NextResponse.next();
  const { pathname } = req.nextUrl;
  // /api/tarefas é do agendador: a própria rota confere o CRON_SECRET.
  if (pathname === "/login" || pathname === "/api/login" || pathname === "/api/tarefas" || pathname.startsWith("/compartilhar/")) return NextResponse.next();
  const cookie = req.cookies.get(COOKIE_SESSAO)?.value;
  if (cookie && cookie === (await tokenSessao(senha))) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("voltar", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
