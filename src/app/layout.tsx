import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Radar de Licitações", template: "%s · Radar de Licitações" },
  description: "Busca de licitações em fontes oficiais, análise de editais com IA, qualificação, CRM e propostas.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
