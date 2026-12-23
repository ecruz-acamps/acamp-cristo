import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { acao } from "./acoes";

export default async function Nucleos({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, "nucleos.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    nucleos: await tx`select id, nome from app.nucleo order by nome`,
    areas: await tx`select id, nucleo_id, uf, cidade, bairro from app.nucleo_area order by cidade, bairro`,
    ligados: await tx`select pn.nucleo_id, pe.id, pe.nome from app.pessoa_nucleo pn join app.pessoa pe on pe.id = pn.pessoa_id order by pe.nome`,
    pessoas: await tx`select distinct pe.id, pe.nome from app.pessoa pe join app.pessoa_perfil pp on pp.pessoa_id = pe.id
      join app.perfil pf on pf.id = pp.perfil_id where 'prefichas.nucleo' = any(pf.permissoes) order by pe.nome`,
  }));
  const enviar = acao.bind(null, slug);
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Núcleos</h1>
    {erro && <p className="erro">Não foi possível salvar. Confira os dados (o nome do núcleo não pode repetir).</p>}
    <form action={enviar}><input type="hidden" name="acao" value="novo" />
      <input name="nome" placeholder="Nome do novo núcleo" required /> <button>Criar</button></form>
    {d.nucleos.map((n) => (
      <section key={n.id}>
        <h2>{n.nome}</h2>
        <h3>Cidades e bairros</h3>
        {d.areas.filter((a) => a.nucleo_id === n.id).map((a) => (
          <form key={a.id} action={enviar}><input type="hidden" name="acao" value="tirar_area" /><input type="hidden" name="id" value={a.id} />
            {a.cidade}/{a.uf} — {a.bairro ?? "cidade inteira"} <button>Remover</button></form>
        ))}
        <form action={enviar}><input type="hidden" name="acao" value="area" /><input type="hidden" name="nucleo" value={n.id} />
          <input name="uf" placeholder="UF" maxLength={2} size={3} required /> <input name="cidade" placeholder="Cidade" required />{" "}
          <input name="bairro" placeholder="Bairro (opcional)" /> <button>Adicionar</button></form>
        <h3>Responsáveis</h3>
        {d.ligados.filter((l) => l.nucleo_id === n.id).map((l) => (
          <form key={l.id} action={enviar}><input type="hidden" name="acao" value="tirar_responsavel" />
            <input type="hidden" name="nucleo" value={n.id} /><input type="hidden" name="pessoa" value={l.id} />
            {l.nome} <button>Remover</button></form>
        ))}
        <form action={enviar}><input type="hidden" name="acao" value="responsavel" /><input type="hidden" name="nucleo" value={n.id} />
          <select name="pessoa" required><option value="">Selecione</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>{" "}
          <button>Vincular</button></form>
      </section>
    ))}
    {!d.pessoas.length && <p>Para vincular alguém, antes dê a ele o perfil “Responsável de núcleo” em Usuários e perfis.</p>}
  </>);
}
