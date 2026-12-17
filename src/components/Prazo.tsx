import { Clock } from "lucide-react";
import { dataBR, diasAte, prazoTexto } from "@/lib/text";
import { cx } from "./ui";

/** Prazo de propostas com cor conforme a urgência. */
export function Prazo({ data, abertura, compacto }: { data: string | null; abertura?: string | null; compacto?: boolean }) {
  if (!data) return <span className="text-xs text-slate-400">Prazo não informado</span>;
  const dias = diasAte(data);
  const diasAbertura = diasAte(abertura);
  const cor =
    dias === null ? "text-slate-500" : dias < 0 ? "text-slate-400" : dias < 2 ? "text-rose-600" : dias < 5 ? "text-amber-600" : "text-emerald-700";
  return (
    <span className={cx("inline-flex items-center gap-1 text-xs font-medium", cor)}>
      <Clock className="size-3.5" />
      {compacto ? dataBR(data, true) : <>Propostas até {dataBR(data, true)}</>}
      <span className="font-normal opacity-80">({prazoTexto(data)})</span>
      {diasAbertura !== null && diasAbertura > 0 && !compacto && (
        <span className="ml-1 rounded bg-sky-50 px-1 text-[11px] font-medium text-sky-700">abre {dataBR(abertura, true)}</span>
      )}
    </span>
  );
}
