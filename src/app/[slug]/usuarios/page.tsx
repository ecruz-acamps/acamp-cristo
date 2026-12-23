import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { PERMISSOES, podeConceder } from "@/lib/permissoes.mjs";
import { adicionar } from "./acoes";
import { gerir } from "./gerir";

const Oculto = (p: Record<string, string>) => <>{Object.entries(p).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;

export default async function Usuarios({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { slug } = await params;
  const { erro, ok } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "usuarios.gerenciar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    usuarios: await tx`select id, nome, conta_id from app.pessoa where conta_id is not null order by nome`,
    vinculos: await tx`select pessoa_id, perfil_id from app.pessoa_perfil`,
    semLogin: await tx`select id, nome from app.pessoa where conta_id is null order by nome`,
    perfis: await tx`select id, nome, permissoes from app.perfil order by nome`,
  }));
  const enviar = gerir.bind(null, slug);
  const concedo = d.perfis.filter((p) => podeConceder(permissoes, p.permissoes));
  const caixas = (marcadas: string[]) => PERMISSOES.filter(([c]) => podeConceder(permissoes, [c])).map(([c, rotulo]) => (
    <label key={c} className="termo"><input type="checkbox" name="p" value={c} defaultChecked={marcadas.includes(c)} /> {rotulo}</label>));
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Usuários e perfis</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {erro && <p className="erro">{erro === "gerir" ? "Não foi possível aplicar. Perfil em uso não se apaga; senha só é redefinida para quem existe apenas neste acampamento (mínimo de 10 caracteres)." : "Não foi possível salvar. Confira os dados e o perfil."}</p>}
    {d.usuarios.map((u) => {
      const meus = d.vinculos.filter((v) => v.pessoa_id === u.id).map((v) => d.perfis.find((p) => p.id === v.perfil_id)!);
      const posso = u.conta_id !== contaId && meus.every((p) => podeConceder(permissoes, p.permissoes));
      return (<details key={u.id}>
        <summary>{u.nome} · {meus.map((p) => p.nome).join(", ") || "sem perfil"}</summary>
        {!posso ? <p><small>Você não pode alterar este acesso (é o seu, ou tem mais permissões que o seu).</small></p> : (<>
          {meus.map((p) => <form key={p.id} action={enviar}><Oculto acao="tirarperfil" pessoa={u.id} perfil={p.id} /><button>Tirar perfil {p.nome}</button></form>)}
          <form action={enviar}><Oculto acao="senha" pessoa={u.id} />
            <input name="senha" type="password" placeholder="Senha provisória" minLength={10} autoComplete="new-password" required /> <button>Redefinir senha</button></form>
          <form action={enviar}><Oculto acao="remover" pessoa={u.id} /><button>Remover acesso</button></form>
        </>)}
      </details>);
    })}
    <h2>Adicionar ou dar perfil</h2>
    <form className="col" action={adicionar.bind(null, slug)}>
      <label>Ligar a pessoa já cadastrada (ex.: servo)<select name="pessoa"><option value="">— nova pessoa —</option>{d.semLogin.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <input name="nome" placeholder="Nome" required />
      <input name="email" type="email" placeholder="E-mail" required />
      <input name="senha" type="password" placeholder="Senha provisória (mín. 10)" minLength={10} autoComplete="new-password" required />
      <select name="perfil">{concedo.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <button>Salvar</button>
    </form>
    <p><small>A pessoa troca a senha no primeiro acesso. Se o e-mail já tiver conta, a senha atual é mantida.</small></p>
    <h2>Perfis</h2>
    <p><small>O perfil Administrador pode tudo e não é alterado.</small></p>
    {concedo.filter((p) => p.nome !== "Administrador").map((p) => (
      <details key={p.id}><summary>{p.nome}</summary>
        <form className="col" action={enviar}><Oculto acao="perfil" perfil={p.id} />{caixas(p.permissoes)}<button>Salvar perfil</button></form>
        <form action={enviar}><Oculto acao="apagarperfil" perfil={p.id} /><button>Apagar perfil</button></form>
      </details>
    ))}
    <details><summary>Novo perfil</summary>
      <form className="col" action={enviar}><Oculto acao="novoperfil" /><input name="nome" placeholder="Nome do perfil" required maxLength={60} />{caixas([])}<button>Criar perfil</button></form>
    </details>
  </>);
}
