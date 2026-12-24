import { remediosPorHorario } from "./ficha-online.mjs";
// PDF da ficha online preenchida (A4, com a selfie), trazido do sistema antigo de fichas online.
import { PDFDocument, PageSizes, StandardFonts, rgb } from "pdf-lib";

// as fontes padrão do PDF só têm o alfabeto latino (WinAnsi): acentos e ç passam; emoji e afins viram "?"
export const textoPdf = (s) => String(s).normalize("NFC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
  .replace(/…/g, "...").replace(/[\r\t]/g, " ").replace(/[^\n\x20-\x7E\u00A0-\u00FF]/gu, "?");

export function quebrarLinhas(texto, largura, medir) {
  const linhas = [];
  for (const paragrafo of textoPdf(texto).split("\n")) {
    let atual = "";
    for (const palavra of paragrafo.split(/ +/)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (medir(tentativa) <= largura) { atual = tentativa; continue; }
      if (atual) linhas.push(atual);
      atual = "";
      for (const ch of palavra) { // palavra maior que a linha: corta
        if (atual && medir(atual + ch) > largura) { linhas.push(atual); atual = ""; }
        atual += ch;
      }
    }
    linhas.push(atual);
  }
  return linhas;
}

const [LARGURA, ALTURA] = PageSizes.A4;
const MARGEM = 42;
const TEXTO = rgb(0.12, 0.16, 0.24), SUAVE = rgb(0.38, 0.42, 0.5), LINHA = rgb(0.85, 0.87, 0.9);
const dataHora = (d) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
const data = (s) => String(s ?? "").split("-").reverse().join("/");
const sim = (v) => (v ? "Sim" : "Não");
const vazio = (v) => (String(v ?? "").trim() ? String(v) : "—");
const fone = (v) => String(v ?? "").replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

export async function gerarPdfFicha(f) {
  const d = f.dados;
  const numero = String(f.numero).padStart(3, "0");
  const doc = await PDFDocument.create();
  doc.setTitle(textoPdf(`Ficha ${numero} - ${d.nome}`));
  doc.setAuthor(textoPdf(f.acampamento));
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  let pagina = doc.addPage(PageSizes.A4);
  let y = ALTURA - MARGEM;
  const garantir = (altura) => { if (y - altura < MARGEM + 20) { pagina = doc.addPage(PageSizes.A4); y = ALTURA - MARGEM; } };
  const escrever = (texto, x, size, font = fonte, color = TEXTO) => pagina.drawText(textoPdf(texto), { x, y, size, font, color });

  // cabeçalho: logo do acampamento (se houver) e selfie à direita
  let x = MARGEM;
  if (f.logo) {
    try {
      const img = await doc.embedPng(new Uint8Array(f.logo));
      const t = img.scaleToFit(56, 56);
      pagina.drawImage(img, { x, y: ALTURA - MARGEM - t.height + 6, width: t.width, height: t.height });
      x += t.width + 12;
    } catch { /* logo ilegível: sai sem ela */ }
  }
  const cabecalho = (texto, size, font, color, passo) => {
    for (const l of quebrarLinhas(texto, LARGURA - MARGEM - x - 110, (s) => font.widthOfTextAtSize(s, size))) { y -= passo; escrever(l, x, size, font, color); }
  };
  escrever(f.acampamento, x, 10, negrito, SUAVE);
  cabecalho(`Ficha de inscrição nº ${numero}`, 18, negrito, TEXTO, 22);
  cabecalho(f.edicao, 11, fonte, TEXTO, 17);
  cabecalho(`Núcleo: ${vazio(f.nucleo)}`, 10, fonte, SUAVE, 15);
  cabecalho(`Ficha online enviada em ${dataHora(f.enviadaEm)}`, 9, fonte, SUAVE, 13);
  if (f.aprovadaEm) cabecalho(`Aprovada em ${dataHora(f.aprovadaEm)}${f.aprovadaPor ? ` por ${f.aprovadaPor}` : ""}`, 9, fonte, SUAVE, 12);
  if (f.selfie) {
    try {
      const img = await doc.embedJpg(new Uint8Array(f.selfie));
      const t = img.scaleToFit(96, 128);
      pagina.drawImage(img, { x: LARGURA - MARGEM - t.width, y: ALTURA - MARGEM - t.height + 6, width: t.width, height: t.height });
    } catch { /* selfie ilegível: sai sem ela */ }
  }
  y = Math.min(y, ALTURA - MARGEM - 128) - 18;

  const colRotulo = 150, larguraValor = LARGURA - 2 * MARGEM - colRotulo;
  const secao = (titulo) => {
    garantir(40); y -= 8;
    escrever(titulo, MARGEM, 12, negrito); y -= 6;
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 0.8, color: TEXTO }); y -= 14;
  };
  // texto longo continua na página seguinte
  const linha = (rotulo, valor) => {
    const rot = quebrarLinhas(rotulo, colRotulo - 10, (s) => fonte.widthOfTextAtSize(s, 9));
    const val = quebrarLinhas(vazio(valor), larguraValor, (s) => fonte.widthOfTextAtSize(s, 10));
    for (let i = 0; i < Math.max(rot.length, val.length); i++) {
      garantir(14);
      if (rot[i]) escrever(rot[i], MARGEM, 9, fonte, SUAVE);
      if (val[i]) escrever(val[i], MARGEM + colRotulo, 10);
      y -= 12;
    }
    pagina.drawLine({ start: { x: MARGEM, y: y + 4 }, end: { x: LARGURA - MARGEM, y: y + 4 }, thickness: 0.4, color: LINHA });
    y -= 7;
  };

  secao("Dados pessoais");
  linha("Nome", d.nome);
  linha("Rede social", d.redeSocial);
  linha("Endereço", `${d.endereco}, ${d.numero_endereco} - ${d.bairro}, ${d.cidade}/${d.uf}${d.cep ? ` - CEP ${String(d.cep).replace(/(\d{5})(\d{3})/, "$1-$2")}` : ""}`);
  linha("Celular", fone(d.celular));
  linha("Telefone fixo", fone(d.telefoneFixo));
  linha("E-mail", d.email);
  linha("Nascimento", data(d.nascimento));
  linha("Altura / peso", `${d.altura ? `${String(d.altura).replace(".", ",")} m` : "-"} / ${d.peso ? `${d.peso} kg` : "-"}`);
  linha("Sexo", d.sexo === "feminino" ? "Feminino" : "Masculino");
  linha("CPF / RG", `${String(d.cpf).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")} / ${d.rg ?? "-"}`);
  secao("Vida na Igreja");
  linha("Batizado", sim(d.batizado));
  linha("1ª comunhão", sim(d.comunhao));
  linha("Crismado", sim(d.crismado));
  linha("Casou na Igreja", sim(d.casouIgreja));
  linha("Segunda união", sim(d.segundaUniao));
  linha("Movimento / pastoral", d.pastoral);
  secao("Saúde");
  linha("Toma remédio", d.remedio === "sim" ? "Sim" : "Não");
  for (const [hora, texto] of remediosPorHorario(d)) linha(`Remédio · ${hora}`, texto);
  if ("alergiaMedicacao" in d) linha("Alergia a medicamento", d.alergiaMedicacao ?? "Não");
  linha("Outras alergias", d.alergia);
  linha("Restrição médica", d.restricao);
  linha("Vício", d.vicio);
  secao("Sobre o acampamento");
  linha("Parente ou amigo", d.parente);
  linha("Quem convidou", d.quemConvidou);
  linha("Por que quer participar", d.motivo);
  linha("Camiseta", d.camiseta);
  secao("Responsáveis");
  for (const r of d.responsaveis ?? []) linha(`${r.nome} (${r.parentesco})`, fone(r.telefone));
  secao("Termos (aceite digital)");
  // o texto que a pessoa aceitou fica guardado na própria ficha
  (f.termos ?? []).forEach((t, i) => linha(`Termo ${i + 1}: aceito`, t));
  linha("Assinatura (nome digitado)", d.assinatura);
  linha("Data e hora do envio", dataHora(f.enviadaEm));

  const paginas = doc.getPages();
  paginas.forEach((p, i) => p.drawText(textoPdf(`Ficha nº ${numero} - ${d.nome} · página ${i + 1} de ${paginas.length}`),
    { x: MARGEM, y: MARGEM - 18, size: 7.5, font: fonte, color: SUAVE }));
  return doc.save();
}
