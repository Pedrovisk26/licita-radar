import { ok } from "@/lib/api";
import { credencialConfigurada } from "@/lib/ai";
import { EMPRESA_VAZIA, getEmpresa, setConfig } from "@/lib/repo";
import type { Empresa } from "@/lib/types";

export async function GET() {
  return ok({ empresa: await getEmpresa(), iaConfigurada: credencialConfigurada() });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<Empresa>;
  const limpo = Object.fromEntries(
    Object.keys(EMPRESA_VAZIA).map((k) => [k, String((body as Record<string, unknown>)[k] ?? "").trim()]),
  ) as unknown as Empresa;
  await setConfig("empresa", limpo);
  return ok({ empresa: await getEmpresa() });
}
