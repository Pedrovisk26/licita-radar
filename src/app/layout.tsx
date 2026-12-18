import type { Metadata } from "next";
import "./globals.css";

const ADSENSE = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();

export const metadata: Metadata = {
  title: { default: "Radar de Licitações", template: "%s · Radar de Licitações" },
  description: "Busca de licitações em fontes oficiais, análise de editais com IA, qualificação, CRM e propostas.",
  icons: { icon: "/icon.svg" },
  // Verificação do site no AdSense (alternativa ao script e ao ads.txt).
  ...(ADSENSE ? { other: { "google-adsense-account": ADSENSE } } : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
