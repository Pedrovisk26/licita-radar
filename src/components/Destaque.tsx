import { destacar } from "@/lib/text";

export function Destaque({ texto, termos }: { texto: string; termos: string[] }) {
  const partes = destacar(texto, termos);
  return (
    <>
      {partes.map((p, i) => (p.m ? <mark key={i}>{p.t}</mark> : <span key={i}>{p.t}</span>))}
    </>
  );
}
