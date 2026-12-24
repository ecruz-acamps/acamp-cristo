// Proteções do navegador (as mesmas dos sistemas antigos): o sistema não abre dentro de outro site e, depois do primeiro
// acesso por HTTPS, o navegador só volta por HTTPS (o cabeçalho é ignorado no acesso por HTTP pela rede local).
const cabecalhos = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // sem includeSubDomains: o domínio raiz pode ter outros sistemas
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
];

export default {
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [{ source: "/:caminho*", headers: cabecalhos }];
  },
};
