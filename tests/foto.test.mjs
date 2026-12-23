import { test } from "node:test";
import assert from "node:assert/strict";
import { limparJpeg } from "../src/lib/foto.mjs";

// JPEG mínimo de 64×64 com um bloco EXIF
const seg = (m, corpo) => Buffer.concat([Buffer.from([0xff, m, (corpo.length + 2) >> 8, (corpo.length + 2) & 255]), corpo]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, Buffer.from("Exif GPS secreto".padEnd(80, "."))),
  seg(0xc0, Buffer.from([8, 0, 64, 0, 64, 1, 1, 0x11, 0])), seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 3, 0xff, 0xd9])]);

test("foto: tira os metadados e recusa o que não é JPEG inteiro", () => {
  const limpa = limparJpeg(jpeg);
  assert.ok(limpa && !limpa.includes("secreto"));
  assert.equal(limparJpeg(Buffer.concat([jpeg, Buffer.from("<script>")])), null);
  assert.equal(limparJpeg(jpeg.subarray(0, jpeg.length - 2)), null);
  assert.equal(limparJpeg(Buffer.alloc(200, 1)), null);
});
