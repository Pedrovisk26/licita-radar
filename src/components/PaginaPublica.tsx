import Link from "next/link";
import { Radar } from "lucide-react";

/** E-mail de contato exibido nas páginas públicas (Privacidade, Termos, rodapé). */
export const CONTATO_EMAIL = process.env.NEXT_PUBLIC_CONTATO_EMAIL?.trim() || "";

/** Logotipo "G" do Google, nas cores oficiais (exigido pelas diretrizes do botão de login). */
export function LogoGoogle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Botão "Continuar com o Google" (leva ao /api/auth/google, que redireciona para o Google). */
export function BotaoGoogle({ voltar, grande }: { voltar?: string; grande?: boolean }) {
  const href = voltar ? `/api/auth/google?voltar=${encodeURIComponent(voltar)}` : "/api/auth/google";
  return (
    // Link comum (não <Link>): é um redirecionamento do servidor para outro site.
    <a
      href={href}
      className={
        grande
          ? "inline-flex items-center gap-3 rounded-lg border border-slate-300 bg-white px-5 py-3 text-[15px] font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
          : "inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
      }
    >
      <LogoGoogle className={grande ? "size-5" : "size-4"} />
      {grande ? "Continuar com o Google" : "Entrar"}
    </a>
  );
}

export function TopoPublico({ voltar, semBotao }: { voltar?: string; semBotao?: boolean }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="rounded-lg bg-marca-600 p-1.5 text-white">
            <Radar className="size-4" />
          </span>
          <span className="text-sm font-semibold text-slate-900">Radar de Licitações</span>
        </Link>
        {!semBotao && (
          <div className="ml-auto">
            <BotaoGoogle voltar={voltar} />
          </div>
        )}
      </div>
    </header>
  );
}

export function RodapePublico() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-xs text-slate-500 sm:px-6">
        <span>© {new Date().getFullYear()} Radar de Licitações</span>
        <Link href="/privacidade" className="hover:text-slate-800">
          Privacidade
        </Link>
        <Link href="/termos" className="hover:text-slate-800">
          Termos de uso
        </Link>
        {CONTATO_EMAIL && (
          <a href={`mailto:${CONTATO_EMAIL}`} className="hover:text-slate-800">
            {CONTATO_EMAIL}
          </a>
        )}
        <span className="sm:ml-auto">Dados públicos do PNCP, Querido Diário, Compras.gov.br, BLL e BNC.</span>
      </div>
    </footer>
  );
}

/** Moldura das páginas de texto (Privacidade, Termos). */
export function PaginaTexto({ titulo, atualizado, children }: { titulo: string; atualizado: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <TopoPublico />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold text-slate-900">{titulo}</h1>
        <p className="mt-1 text-xs text-slate-500">Última atualização: {atualizado}</p>
        <div className="texto-legal mt-8 space-y-4 text-sm leading-relaxed text-slate-700">{children}</div>
      </main>
      <RodapePublico />
    </div>
  );
}

/** Contato para pedidos sobre dados e dúvidas. */
export function Contato() {
  return CONTATO_EMAIL ? (
    <a href={`mailto:${CONTATO_EMAIL}`} className="font-medium text-marca-700 underline">
      {CONTATO_EMAIL}
    </a>
  ) : (
    <span className="font-medium">o e-mail de contato indicado no rodapé do site</span>
  );
}
