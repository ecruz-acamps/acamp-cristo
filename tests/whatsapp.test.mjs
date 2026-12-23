import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { assinaturaValida, celularesPossiveis, escolherFicha, lerEnderecoOrkesio, numeroInformado, numeroWhatsapp, tipoDoArquivo } from "../src/lib/whatsapp-regras.mjs";
import { crc16, lerPix } from "../src/lib/pix.mjs";

test("Pix: confere o CRC e lê favorecido e chave", () => {
  const corpo = "00020126330014br.gov.bcb.pix0111123456789095204000053039865802BR5907FULANO 6008PALHOCA 62070503***6304";
  const r = lerPix(corpo + crc16(corpo));
  assert.equal(r.ok, true);
  assert.deepEqual([r.pix.chave, r.pix.favorecido], ["12345678909", "FULANO"]);
  assert.equal(lerPix(corpo + "0000").ok, false);
});

test("WhatsApp: só endereço da Orkesio, números e nº da ficha", () => {
  assert.equal(lerEnderecoOrkesio("Equipe"), "https://equipe.orkesio.dev");
  assert.equal(lerEnderecoOrkesio("https://equipe.orkesio.dev/x"), "https://equipe.orkesio.dev");
  for (const ruim of ["http://10.0.0.1", "mau.exemplo.com", "a.orkesio.dev.mau.com", "u@equipe"]) assert.equal(lerEnderecoOrkesio(ruim), null);
  assert.equal(numeroWhatsapp("(48) 99999-0000"), "5548999990000");
  assert.equal(numeroWhatsapp("4833330000"), null);
  assert.deepEqual(celularesPossiveis("554899990000"), ["4899990000", "48999990000"]);
  assert.equal(numeroInformado("Comprovante da ficha nº 012 (25º Sênior)"), 12);
  assert.equal(numeroInformado("paguei 150 reais"), null);
  assert.equal(escolherFicha([{ edicao: "25º Sênior", celular: "1" }, { edicao: "3º FAC", celular: "2" }], "ficha 1 3º fac", []).edicao, "3º FAC");
  assert.equal(tipoDoArquivo(Buffer.from("<html>")), null);
});

test("webhook: assinatura certa, corpo trocado e entrega antiga", () => {
  const chave = Buffer.from("segredo-de-teste"), segredo = "whsec_" + chave.toString("base64"), agora = 1_700_000_000_000;
  const h = { id: "m1", timestamp: "1700000000", assinatura: "v1," + createHmac("sha256", chave).update("m1.1700000000.{}").digest("base64") };
  assert.equal(assinaturaValida(segredo, h, "{}", agora), true);
  assert.equal(assinaturaValida(segredo, h, "{ }", agora), false);
  assert.equal(assinaturaValida(segredo, h, "{}", agora + 600_000), false);
});

test("link de acompanhamento não leva texto digitado por quem preencheu", async () => {
  const { MENSAGENS: m } = await import("../src/lib/whatsapp-regras.mjs");
  assert.deepEqual(m.acompanhamento.campos, ["acampamento", "link"]);
  assert.ok(m.acompanhamento.padrao.includes("{link}"));
});
