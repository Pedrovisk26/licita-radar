"use client";

import { useState } from "react";
import { Aviso, Botao, Campo, Rotulo } from "./ui";

export function LoginForm({ destino }: { destino: string }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true);
    setErro(null);
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ senha }) });
    if (r.ok) {
      window.location.href = destino;
      return;
    }
    const d = await r.json().catch(() => ({}));
    setErro(d.erro || "Não foi possível entrar");
    setEntrando(false);
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <div>
        <Rotulo htmlFor="senha">Senha</Rotulo>
        <Campo id="senha" type="password" autoFocus autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Botao type="submit" variante="primario" className="w-full" carregando={entrando} disabled={!senha}>
        Entrar
      </Botao>
    </form>
  );
}
