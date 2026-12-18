"use server";

import { revalidatePath } from "next/cache";
import { marcarVistas } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export async function marcarTodasVistas() {
  const u = await usuarioAtual();
  if (!u) return;
  await marcarVistas(u.id);
  revalidatePath("/painel");
}

export async function marcarPerfilVisto(perfilId: number) {
  const u = await usuarioAtual();
  if (!u) return;
  await marcarVistas(u.id, perfilId);
  revalidatePath(`/perfis/${perfilId}`);
  revalidatePath("/painel");
}
