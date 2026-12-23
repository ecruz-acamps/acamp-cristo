import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeConceder } from "@/lib/permissoes.mjs";
import { adicionar } from "./acoes";

export default async function Usuarios({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "usuarios.gerenciar");
  const { pessoas, perfis, semLogin } = await noContexto(contaId, acampamento.id, async (tx) => ({
    pessoas: await tx`
      select pe.id, pe.nome, coalesce(string_agg(pf.nome, ', ' order by pf.nome), '') as perfis
      from app.pessoa pe left join app.pessoa_perfil pp on pp.pessoa_id = pe.id
      left join app.perfil pf on pf.id = pp.perfil_id group by pe.id order by pe.nome`,
    semLogin: await tx`select id, nome from app.pessoa where conta_id is null order by nome`,
    perfis: await tx`select id, nome, permissoes from app.perfil order by nome`,
  }));
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Usuários e perfis</h1>
    <table><thead><tr><th>Nome</th><th>Perfis</th></tr></thead>
      <tbody>{pessoas.map((p) => <tr key={p.id}><td>{p.nome}</td><td>{p.perfis}</td></tr>)}</tbody></table>
    <h2>Adicionar ou dar perfil</h2>
    <form className="col" action={adicionar.bind(null, slug)}>
      <label>Ligar a pessoa já cadastrada (ex.: servo)<select name="pessoa"><option value="">— nova pessoa —</option>{semLogin.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <input name="nome" placeholder="Nome" required />
      <input name="email" type="email" placeholder="E-mail" required />
      <input name="senha" type="password" placeholder="Senha inicial (mín. 10)" minLength={10} autoComplete="new-password" required />
      <select name="perfil">{perfis.filter((p) => podeConceder(permissoes, p.permissoes)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <button>Salvar</button>
    </form>
    <p><small>Se o e-mail já tiver conta, a senha atual é mantida.</small></p>
    {erro && <p className="erro">Não foi possível salvar. Confira os dados e o perfil.</p>}
  </>);
}
