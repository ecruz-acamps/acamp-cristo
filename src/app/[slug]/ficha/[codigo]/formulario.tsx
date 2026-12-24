"use client";
import { useState, useTransition } from "react";
import { abrir, enviar, type Aberta } from "./acoes";
import { PreencherPorCep } from "../../../cep";
import { nnn, textoDoBotao } from "./comprovante";
import { CAMISETAS, RESPONSAVEIS, SELFIE_MAX, HORARIOS } from "@/lib/ficha-online.mjs";

// reduz a foto no aparelho: lado maior de 800 px em JPEG (também descarta localização e outros metadados)
async function comprimir(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * escala));
    c.height = Math.max(1, Math.round(img.naturalHeight * escala));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q));
      if (b && b.size <= SELFIE_MAX) return b;
    }
    throw new Error("grande");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type PixDaFicha = { codigo: string; chave: string; favorecido: string; qr: string; edicao: string; whatsapp: string | null };

function Pix({ pix, numero }: { pix: PixDaFicha; numero: string }) {
  const [copiado, setCopiado] = useState("");
  const ficha = nnn(Number(numero.replace(/\D/g, "")));
  return (
    <div className="col" style={{ maxWidth: "32rem" }}>
      <h3>Pagamento por Pix</h3>
      <img src={pix.qr} alt="QR Code do Pix" width={180} height={180} />
      <button type="button" onClick={() => navigator.clipboard.writeText(pix.codigo).then(() => setCopiado("Código copiado!"), () => setCopiado("Não deu para copiar: selecione o código abaixo."))}>Copiar código Pix</button>
      {copiado && <p role="status">{copiado}</p>}
      <p style={{ wordBreak: "break-all", userSelect: "all" }}><small>{pix.codigo}</small></p>
      <p><small>Favorecido: <strong>{pix.favorecido}</strong> · chave {pix.chave}</small></p>
      {pix.whatsapp && <p><a href={`https://wa.me/${pix.whatsapp}?text=${encodeURIComponent(textoDoBotao(ficha, pix.edicao))}`} target="_blank" rel="noopener">Enviar o comprovante pelo WhatsApp</a><br />
        <small>Envie a mensagem que já vem escrita e, em seguida, a foto ou o PDF do comprovante.</small></p>}
    </div>
  );
}

export function FichaPublica({ slug, codigo, termos, valor, pix }: { slug: string; codigo: string; termos: string[]; valor: string; pix: PixDaFicha | null }) {
  const [acesso, setAcesso] = useState<{ numero: string; senha: string; ficha: Aberta } | null>(null);
  const [erro, setErro] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [selfie, setSelfie] = useState<{ blob: Blob; url: string } | null>(null);
  const [remedio, setRemedio] = useState("");
  const [alergiaMed, setAlergiaMed] = useState("");
  const [enviada, setEnviada] = useState(false);
  const [ocupado, start] = useTransition();

  if (enviada) return (<><h2>Ficha enviada!</h2>
    <p>O seu núcleo vai conferir. Enquanto ele não aprovar, dá para entrar de novo com o mesmo número e contra-senha para corrigir.</p>
    <p>Valor da inscrição: <strong>R$ {valor}</strong>.{!pix && " Combine o pagamento com o seu núcleo."}</p>
    {pix && <Pix pix={pix} numero={acesso!.numero} />}</>);

  if (!acesso) return (
    <form className="col" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), numero = String(f.get("numero")), senha = String(f.get("senha"));
      setErro("");
      start(async () => {
        const r = await abrir(slug, codigo, numero, senha);
        if (!r.ficha) return setErro(r.erro!);
        setRemedio(String(r.ficha.dados?.remedio ?? ""));
        const d = r.ficha.dados;
        setAlergiaMed(!d || !("alergiaMedicacao" in d) ? "" : d.alergiaMedicacao ? "sim" : "nao");
        setAcesso({ numero, senha, ficha: r.ficha });
      });
    }}>
      <p>Digite o número e a contra-senha do cartão que o seu núcleo entregou.</p>
      <label>Nº da ficha<input name="numero" inputMode="numeric" required autoComplete="off" /></label>
      <label>Contra-senha<input name="senha" required autoComplete="off" autoCapitalize="characters" /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={ocupado}>{ocupado ? "Abrindo…" : "Abrir minha ficha"}</button>
    </form>
  );

  const v = (acesso.ficha.dados ?? {}) as Record<string, any>;
  const resp = (v.responsaveis ?? []) as Record<string, string>[];
  const msg = (k: string) => erros[k] && <span className="erro">{erros[k]}</span>;
  const campo = (k: string, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, valorInicial: unknown = v[k]) => (
    <label key={k}>{rotulo}<input name={k} defaultValue={String(valorInicial ?? "")} maxLength={300} {...extra} />{msg(k)}</label>);
  const marca = (k: string, rotulo: string) => (<label className="termo"><input type="checkbox" name={k} value="1" defaultChecked={!!v[k]} /> {rotulo}</label>);

  return (
    <form className="col" style={{ maxWidth: "32rem" }} onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      if (selfie) f.set("selfie", selfie.blob, "selfie.jpg");
      f.set("numero", acesso.numero); f.set("senha", acesso.senha);
      setErro(""); setErros({});
      start(async () => {
        const r = await enviar(slug, codigo, f);
        if (r.ok) { setEnviada(true); window.scrollTo({ top: 0 }); } else { setErro(r.erro!); setErros(r.erros ?? {}); }
      });
    }}>
      <p><strong>Ficha nº {acesso.numero}</strong></p>
      {acesso.ficha.motivo && <p className="erro">O núcleo pediu uma correção: {acesso.ficha.motivo}</p>}
      <h2>Dados pessoais</h2>
      {campo("nome", "Nome completo", { required: true, maxLength: 150 })}
      {campo("nascimento", "Data de nascimento", { type: "date", required: true })}
      <label>Sexo<select name="sexo" required defaultValue={v.sexo ?? ""}><option value="">—</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option></select>{msg("sexo")}</label>
      {campo("cpf", "CPF", { required: true, inputMode: "numeric" })}
      {campo("rg", "RG")}
      {campo("celular", "Celular com DDD", { required: true, inputMode: "tel" })}
      {campo("telefoneFixo", "Telefone fixo", { inputMode: "tel" })}
      {campo("email", "E-mail", { type: "email" })}
      {campo("cep", "CEP", { inputMode: "numeric" })}<PreencherPorCep />
      {campo("endereco", "Rua", { required: true })}
      {campo("numero_endereco", "Número", { required: true })}
      {campo("bairro", "Bairro", { required: true })}
      {campo("cidade", "Cidade", { required: true })}
      {campo("uf", "UF", { required: true, maxLength: 2 }, v.uf ?? "SC")}
      {campo("altura", "Altura (m)", { inputMode: "decimal" })}
      {campo("peso", "Peso (kg)", { inputMode: "decimal" })}
      {campo("redeSocial", "Perfil em rede social")}
      <label>Camiseta<select name="camiseta" required defaultValue={v.camiseta ?? ""}><option value="">Escolha</option>{CAMISETAS.map((c) => <option key={c}>{c}</option>)}</select>{msg("camiseta")}</label>

      <h2>Sua foto</h2>
      <p><small>Uma selfie de frente, sem óculos escuros. {acesso.ficha.selfie && "Já há uma foto enviada; escolha outra só para trocar."}</small></p>
      {selfie && <img className="selfie" src={selfie.url} alt="Sua selfie" />}
      <input type="file" accept="image/*" capture="user" aria-label="Selfie" onChange={async (e) => {
        const a = e.target.files?.[0];
        if (!a) return;
        try {
          const blob = await comprimir(a);
          setSelfie({ blob, url: URL.createObjectURL(blob) });
          setErros(({ selfie: _, ...resto }) => resto);
        } catch { setSelfie(null); setErros((x) => ({ ...x, selfie: "Não consegui abrir essa imagem. Use JPG ou PNG." })); }
      }} />
      {msg("selfie")}

      <h2>Vida na Igreja</h2>
      {marca("batizado", "Sou batizado(a)")}{marca("comunhao", "Fiz a 1ª comunhão")}{marca("crismado", "Sou crismado(a)")}
      {marca("casouIgreja", "Casei na Igreja")}{marca("segundaUniao", "Vivo uma segunda união")}
      {campo("pastoral", "Movimento ou pastoral de que participa (e paróquia)")}

      <h2>Saúde</h2>
      <label>Toma algum remédio?<select name="remedio" required value={remedio} onChange={(e) => setRemedio(e.target.value)}><option value="">—</option><option value="nao">Não</option><option value="sim">Sim</option></select>{msg("remedio")}</label>
      {remedio === "sim" && (<fieldset className="col"><legend>Remédios e quantidade em cada horário</legend>
        {HORARIOS.map(([k, r]) => campo(`med_${k}`, r, { maxLength: 500, placeholder: k === "jejum" ? "Ex.: Puran 50 mg, 1 comprimido" : undefined }, v.medicacao?.[k]))}
        {v.remedios && <p><small>Antes você escreveu: {v.remedios}</small></p>}
        {msg("medicacao")}</fieldset>)}
      <label>Tem alergia a algum medicamento?<select name="temAlergiaMed" required value={alergiaMed} onChange={(e) => setAlergiaMed(e.target.value)}><option value="">—</option><option value="nao">Não</option><option value="sim">Sim</option></select>{msg("temAlergiaMed")}</label>
      {alergiaMed === "sim" && campo("alergiaMedicacao", "Qual medicamento?", { required: true, maxLength: 500 })}
      {campo("alergia", "Alergia a algum alimento ou outra coisa?")}
      {campo("restricao", "Restrição médica?")}
      {campo("vicio", "Algum vício?")}

      <h2>Sobre o acampamento</h2>
      {campo("parente", "Parente ou amigo que fará este acampamento (nome e parentesco)")}
      {campo("quemConvidou", "Quem convidou você?")}
      <label>Por que quer participar?<textarea name="motivo" rows={3} required maxLength={2000} defaultValue={v.motivo ?? ""} />{msg("motivo")}</label>

      <h2>Responsáveis para contato</h2>
      {Array.from({ length: RESPONSAVEIS }, (_, i) => i + 1).map((i) => (
        <fieldset key={i} className="col"><legend>Responsável {i}{i === 1 ? "" : " (opcional)"}</legend>
          {campo(`resp${i}_nome`, "Nome", {}, resp[i - 1]?.nome)}
          {campo(`resp${i}_parentesco`, "Parentesco", {}, resp[i - 1]?.parentesco)}
          {campo(`resp${i}_telefone`, "Telefone com DDD", { inputMode: "tel" }, resp[i - 1]?.telefone)}
        </fieldset>))}

      <h2>Termos</h2>
      {termos.map((t, i) => (<div key={i}><p><small>{t}</small></p>
        <label className="termo"><input type="checkbox" name={`termo${i}`} value="1" required /> Li e concordo</label>{msg(`termo${i}`)}</div>))}
      {campo("assinatura", "Assine digitando o seu nome completo", { required: true }, "")}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar ficha"}</button>
    </form>
  );
}
