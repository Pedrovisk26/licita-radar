import { Radar } from "lucide-react";
import { LoginForm } from "@/components/LoginForm";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const { voltar } = await searchParams;
  // Só aceita caminhos internos para evitar redirecionamento para outro site.
  const destino = voltar && voltar.startsWith("/") && !voltar.startsWith("//") ? voltar : "/";
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="rounded-lg bg-marca-600 p-2 text-white">
            <Radar className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">Radar de Licitações</p>
            <p className="text-xs text-slate-500">Acesso protegido por senha</p>
          </div>
        </div>
        <LoginForm destino={destino} />
      </div>
    </div>
  );
}
