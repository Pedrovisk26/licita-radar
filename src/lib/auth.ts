/** Senha opcional (APP_PASSWORD). Sem senha configurada, o sistema abre direto. */
export const COOKIE_SESSAO = "radar_sessao";

export async function tokenSessao(senha: string): Promise<string> {
  const dados = new TextEncoder().encode(`radar-licitacoes:${senha}`);
  const hash = await crypto.subtle.digest("SHA-256", dados);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
