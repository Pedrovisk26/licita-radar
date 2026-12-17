"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import type { StatusMonitor } from "@/lib/monitor";
import { Botao } from "./ui";

export function MonitorBotao({ inicial, perfilIds, rotulo = "Atualizar agora" }: { inicial: StatusMonitor; perfilIds?: number[]; rotulo?: string }) {
  const router = useRouter();
  const [st, setSt] = useState(inicial);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function acompanhar() {
    if (timer.current) return;
    timer.current = setInterval(async () => {
      const r = await fetch("/api/monitor").then((x) => x.json()).catch(() => null);
      if (!r) return;
      setSt(r);
      if (!r.rodando) {
        clearInterval(timer.current!);
        timer.current = null;
        router.refresh();
      }
    }, 2000);
  }

  useEffect(() => {
    if (inicial.rodando) acompanhar();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function iniciar() {
    const r = await fetch("/api/monitor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfilIds }) });
    setSt(await r.json());
    acompanhar();
  }

  const ultima = st.fim ? new Date(st.fim).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;

  return (
    <div className="flex items-center gap-3">
      <span className="text-right text-xs text-slate-500">
        {st.rodando ? (
          <>
            Verificando {st.concluidos + 1}/{st.total}
            <br />
            <span className="text-slate-700">{st.perfilAtual}</span>
          </>
        ) : ultima ? (
          <>
            Última verificação
            <br />
            <span className="text-slate-700">{ultima}</span>
          </>
        ) : (
          "Nunca verificado"
        )}
      </span>
      <Botao variante="primario" onClick={iniciar} carregando={st.rodando} icone={<RefreshCw className="size-4" />}>
        {st.rodando ? "Verificando…" : rotulo}
      </Botao>
    </div>
  );
}
