import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { PERMISSOES, podeConceder } from "@/lib/permissoes.mjs";
import { adicionar, pedido } from "./acoes";
import { gerir } from "./gerir";
import { Aviso, Titulo } from "../../ui";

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
    missoes: await tx`select e.id, e.numero || 'º ' || m.rotulo as nome, e.encerrada_em from app.edicao e join app.modalidade m on m.valor = e.modalidade
      order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`,
    pedidos: await tx`select id, nome, email from app.pedido_acesso where confirmado_em is not null order by criado_em`,
    aberto: (await tx`select cadastro_equipe from app.acampamento`)[0].cadastro_equipe,
    liberadas: await tx`select pessoa_id, edicao_id from app.pessoa_edicao`,
  }));
  const enviar = gerir.bind(null, slug);
  const concedo = d.perfis.filter((p) => podeConceder(permissoes, p.permissoes));
  const caixas = (marcadas: string[]) => PERMISSOES.filter(([c]) => podeConceder(permissoes, [c])).map(([c, rotulo]) => (
    <label key={c} className="flex items-center gap-2 text-sm"><input type="checkbox" name="p" value={c} defaultChecked={marcadas.includes(c)} /> {rotulo}</label>));
  const perigo = "text-sm text-[var(--signal)]", rotulo = "block text-sm font-medium";
  return (
    <div data-tela className="max-w-3xl">
      <Titulo texto="Usuários" sub="Quem acessa o sistema e o que cada perfil pode fazer." />
      {ok && <Aviso>✓ Salvo.</Aviso>}
      {erro && <Aviso erro>{erro === "gerir" ? "Não foi possível aplicar. Perfil em uso não se apaga; senha só é redefinida para quem existe apenas neste acampamento (mínimo de 10 caracteres)." : "Não foi possível salvar. Confira os dados e o perfil."}</Aviso>}
      {d.aberto && <p className="text-sm mb-4">Cadastro da equipe aberto em <a className="btn-link" href={`/${slug}/cadastro-equipe`}>/{slug}/cadastro-equipe</a>.</p>}
      {d.pedidos.length > 0 && (
        <div className="card p-4 mb-6 space-y-3"><h2 className="font-medium text-[var(--ink)]">Aguardando liberação</h2>
          {d.pedidos.map((p) => (
            <form key={p.id} action={pedido.bind(null, slug)} className="flex flex-wrap items-center gap-2 text-sm"><input type="hidden" name="pedido" value={p.id} />
              <span className="font-medium">{p.nome}</span><span className="text-[var(--ink-soft)]/70">{p.email}</span>
              <select name="perfil" aria-label={`Perfil de ${p.nome}`} required defaultValue="" className="input !w-56"><option value="">Escolha o perfil</option>{concedo.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select>
              <button name="acao" value="liberar" className="btn-primary px-3 py-1.5">Liberar</button>
              <button name="acao" value="recusar" formNoValidate className={perigo}>Recusar</button></form>))}
        </div>)}
      <div className="space-y-2 mb-6">
        {d.usuarios.map((u) => {
          const meus = d.vinculos.filter((v) => v.pessoa_id === u.id).map((v) => d.perfis.find((p) => p.id === v.perfil_id)!);
          const posso = u.conta_id !== contaId && meus.every((p) => podeConceder(permissoes, p.permissoes));
          return (
            <details key={u.id} className="card p-4">
              <summary className="cursor-pointer text-sm"><span className="font-medium">{u.nome}</span>{" "}
                {meus.map((p) => <span key={p.id} className="ml-1 rounded-full bg-[var(--sky)]/10 px-2 py-0.5 text-xs">{p.nome}</span>)}
                {!meus.length && <span className="text-xs text-[var(--ink-soft)]/60">sem perfil</span>}</summary>
              {!posso ? <p className="mt-2 text-xs text-[var(--ink-soft)]/70">Você não pode alterar este acesso (é o seu, ou tem mais permissões que o seu).</p> : (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap gap-3">{meus.map((p) => <form key={p.id} action={enviar}><Oculto acao="tirarperfil" pessoa={u.id} perfil={p.id} /><button className="btn-link text-sm">Tirar perfil {p.nome}</button></form>)}</div>
                  <form action={enviar} className="flex flex-wrap gap-2"><Oculto acao="senha" pessoa={u.id} />
                    <input name="senha" type="password" placeholder="Senha provisória" aria-label="Senha provisória" minLength={10} autoComplete="new-password" required className="input w-56" /><button className="btn-link px-2 text-sm">Redefinir senha</button></form>
                  {permissoes.includes("*") && !meus.some((p) => p.permissoes.includes("*")) && d.missoes.length > 0 && (
                    <form action={enviar} className="space-y-1.5"><Oculto acao="missoes" pessoa={u.id} />
                      <p className="text-sm font-medium">Missões que enxerga <span className="font-normal text-xs text-[var(--ink-soft)]/70">(nenhuma marcada = todas)</span></p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">{d.missoes.map((m) => <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="m" value={m.id} defaultChecked={d.liberadas.some((l) => l.pessoa_id === u.id && l.edicao_id === m.id)} /> {m.nome}{m.encerrada_em ? " (encerrada)" : ""}</label>)}</div>
                      <button className="btn-link text-sm">Salvar missões</button></form>)}
                  <form action={enviar}><Oculto acao="remover" pessoa={u.id} /><button className={perigo}>Remover acesso</button></form>
                </div>
              )}
            </details>
          );
        })}
      </div>
      <div className="card p-4 mb-6">
        <h2 className="font-medium text-[var(--ink)] mb-3">Adicionar ou dar perfil</h2>
        <form className="grid gap-3 sm:grid-cols-2" action={adicionar.bind(null, slug)}>
          <label className={`${rotulo} sm:col-span-2`}>Ligar a pessoa já cadastrada (ex.: servo)<select name="pessoa" className="input mt-1"><option value="">— nova pessoa —</option>{d.semLogin.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className={rotulo}>Nome<input name="nome" required className="input mt-1" /></label>
          <label className={rotulo}>E-mail<input name="email" type="email" required className="input mt-1" /></label>
          <label className={rotulo}>Senha provisória (mín. 10)<input name="senha" type="password" minLength={10} autoComplete="new-password" required className="input mt-1" /></label>
          <label className={rotulo}>Perfil<select name="perfil" className="input mt-1">{concedo.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <button className="btn-primary px-4 py-2 text-sm justify-self-start">Salvar</button>
        </form>
        <p className="mt-2 text-xs text-[var(--ink-soft)]/70">A pessoa troca a senha no primeiro acesso. Se o e-mail já tiver conta, a senha atual é mantida.</p>
      </div>
      <h2 className="font-bold mb-1">Perfis</h2>
      <p className="text-xs text-[var(--ink-soft)]/70 mb-3">O perfil Administrador pode tudo e não é alterado.</p>
      <div className="space-y-2">
        {concedo.filter((p) => p.nome !== "Administrador").map((p) => (
          <details key={p.id} className="card p-4"><summary className="cursor-pointer text-sm font-medium">{p.nome}</summary>
            <form className="mt-3 space-y-2" action={enviar}><Oculto acao="perfil" perfil={p.id} />{caixas(p.permissoes)}<button className="btn-primary px-4 py-2 text-sm">Salvar perfil</button></form>
            <form action={enviar} className="mt-2"><Oculto acao="apagarperfil" perfil={p.id} /><button className={perigo}>Apagar perfil</button></form>
          </details>
        ))}
        <details className="card p-4"><summary className="cursor-pointer text-sm font-medium">+ Novo perfil</summary>
          <form className="mt-3 space-y-2" action={enviar}><Oculto acao="novoperfil" /><input name="nome" placeholder="Nome do perfil" aria-label="Nome do perfil" required maxLength={60} className="input w-full sm:w-72" />{caixas([])}<button className="btn-primary px-4 py-2 text-sm">Criar perfil</button></form>
        </details>
      </div>
    </div>
  );
}
