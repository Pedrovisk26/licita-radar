/** ads.txt do AdSense, gerado a partir de NEXT_PUBLIC_ADSENSE_CLIENT (ca-pub-… → pub-…). */
export const dynamic = "force-static";

export function GET() {
  const cliente = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || "";
  const pub = cliente.replace(/^ca-/, "");
  if (!/^pub-\d+$/.test(pub)) return new Response("", { status: 404 });
  return new Response(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
