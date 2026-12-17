/**
 * Geração dos PDFs de cotação (para fornecedores) e de proposta de preços (para o órgão).
 * Roda no navegador: jsPDF é carregado sob demanda.
 */
import type { Cotacao, Empresa, ItemProposta, Licitacao } from "./types";
import { brl, cnpjFormatado, dataBR, valorPorExtenso } from "./text";

const num = (v: number, casas = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export function precoComBdi(item: ItemProposta, bdi: number) {
  return Math.round(item.valorUnitario * (1 + (bdi || 0) / 100) * 100) / 100;
}

export function totalItens(itens: ItemProposta[], bdi = 0) {
  return itens.reduce((s, i) => s + Math.round(precoComBdi(i, bdi) * (i.quantidade || 0) * 100) / 100, 0);
}

function dataExtensa(d = new Date()) {
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
}

function nomeArquivo(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
}

export async function gerarPdf(c: Pick<Cotacao, "tipo" | "titulo" | "dados">, l: Licitacao, e: Empresa) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const larg = W - 2 * M;
  let y = M;

  const texto = (t: string, opts: { tam?: number; negrito?: boolean; cor?: number; espaco?: number; alinhar?: "left" | "center" | "right" } = {}) => {
    doc.setFont("helvetica", opts.negrito ? "bold" : "normal");
    doc.setFontSize(opts.tam ?? 10);
    doc.setTextColor(opts.cor ?? 30);
    const linhas = doc.splitTextToSize(t, larg) as string[];
    const alt = (opts.tam ?? 10) * 0.42;
    for (const linha of linhas) {
      if (y > H - 22) {
        doc.addPage();
        y = M;
      }
      const x = opts.alinhar === "center" ? W / 2 : opts.alinhar === "right" ? W - M : M;
      doc.text(linha, x, y, { align: opts.alinhar ?? "left" });
      y += alt;
    }
    y += opts.espaco ?? 1.5;
  };

  /* ---------- Cabeçalho da empresa ---------- */
  const nomeEmpresa = e.razaoSocial || "SUA EMPRESA (preencha em Empresa)";
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, W, 3, "F");
  y = M;
  texto(nomeEmpresa.toUpperCase(), { tam: 13, negrito: true, espaco: 0.5 });
  const linhaEmp = [e.cnpj && `CNPJ ${cnpjFormatado(e.cnpj)}`, e.inscricaoEstadual && `IE ${e.inscricaoEstadual}`, e.inscricaoMunicipal && `IM ${e.inscricaoMunicipal}`].filter(Boolean).join("  ·  ");
  if (linhaEmp) texto(linhaEmp, { tam: 8.5, cor: 90, espaco: 0 });
  const end = [e.endereco, [e.cidade, e.uf].filter(Boolean).join("/"), e.cep && `CEP ${e.cep}`].filter(Boolean).join(" — ");
  if (end) texto(end, { tam: 8.5, cor: 90, espaco: 0 });
  const contato = [e.telefone, e.email, e.site].filter(Boolean).join("  ·  ");
  if (contato) texto(contato, { tam: 8.5, cor: 90, espaco: 0 });
  y += 2;
  doc.setDrawColor(200);
  doc.line(M, y, W - M, y);
  y += 8;

  const d = c.dados;
  const itens = d.itens.filter((i) => i.descricao.trim());
  const ref = [l.modalidade, l.numero && `nº ${l.numero}`].filter(Boolean).join(" ");

  if (c.tipo === "proposta") {
    /* ================= PROPOSTA DE PREÇOS ================= */
    texto("PROPOSTA DE PREÇOS", { tam: 15, negrito: true, alinhar: "center", espaco: 4 });
    texto(`Ao(À) ${l.orgao}${l.unidade ? ` — ${l.unidade}` : ""}`, { negrito: true, espaco: 0.5 });
    if (l.municipio) texto(`${l.municipio}${l.uf ? `/${l.uf}` : ""}`, { tam: 9, cor: 90 });
    y += 2;
    texto(`Referência: ${ref || "Licitação"}${l.processo ? ` — Processo ${l.processo}` : ""}${l.numeroControle ? ` — PNCP ${l.numeroControle}` : ""}`, { tam: 9.5 });
    texto(`Objeto: ${l.objeto || l.titulo}`, { tam: 9.5, espaco: 4 });
    texto(
      `Apresentamos nossa proposta de preços para o objeto acima, conforme especificações do edital e seus anexos${d.bdi ? `, com BDI de ${num(d.bdi)}% já incluído nos preços unitários` : ""}:`,
      { tam: 9.5, espaco: 3 },
    );

    const bdi = d.bdi || 0;
    const total = totalItens(itens, bdi);
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Item", "Descrição", "Unid.", "Qtd.", "Preço unit. (R$)", "Total (R$)"]],
      body: itens.map((i, k) => [String(k + 1), i.descricao, i.unidade, num(i.quantidade, i.quantidade % 1 ? 2 : 0), num(precoComBdi(i, bdi)), num(precoComBdi(i, bdi) * i.quantidade)]),
      foot: [[{ content: "VALOR GLOBAL", colSpan: 5, styles: { halign: "right" } }, num(total)]],
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 1.8, valign: "middle" },
      headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: "bold" },
      footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 11, halign: "center" }, 2: { cellWidth: 14, halign: "center" }, 3: { cellWidth: 16, halign: "right" }, 4: { cellWidth: 28, halign: "right" }, 5: { cellWidth: 30, halign: "right" } },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 7;

    texto(`Valor global da proposta: ${brl(total)} (${valorPorExtenso(total)}).`, { negrito: true, espaco: 4 });
    const condicoes = [
      `Validade da proposta: ${d.validadeDias || 60} (${valorPorExtenso(d.validadeDias || 60).replace(/ (real|reais)$/, "")}) dias corridos a contar da data de sua apresentação.`,
      d.prazoExecucao && `Prazo de execução/entrega: ${d.prazoExecucao}.`,
      d.condicoesPagamento && `Condições de pagamento: ${d.condicoesPagamento}.`,
      d.local && `Local de execução/entrega: ${d.local}.`,
      (e.banco || e.pix) && `Dados bancários: ${[e.banco && `Banco ${e.banco}`, e.agencia && `Agência ${e.agencia}`, e.conta && `Conta ${e.conta}`, e.pix && `PIX ${e.pix}`].filter(Boolean).join(", ")}.`,
    ].filter(Boolean) as string[];
    for (const cnd of condicoes) texto(`•  ${cnd}`, { tam: 9.5, espaco: 1 });
    y += 2;
    texto(
      "Declaramos que nos preços propostos estão incluídos todos os custos diretos e indiretos, tributos, encargos sociais, trabalhistas, previdenciários, fiscais e comerciais, taxas, fretes, seguros e quaisquer outras despesas necessárias à completa execução do objeto, e que concordamos integralmente com as condições do edital e seus anexos.",
      { tam: 9.5, espaco: 3 },
    );
    if (d.observacoes) texto(`Observações: ${d.observacoes}`, { tam: 9.5, espaco: 3 });
  } else {
    /* ================= SOLICITAÇÃO DE COTAÇÃO ================= */
    texto("SOLICITAÇÃO DE COTAÇÃO", { tam: 15, negrito: true, alinhar: "center", espaco: 4 });
    texto(`A/C: ${d.fornecedorNome || "Fornecedor"}`, { negrito: true, espaco: 0.5 });
    if (d.fornecedorEmail) texto(d.fornecedorEmail, { tam: 9, cor: 90 });
    y += 2;
    texto(
      `Prezados, solicitamos a gentileza de cotar os itens abaixo, necessários para participação na licitação ${ref || ""} do(a) ${l.orgao}${l.municipio ? ` (${l.municipio}/${l.uf})` : ""}, cujo objeto é: ${(l.objeto || l.titulo).trim().replace(/[.;\s]+$/, "")}.`,
      { tam: 9.5, espaco: 2 },
    );
    if (d.prazoResposta) texto(`Favor enviar a cotação até ${dataBR(d.prazoResposta)}.`, { tam: 9.5, negrito: true, espaco: 3 });

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Item", "Descrição / especificação", "Unid.", "Qtd.", "Preço unit. (R$)", "Total (R$)"]],
      body: itens.map((i, k) => [String(k + 1), i.descricao, i.unidade, num(i.quantidade, i.quantidade % 1 ? 2 : 0), "", ""]),
      foot: [[{ content: "TOTAL", colSpan: 5, styles: { halign: "right" } }, ""]],
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 2.2, valign: "middle", minCellHeight: 8 },
      headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: "bold" },
      footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 11, halign: "center" }, 2: { cellWidth: 14, halign: "center" }, 3: { cellWidth: 16, halign: "right" }, 4: { cellWidth: 28 }, 5: { cellWidth: 30 } },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;

    texto("Informações a preencher pelo fornecedor:", { negrito: true, tam: 9.5, espaco: 3 });
    for (const campo of ["Prazo de entrega", "Validade da cotação", "Condições de pagamento", "Frete (incluso / por conta do comprador)", "Responsável / contato"]) {
      if (y > H - 30) {
        doc.addPage();
        y = M;
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(30);
      doc.text(`${campo}:`, M, y);
      doc.setDrawColor(170);
      doc.line(M + doc.getTextWidth(`${campo}: `) + 1, y + 0.8, W - M, y + 0.8);
      y += 8;
    }
    y += 2;
    if (d.observacoes) texto(`Observações: ${d.observacoes}`, { tam: 9.5, espaco: 3 });
    texto("Desde já agradecemos e ficamos à disposição para esclarecimentos.", { tam: 9.5, espaco: 3 });
  }

  /* ---------- Local, data e assinatura (bloco de ~45 mm, nunca partido entre páginas) ---------- */
  if (y > H - 60) {
    doc.addPage();
    y = M;
  }
  y += 4;
  texto(`${e.cidade || l.municipio || ""}${e.cidade || l.municipio ? ", " : ""}${dataExtensa()}.`, { tam: 9.5, espaco: 16 });
  doc.setDrawColor(60);
  doc.line(W / 2 - 45, y, W / 2 + 45, y);
  y += 5;
  texto(e.representanteNome || "Representante legal", { tam: 9.5, negrito: true, alinhar: "center", espaco: 0 });
  const sub = [e.representanteCargo, e.representanteCpf && `CPF ${e.representanteCpf}`].filter(Boolean).join(" — ");
  if (sub) texto(sub, { tam: 8.5, cor: 90, alinhar: "center", espaco: 0 });
  texto(nomeEmpresa, { tam: 8.5, cor: 90, alinhar: "center", espaco: 0 });

  /* ---------- Rodapé ---------- */
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(140);
    doc.text(`${c.tipo === "proposta" ? "Proposta de preços" : "Solicitação de cotação"} — ${ref || l.titulo}`.slice(0, 110), M, H - 8);
    doc.text(`Página ${p} de ${paginas}`, W - M, H - 8, { align: "right" });
  }

  const base = c.tipo === "proposta" ? "proposta" : `cotacao-${nomeArquivo(d.fornecedorNome || "fornecedor")}`;
  doc.save(`${base}-${nomeArquivo(l.numero || l.id)}.pdf`);
}
