import type { MetadataRoute } from "next";

/** Só as páginas públicas interessam aos buscadores; o resto exige login. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "Mediapartners-Google", allow: "/" },
      { userAgent: "*", allow: ["/$", "/privacidade", "/termos"], disallow: ["/api/", "/compartilhar/", "/painel", "/buscar", "/perfis", "/precos", "/crm", "/documentos", "/empresa", "/licitacao/"] },
    ],
  };
}
