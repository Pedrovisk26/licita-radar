import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bibliotecas de leitura de PDF/DOCX rodam só no servidor, sem empacotamento.
  serverExternalPackages: ["unpdf", "mammoth"],
  experimental: {
    // Upload de editais e documentos da empresa (o proxy de senha bufferiza o corpo).
    proxyClientMaxBodySize: "80mb",
  },
};

export default nextConfig;
