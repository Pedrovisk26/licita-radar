import { NextResponse, type NextRequest } from "next/server";

/**
 * Só a página inicial (com o botão "Entrar com Google"), as páginas legais, os links compartilhados,
 * o login e o agendador ficam abertos. O resto exige o cookie de sessão; a sessão em si é conferida
 * no banco pelas páginas e rotas (usuarioAtual / exigirUsuario).
 */
const COOKIE_SESSAO = "radar_sessao";
const ABERTAS = new Set(["/", "/privacidade", "/termos", "/ads.txt", "/robots.txt", "/api/tarefas"]);
const PREFIXOS_ABERTOS = ["/compartilhar/", "/api/auth/"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (ABERTAS.has(pathname) || PREFIXOS_ABERTOS.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (req.cookies.get(COOKIE_SESSAO)?.value) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Entre com sua conta para continuar." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  url.searchParams.set("voltar", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
