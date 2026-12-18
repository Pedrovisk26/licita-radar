"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Aviso, Botao, Campo, Cartao, CartaoTitulo } from "./ui";

/** Exclusão da conta e de todos os dados (direito de eliminação da LGPD). */
export function ExcluirConta() {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluir() {
    setRodando(true);
    setErro(null);
    const r = await fetch("/api/conta", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmacao: texto }) });
    if (r.ok) {
      window.location.href = "/";
      return;
    }
    setRodando(false);
    setErro((await r.json().catch(() => ({}))).erro || "Não foi possível excluir a conta.");
  }

  return (
    <Cartao>
      <CartaoTitulo titulo="Excluir minha conta" />
      <div className="space-y-3 p-4 text-sm">
        <p className="text-xs leading-relaxed text-slate-500">
          Apaga na hora a conta e todos os seus dados: empresa, perfis, CRM, análises, qualificações, documentos, cotações e links compartilhados. Não dá para desfazer.
        </p>
        {!aberto ? (
          <Botao tamanho="sm" variante="perigo" icone={<Trash2 className="size-3.5" />} onClick={() => setAberto(true)}>
            Excluir conta…
          </Botao>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs text-slate-600">
              Digite <strong>EXCLUIR</strong> para confirmar
              <Campo value={texto} onChange={(e) => setTexto(e.target.value)} className="mt-1" autoComplete="off" />
            </label>
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            <div className="flex gap-2">
              <Botao
                tamanho="sm"
                variante="perigo"
                carregando={rodando}
                disabled={texto.trim().toUpperCase() !== "EXCLUIR"}
                onClick={excluir}
              >
                Excluir definitivamente
              </Botao>
              <Botao tamanho="sm" variante="fantasma" onClick={() => setAberto(false)}>
                Cancelar
              </Botao>
            </div>
          </div>
        )}
      </div>
    </Cartao>
  );
}
