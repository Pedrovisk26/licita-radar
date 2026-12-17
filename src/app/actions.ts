"use server";

import { revalidatePath } from "next/cache";
import { marcarVistas } from "@/lib/repo";

export async function marcarTodasVistas() {
  await marcarVistas();
  revalidatePath("/");
}

export async function marcarPerfilVisto(perfilId: number) {
  await marcarVistas(perfilId);
  revalidatePath(`/perfis/${perfilId}`);
  revalidatePath("/");
}
