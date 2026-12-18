import { redirect } from "next/navigation";

/** Endereço antigo (senha única): o login agora é com Google, na página inicial. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const { voltar } = await searchParams;
  redirect(voltar ? `/?voltar=${encodeURIComponent(voltar)}` : "/");
}
