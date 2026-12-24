import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { eu, SENHA_MIN } from "@/lib/participante";
import { CampoFoto } from "../../foto-campo";
import { Situacao } from "../situacao";
import { chavesPush } from "@/lib/avisos.mjs";
import { criar, desistir, desligarAvisos, entrar, foto, ligarAvisos, sair, salvar, trocarSenha } from "./acoes";
import { Avisos } from "./avisos";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { robots: { index: false, follow: false }, manifest: `/${(await params).slug}/app.webmanifest?p=1` };
}

const ERROS: Record<string, string> = {
  entrar: "CPF/e-mail ou senha incorretos. Depois de 5 erros, aguarde 15 minutos.",
  dados: "Confira o CPF e o e-mail.", senha: `A senha precisa ter de ${SENHA_MIN} a 200 caracteres.`,
  existe: "Já existe uma conta com este CPF ou e-mail. Entre com a sua senha ou use \"Esqueci minha senha\".",
  muitos: "Muitas tentativas. Tente novamente mais tarde.", atual: "A senha atual está incorreta.",
  foto: "Não consegui usar essa foto. Escolha outra.",
};

export default async function MinhaConta({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string; r?: string }>;
}) {
  const { slug } = await params;
  const { erro, r } = await searchParams;
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) notFound();
  const c = await eu(slug);
  const aviso = erro && ERROS[erro] ? <p className="erro">{ERROS[erro]}</p> : null;

  if (!c) return (<>
    <h1>{camp.nome}</h1>
    {aviso}
    {r === "redefinida" && <p><strong>Senha criada.</strong> Entre abaixo.</p>}
    <h2>Entrar</h2>
    <form className="col" action={entrar.bind(null, slug)}>
      <label>CPF ou e-mail<input name="login" required maxLength={200} autoComplete="username" /></label>
      <label>Senha<input name="senha" type="password" required maxLength={200} autoComplete="current-password" /></label>
      <button>Entrar</button>
      <Link href={`/${slug}/minha-conta/esqueci`}>Esqueci minha senha</Link>
    </form>
    <h2>Criar conta</h2>
    <form className="col" action={criar.bind(null, slug)}>
      <p>Cada conta é de uma pessoa. Com ela você faz a pré-ficha e acompanha a sua posição.</p>
      <label>CPF<input name="cpf" required inputMode="numeric" maxLength={14} /></label>
      <label>E-mail<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      <label>Senha (mínimo {SENHA_MIN})<input name="senha" type="password" required minLength={SENHA_MIN} maxLength={200} autoComplete="new-password" /></label>
      <button>Criar conta</button>
    </form>
  </>);

  const [f] = c.acesso ? await db()`select * from app.acomp_ver(${slug}, ${c.acesso})` : [];
  const [{ temFoto }] = await db()`select app.part_foto(${slug}, ${c.sessao}) is not null as "temFoto"`;
  const [{ avisos }] = await db()`select app.part_avisos_ligados(${slug}) as avisos`;
  const chave = avisos ? (await chavesPush(db())).publica : null;
  const ativa = ["aguardando", "em_contato", "confirmado"].includes(c.status ?? "");
  return (<>
    <h1>{camp.nome}</h1>
    <p>{c.email}</p>
    {aviso}
    {r === "senha" && <p><strong>Senha trocada.</strong></p>}
    {f ? <Situacao f={f} r={r} salvar={salvar.bind(null, slug)} desistir={desistir.bind(null, slug)} />
      : <p>Você ainda não tem pré-ficha nesta conta. Se já fez uma, abra o link de acompanhamento e toque em &quot;Guardar na minha conta&quot;, ou fale com a coordenação.</p>}
    {!ativa && <p><Link href={`/${slug}/inscricao`}><strong>Fazer pré-ficha</strong></Link></p>}
    {f && (<>
      <h2>Sua foto</h2>
      {temFoto && <img src={`/${slug}/minha-conta/foto`} alt="Sua foto" width={96} height={128} style={{ objectFit: "cover", borderRadius: 8 }} />}
      <form className="col" action={foto.bind(null, slug)}><CampoFoto rotulo={temFoto ? "Trocar a foto" : "Enviar uma foto (só a equipe vê)"} required /><button>Salvar foto</button></form>
      {temFoto && <form className="col" action={foto.bind(null, slug)}><button name="acao" value="remover">Remover foto</button></form>}
    </>)}
    {chave && <Avisos chave={chave} ligar={ligarAvisos.bind(null, slug)} desligar={desligarAvisos.bind(null, slug)} />}
    <h2>Trocar senha</h2>
    <form className="col" action={trocarSenha.bind(null, slug)}>
      <label>Senha atual<input name="atual" type="password" required autoComplete="current-password" /></label>
      <label>Nova senha<input name="nova" type="password" required minLength={SENHA_MIN} autoComplete="new-password" /></label>
      <button>Trocar senha</button>
    </form>
    <form className="col" action={sair.bind(null, slug)}><button>Sair</button></form>
  </>);
}
