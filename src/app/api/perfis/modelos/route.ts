import { erro, ok, semLogin } from "@/lib/api";
import { PERFIS_INICIAIS, UFS } from "@/lib/constants";
import { LIMITE_PERFIS_ATIVOS } from "@/lib/limites";
import { getEmpresa, listarPerfis, salvarPerfil } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

/** Os modelos foram escritos para o RJ: troca a UF pela da empresa (ou "Brasil", sem UF). */
function adaptar(m: (typeof PERFIS_INICIAIS)[number], uf: string) {
  const nomeUf = UFS.find((x) => x.sigla === uf)?.nome;
  const regional = (m.filtros.ufs ?? []).includes("RJ");
  if (!regional) return { ...m, filtros: { ...m.filtros } };
  return {
    ...m,
    nome: m.nome.replace(/— RJ$/, uf ? `— ${uf}` : "— Brasil"),
    descricao: m.descricao
      .replace(/ \(RJ — ajuste a UF se quiser Brasil todo\)/, "")
      .replace(/somente no estado do Rio de Janeiro/, nomeUf ? `somente em ${nomeUf}` : "em todo o Brasil")
      .replace(/ no RJ$/, uf ? ` em ${uf}` : " em todo o Brasil"),
    filtros: { ...m.filtros, ufs: uf ? [uf] : [] },
  };
}

/** Cria os perfis sugeridos (reformas, CFTV, elétrica/hidráulica, manutenção, projetos) que o usuário ainda não tem. */
export async function POST() {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const uf = (await getEmpresa(u.id)).uf?.trim().toUpperCase() || "";
  const existentes = await listarPerfis(u.id);
  const nomes = new Set(existentes.map((p) => p.nome.toLowerCase()));
  let ativos = existentes.filter((p) => p.ativo).length;
  let criados = 0;
  for (const m of PERFIS_INICIAIS.map((x) => adaptar(x, uf))) {
    if (nomes.has(m.nome.toLowerCase())) continue;
    const ativo = u.admin || ativos < LIMITE_PERFIS_ATIVOS;
    await salvarPerfil(u.id, { nome: m.nome, descricao: m.descricao, cor: m.cor, filtros: m.filtros, ativo });
    if (ativo) ativos++;
    criados++;
  }
  if (!criados) return erro("Você já tem todos os perfis sugeridos.");
  return ok({ criados });
}
