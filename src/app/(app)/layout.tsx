import { ScriptAnuncios } from "@/components/Anuncio";
import { Navegacao } from "@/components/Navegacao";
import { usoIa } from "@/lib/limites";
import { exigirUsuario } from "@/lib/sessao";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  const uso = await usoIa(u);
  return (
    <div className="min-h-screen">
      <ScriptAnuncios />
      <Navegacao usuario={{ nome: u.nome, email: u.email, foto: u.foto, ia: uso.ilimitado ? null : { usados: uso.usados, limite: uso.limite } }} />
      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
