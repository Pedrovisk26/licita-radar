"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { cx } from "./ui";

/**
 * Anúncios do Google AdSense.
 *
 * Desligados até existir NEXT_PUBLIC_ADSENSE_CLIENT (ca-pub-…): sem ele nada é carregado nem exibido.
 * NEXT_PUBLIC_ANUNCIOS_DEMO=1 mostra só uma moldura cinza no lugar, para ver o layout sem anúncios reais.
 *
 * Os formatos "de canto" e "pop-up rápido" (barras laterais, âncora e vinheta) não são feitos aqui:
 * são os "anúncios automáticos" do AdSense, ligados no painel do AdSense só com os formatos de sobreposição.
 * O AdSense proíbe colocar anúncios dentro de pop-ups ou caixas flutuantes nossas.
 */
const CLIENTE = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || "";
const DEMO = process.env.NEXT_PUBLIC_ANUNCIOS_DEMO === "1";

export const anunciosLigados = () => !!CLIENTE || DEMO;

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/** Script do AdSense (também habilita os anúncios automáticos configurados no painel do AdSense). */
export function ScriptAnuncios() {
  if (!CLIENTE) return null;
  return (
    <Script
      id="adsense"
      async
      strategy="afterInteractive"
      crossOrigin="anonymous"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENTE)}`}
    />
  );
}

/** Um bloco de anúncio de tamanho fixo (não empurra o conteúdo quando carrega). */
export function Anuncio({ slot, largura, altura, className }: { slot?: string; largura: number; altura: number; className?: string }) {
  const caminho = usePathname();
  if (!slot && !DEMO) return null;
  if (!CLIENTE && !DEMO) return null;
  return (
    <div className={cx("nao-imprimir", className)} aria-label="Publicidade">
      <p className="mb-1 text-[10px] tracking-wide text-slate-500 uppercase">Publicidade</p>
      {CLIENTE && slot ? (
        // Uma <ins> nova a cada página: o AdSense não preenche duas vezes o mesmo elemento.
        <Bloco key={caminho} slot={slot} largura={largura} altura={altura} />
      ) : (
        <div style={{ width: largura, height: altura }} className="flex items-center justify-center rounded-md border border-dashed border-slate-600 text-[11px] text-slate-500">
          Espaço de anúncio {largura}×{altura}
        </div>
      )}
    </div>
  );
}

function Bloco({ slot, largura, altura }: { slot: string; largura: number; altura: number }) {
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    if (!ref.current || ref.current.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* bloqueador de anúncios ou script ainda não carregou: o espaço fica vazio */
    }
  }, []);
  return <ins ref={ref} className="adsbygoogle" style={{ display: "inline-block", width: largura, height: altura }} data-ad-client={CLIENTE} data-ad-slot={slot} />;
}
