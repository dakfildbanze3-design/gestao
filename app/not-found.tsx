import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 text-center">
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold">Página não encontrada</h2>
          <p className="text-sm text-gray-500">O recurso solicitado não existe.</p>
        </div>
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/"
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors"
          >
            Início
          </Link>
          <Link
            href="/painel"
            className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-bold hover:bg-gray-100 transition-colors"
          >
            Abrir Painel
          </Link>
        </div>
      </div>
    </div>
  );
}
