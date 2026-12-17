/** Estatística da pesquisa de preços (usada no servidor e no navegador). */

export interface Estatisticas {
  n: number;
  min: number;
  max: number;
  media: number;
  mediana: number;
  /** Coeficiente de variação (desvio-padrão / média), em %. */
  cv: number;
}

function quantil(ordenados: number[], p: number): number {
  const pos = (ordenados.length - 1) * p;
  const i = Math.floor(pos);
  const resto = pos - i;
  return ordenados[i + 1] !== undefined ? ordenados[i] + resto * (ordenados[i + 1] - ordenados[i]) : ordenados[i];
}

export function estatisticas(valores: number[]): Estatisticas | null {
  const v = valores.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const media = v.reduce((s, x) => s + x, 0) / v.length;
  const desvio = Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / v.length);
  return { n: v.length, min: v[0], max: v[v.length - 1], media, mediana: quantil(v, 0.5), cv: media ? (desvio / media) * 100 : 0 };
}

/**
 * Faixa típica de preços pelo intervalo interquartil (Q1 − 1,5·IQR a Q3 + 1,5·IQR), calculado
 * em escala logarítmica porque preço é assimétrico (um item de R$ 100 e outro de R$ 10.000 na mesma família).
 * Valores fora da faixa são os "inexequíveis" e "excessivamente elevados" da IN SEGES 65/2021.
 * Precisa de pelo menos 5 preços.
 */
export function faixaTipica(valores: number[]): { baixo: number; alto: number } | null {
  const logs = valores.filter((x) => x > 0).map(Math.log).sort((a, b) => a - b);
  if (logs.length < 5) return null;
  const q1 = quantil(logs, 0.25);
  const q3 = quantil(logs, 0.75);
  const iqr = q3 - q1;
  return { baixo: Math.exp(q1 - 1.5 * iqr), alto: Math.exp(q3 + 1.5 * iqr) };
}
