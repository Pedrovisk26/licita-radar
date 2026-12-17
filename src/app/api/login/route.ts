import { NextResponse } from "next/server";
import { COOKIE_SESSAO, tokenSessao } from "@/lib/auth";

export async function POST(req: Request) {
  const senhaApp = process.env.APP_PASSWORD;
  if (!senhaApp) return NextResponse.json({ ok: true });
  const { senha } = await req.json().catch(() => ({ senha: "" }));
  if (senha !== senhaApp) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ erro: "Senha incorreta" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_SESSAO, await tokenSessao(senhaApp), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: new URL(req.url).protocol === "https:",
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SESSAO);
  return res;
}
