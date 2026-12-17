export default function LinkIndisponivel() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-sm text-center">
        <p className="text-base font-semibold text-slate-900">Link indisponível</p>
        <p className="mt-1 text-sm text-slate-500">Este link foi desativado ou não existe. Peça um novo link a quem o enviou.</p>
      </div>
    </div>
  );
}
