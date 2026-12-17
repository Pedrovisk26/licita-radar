import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

const VARIANTES = {
  primario: "bg-marca-600 text-white hover:bg-marca-700 shadow-sm disabled:bg-marca-600/50",
  secundario: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-sm disabled:text-slate-400",
  fantasma: "text-slate-600 hover:bg-slate-100 disabled:text-slate-300",
  perigo: "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 disabled:text-rose-300",
  sucesso: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm disabled:bg-emerald-600/50",
};
const TAMANHOS = { sm: "h-8 px-2.5 text-xs gap-1.5", md: "h-9 px-3.5 text-sm gap-2", lg: "h-11 px-5 text-sm gap-2" };

type BotaoProps = ComponentProps<"button"> & { variante?: keyof typeof VARIANTES; tamanho?: keyof typeof TAMANHOS; carregando?: boolean; icone?: ReactNode };

export function Botao({ variante = "secundario", tamanho = "md", carregando, icone, className, children, disabled, ...p }: BotaoProps) {
  return (
    <button
      {...p}
      disabled={disabled || carregando}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors active:translate-y-px disabled:cursor-not-allowed",
        VARIANTES[variante],
        TAMANHOS[tamanho],
        className,
      )}
    >
      {carregando ? <Loader2 className="size-4 animate-spin" /> : icone}
      {children}
    </button>
  );
}

export function BotaoLink({ href, variante = "secundario", tamanho = "md", icone, className, children, externo }: { href: string; variante?: keyof typeof VARIANTES; tamanho?: keyof typeof TAMANHOS; icone?: ReactNode; className?: string; children?: ReactNode; externo?: boolean }) {
  const cls = cx("inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors", VARIANTES[variante], TAMANHOS[tamanho], className);
  if (externo)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {icone}
        {children}
      </a>
    );
  return (
    <Link href={href} className={cls}>
      {icone}
      {children}
    </Link>
  );
}

export const CORES_BADGE = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-marca-50 text-marca-700 ring-marca-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  zinc: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  dark: "bg-slate-800 text-white ring-slate-800",
} as const;
export type CorBadge = keyof typeof CORES_BADGE;

const PONTOS: Record<string, string> = {
  blue: "bg-marca-500",
  violet: "bg-violet-500",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  sky: "bg-sky-500",
  slate: "bg-slate-400",
  zinc: "bg-zinc-400",
};
export const CORES_PERFIL = ["blue", "violet", "amber", "emerald", "rose", "sky", "slate"] as const;
export const corPonto = (cor: string) => PONTOS[cor] ?? PONTOS.blue;

export function Badge({ cor = "slate", children, className, title }: { cor?: CorBadge; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", CORES_BADGE[cor], className)}>
      {children}
    </span>
  );
}

export function Cartao({ children, className, ...p }: ComponentProps<"div">) {
  return (
    <div {...p} className={cx("rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]", className)}>
      {children}
    </div>
  );
}

export function CartaoTitulo({ titulo, descricao, acao, icone }: { titulo: ReactNode; descricao?: ReactNode; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        {icone && <span className="mt-0.5 text-slate-400">{icone}</span>}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
          {descricao && <p className="mt-0.5 text-xs text-slate-500">{descricao}</p>}
        </div>
      </div>
      {acao}
    </div>
  );
}

export function Rotulo({ children, ajuda, htmlFor }: { children: ReactNode; ajuda?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-slate-600" title={ajuda}>
      {children}
    </label>
  );
}

const CAMPO = "w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-500/20 focus:outline-none disabled:bg-slate-50";

export function Campo({ className, ...p }: ComponentProps<"input">) {
  return <input {...p} className={cx(CAMPO, "h-9", className)} />;
}

export function AreaTexto({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea {...p} className={cx(CAMPO, "py-2", className)} />;
}

export function Selecao({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select {...p} className={cx(CAMPO, "h-9 pr-8", className)}>
      {children}
    </select>
  );
}

export function Interruptor({ marcado, aoMudar, rotulo, ajuda }: { marcado: boolean; aoMudar: (v: boolean) => void; rotulo: ReactNode; ajuda?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 select-none" title={ajuda}>
      <button
        type="button"
        role="switch"
        aria-checked={marcado}
        onClick={() => aoMudar(!marcado)}
        className={cx("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors", marcado ? "bg-marca-600" : "bg-slate-300")}
      >
        <span className={cx("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform", marcado && "translate-x-4")} />
      </button>
      <span className="text-sm text-slate-700">{rotulo}</span>
    </label>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500">
      <Loader2 className="size-4 animate-spin" /> {texto}
    </div>
  );
}

export function Vazio({ icone, titulo, descricao, acao }: { icone?: ReactNode; titulo: string; descricao?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icone && <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400">{icone}</div>}
      <p className="text-sm font-medium text-slate-700">{titulo}</p>
      {descricao && <p className="mt-1 max-w-md text-xs text-slate-500">{descricao}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function Aviso({ tipo = "info", children, className }: { tipo?: "info" | "alerta" | "erro" | "ok"; children: ReactNode; className?: string }) {
  const cores = {
    info: "border-marca-200 bg-marca-50 text-marca-900",
    alerta: "border-amber-200 bg-amber-50 text-amber-900",
    erro: "border-rose-200 bg-rose-50 text-rose-800",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  };
  return <div className={cx("rounded-lg border px-3.5 py-2.5 text-sm", cores[tipo], className)}>{children}</div>;
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-slate-500">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function Metrica({ rotulo, valor, detalhe, icone, cor = "slate" }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; icone?: ReactNode; cor?: "slate" | "blue" | "emerald" | "amber" | "rose" }) {
  const corIcone = { slate: "bg-slate-100 text-slate-600", blue: "bg-marca-50 text-marca-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", rose: "bg-rose-50 text-rose-600" }[cor];
  return (
    <Cartao className="flex items-center gap-4 px-5 py-4">
      {icone && <div className={cx("rounded-lg p-2.5", corIcone)}>{icone}</div>}
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{rotulo}</p>
        <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{valor}</p>
        {detalhe && <p className="truncate text-xs text-slate-500">{detalhe}</p>}
      </div>
    </Cartao>
  );
}
