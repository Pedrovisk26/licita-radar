"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Building2, FolderCheck, LayoutDashboard, Menu, Radar, Search, SlidersHorizontal, SquareKanban, Tags, X } from "lucide-react";
import { cx } from "./ui";

const ITENS = [
  { href: "/", nome: "Painel", icone: LayoutDashboard },
  { href: "/buscar", nome: "Buscar licitações", icone: Search },
  { href: "/perfis", nome: "Perfis de busca", icone: SlidersHorizontal },
  { href: "/precos", nome: "Pesquisa de preços", icone: Tags },
  { href: "/crm", nome: "CRM", icone: SquareKanban },
  { href: "/documentos", nome: "Documentos", icone: FolderCheck },
  { href: "/empresa", nome: "Empresa", icone: Building2 },
];

export function Navegacao() {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho.startsWith(href));

  const lista = (
    <nav className="flex flex-col gap-0.5">
      {ITENS.map(({ href, nome, icone: Icone }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setAberto(false)}
          className={cx(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            ativo(href) ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
          )}
        >
          <Icone className="size-4" />
          {nome}
        </Link>
      ))}
    </nav>
  );

  const marca = (
    <Link href="/" className="flex items-center gap-2.5 px-3">
      <span className="rounded-lg bg-marca-600 p-1.5 text-white">
        <Radar className="size-4" />
      </span>
      <span className="text-sm leading-tight font-semibold text-white">
        Radar de
        <br />
        Licitações
      </span>
    </Link>
  );

  return (
    <>
      <aside className="nao-imprimir fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-8 bg-marca-900 px-3 py-5 lg:flex">
        {marca}
        {lista}
        <div className="mt-auto px-3 text-[11px] leading-relaxed text-slate-500">
          Fontes: PNCP (todos os portais, inclusive Compras.gov.br), Diários Oficiais municipais (Querido Diário) e preços praticados do Compras.gov.br, BLL e BNC (no BLL e na BNC, também os participantes não vencedores, pelas atas de sessão).
        </div>
      </aside>
      <header className="nao-imprimir sticky top-0 z-30 flex items-center justify-between bg-marca-900 px-4 py-3 lg:hidden">
        {marca}
        <button onClick={() => setAberto((a) => !a)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Menu">
          {aberto ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </header>
      {aberto && <div className="nao-imprimir sticky top-14 z-30 bg-marca-900 px-3 pb-4 lg:hidden">{lista}</div>}
    </>
  );
}
