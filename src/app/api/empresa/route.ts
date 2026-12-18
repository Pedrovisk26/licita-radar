import { ok, semLogin } from "@/lib/api";
import { credencialConfigurada } from "@/lib/ai";
import { EMPRESA_VAZIA, getEmpresa, salvarEmpresa } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";
import type { Empresa } from "@/lib/types";

export async function GET() {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  return ok({ empresa: await getEmpresa(u.id), iaConfigurada: credencialConfigurada() });
}

export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = (await req.json().catch(() => ({}))) as Partial<Empresa>;
  const limpo = Object.fromEntries(
    Object.keys(EMPRESA_VAZIA).map((k) => [k, String((body as Record<string, unknown>)[k] ?? "").trim().slice(0, 2000)]),
  ) as unknown as Empresa;
  await salvarEmpresa(u.id, limpo);
  return ok({ empresa: await getEmpresa(u.id) });
}
