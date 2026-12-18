"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Building2, FolderCheck, LayoutDashboard, LogOut, Menu, Radar, Search, SlidersHorizontal, Sparkles, SquareKanban, Tags, X } from "lucide-react";
import { Anuncio } from "./Anuncio";
import { cx } from "./ui";

const ITENS = [
  { href: "/painel", nome: "Painel", icone: LayoutDashboard },
  { href: "/buscar", nome: "Buscar licitações", icone: Search },
  { href: "/perfis", nome: "Perfis de busca", icone: SlidersHorizontal },
  { href: "/precos", nome: "Pesquisa de preços", icone: Tags },
  { href: "/crm", nome: "CRM", icone: SquareKanban },
  { href: "/documentos", nome: "Documentos", icone: FolderCheck },
  { href: "/empresa", nome: "Empresa", icone: Building2 },
];

const SLOT_MENU = process.env.NEXT_PUBLIC_ADSENSE_SLOT_MENU?.trim() || undefined;

export interface UsuarioMenu {
  nome: string;
  email: string;
  foto: string | null;
  /** Uso mensal da IA; null para quem não tem limite. */
  ia: { usados: number; limite: number } | null;
}

export function Navegacao({ usuario }: { usuario: UsuarioMenu }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => caminho.startsWith(href);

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
    <Link href="/painel" className="flex items-center gap-2.5 px-3">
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

  const conta = (
    <div className="flex items-center gap-2.5 rounded-lg px-3 py-2">
      {usuario.foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto do Google (domínio externo)
        <img src={usuario.foto} alt="" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full bg-white/10" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">
          {(usuario.nome || usuario.email).slice(0, 1).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-slate-200">{usuario.nome || usuario.email}</p>
        {usuario.ia ? (
          <p className="flex items-center gap-1 text-[11px] text-slate-500" title="Análises de edital e qualificações com IA neste mês">
            <Sparkles className="size-3" /> IA: {usuario.ia.usados} de {usuario.ia.limite} no mês
          </p>
        ) : (
          <p className="truncate text-[11px] text-slate-500">{usuario.email}</p>
        )}
      </div>
      <form action="/api/auth/sair" method="post">
        <button type="submit" className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" title="Sair" aria-label="Sair">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );

  return (
    <>
      <aside className="nao-imprimir fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 overflow-y-auto bg-marca-900 px-3 py-5 lg:flex">
        {marca}
        {lista}
        {/* Espaço vazio do menu: um anúncio pequeno, só em telas altas o bastante para não apertar nada. */}
        <Anuncio slot={SLOT_MENU} largura={200} altura={200} className="hidden px-2 [@media(min-height:780px)]:block" />
        <div className="mt-auto border-t border-white/10 pt-3">{conta}</div>
      </aside>
      <header className="nao-imprimir sticky top-0 z-30 flex items-center justify-between bg-marca-900 px-4 py-3 lg:hidden">
        {marca}
        <button onClick={() => setAberto((a) => !a)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Menu">
          {aberto ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </header>
      {aberto && (
        <div className="nao-imprimir sticky top-14 z-30 bg-marca-900 px-3 pb-4 lg:hidden">
          {lista}
          <div className="mt-3 border-t border-white/10 pt-3">{conta}</div>
        </div>
      )}
    </>
  );
}
