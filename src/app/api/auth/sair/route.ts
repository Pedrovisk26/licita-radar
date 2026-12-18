import { NextResponse } from "next/server";
import { encerrarSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Sair: apaga a sessão no banco e o cookie. */
export async function POST(req: Request) {
  await encerrarSessao();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
