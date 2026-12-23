// Pix "copia e cola" (BR Code do Banco Central) do pagamento da inscrição, configurado em Sistema › Geral e mostrado
// na ficha online com o QR Code. Puro: lê o código, confere o CRC e tira o favorecido e a chave para mostrar.


// campos do código: 2 dígitos de id + 2 de tamanho + o valor
function campos(texto) {
  const m = new Map();
  let i = 0;
  while (i < texto.length) {
    const id = texto.slice(i, i + 2);
    const n = Number(texto.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(texto.slice(i + 2, i + 4)) || i + 4 + n > texto.length) return null;
    m.set(id, texto.slice(i + 4, i + 4 + n));
    i += 4 + n;
  }
  return m;
}

export function crc16(texto) {
  let c = 0xffff;
  for (const b of new TextEncoder().encode(texto)) {
    c ^= b << 8;
    for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

function ler(codigo) {
  if (!codigo.startsWith("000201") || !/6304[0-9A-Fa-f]{4}$/.test(codigo)) return null;
  if (crc16(codigo.slice(0, -4)) !== codigo.slice(-4).toUpperCase()) return null;
  const c = campos(codigo);
  const conta = c?.get("26") ? campos(c.get("26")) : null;
  if (!c || !conta || conta.get("00")?.toLowerCase() !== "br.gov.bcb.pix" || !conta.get("01")) return null;
  const valor = c.get("54") ? Number(c.get("54")) : null;
  return {
    codigo,
    chave: conta.get("01"),
    favorecido: (c.get("59") ?? "").trim(),
    cidade: (c.get("60") ?? "").trim(),
    valor: valor !== null && Number.isFinite(valor) ? valor : null,
  };
}

// O código colado pode vir quebrado em linhas (copiado de PDF): a quebra pode ter comido um espaço ou cortado uma
// palavra. Tenta juntar cada quebra das duas formas e fica com a que fecha o CRC.
export function lerPix(bruto) {
  const texto = String(bruto ?? "").trim();
  if (!texto) return { ok: false, erro: "Cole o código Pix copia e cola." };
  const pedacos = texto.split(/\s*\r?\n\s*/);
  if (pedacos.length > 8 || texto.length > 600) return { ok: false, erro: "Código Pix inválido: cole só o código copia e cola." };
  for (let m = 0; m < 1 << (pedacos.length - 1); m++) {
    const codigo = pedacos.reduce((a, p, i) => (i === 0 ? p : a + (m & (1 << (i - 1)) ? " " : "") + p), "");
    const pix = ler(codigo);
    if (pix) return { ok: true, pix };
  }
  return { ok: false, erro: "Código Pix inválido: confira se copiou o código copia e cola inteiro (começa com 000201)." };
}

// chave para mostrar: celular +5548999990000 → (48) 99999-0000; CPF e CNPJ com pontos; e-mail e aleatória como estão
export function chaveLegivel(chave) {
  const cel = chave.match(/^\+55(\d{2})(\d{4,5})(\d{4})$/);
  if (cel) return `(${cel[1]}) ${cel[2]}-${cel[3]}`;
  if (/^\d{11}$/.test(chave)) return chave.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (/^\d{14}$/.test(chave)) return chave.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return chave;
}

// favorecido como o banco mostra (ASSOCIACAO DOS CAMPISTAS) → Associacao Dos Campistas
export const favorecidoLegivel = (nome) =>
  nome.toLowerCase().replace(/(^|\s)(\S)/g, (_, e, l) => e + l.toUpperCase()).replace(/ (Dos|Das|De|Do|Da|E) /g, (t) => t.toLowerCase());
