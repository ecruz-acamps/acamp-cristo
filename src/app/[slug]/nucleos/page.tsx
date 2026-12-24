import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { acao } from "./acoes";
import { Aviso, Titulo } from "../../ui";

export default async function Nucleos({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string; ok?: string; uf?: string; cidade?: string }>;
}) {
  const { slug } = await params;
  const { erro, ok, uf = "", cidade = "" } = await searchParams;
  const ufBusca = uf.trim().toUpperCase().slice(0, 2), cidadeBusca = cidade.trim().slice(0, 100);
  const { contaId, acampamento } = await exigirAcesso(slug, "nucleos.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    nucleos: await tx`select id, nome from app.nucleo order by nome`,
    areas: await tx`select id, nucleo_id, uf, cidade, bairro from app.nucleo_area order by cidade, bairro`,
    ligados: await tx`select pn.nucleo_id, pe.id, pe.nome from app.pessoa_nucleo pn join app.pessoa pe on pe.id = pn.pessoa_id order by pe.nome`,
    bairros: !cidadeBusca ? [] : await tx`select dados->>'bairro' as bairro from app.pre_ficha
      where uf = ${ufBusca} and lower(cidade) = lower(${cidadeBusca}) and coalesce(dados->>'bairro', '') <> ''
      union select bairro from app.nucleo_area where uf = ${ufBusca} and lower(cidade) = lower(${cidadeBusca}) and bairro is not null order by 1`,
    pessoas: await tx`select distinct pe.id, pe.nome from app.pessoa pe join app.pessoa_perfil pp on pp.pessoa_id = pe.id
      join app.perfil pf on pf.id = pp.perfil_id where 'prefichas.nucleo' = any(pf.permissoes) order by pe.nome`,
  }));
  const enviar = acao.bind(null, slug);
  const x = "text-sm text-[var(--signal)]";
  return (
    <div data-tela>
      <Titulo texto="Núcleos" sub="Cada núcleo cuida das pré-fichas e fichas das suas cidades e bairros." />
      {erro && <Aviso erro>Não foi possível salvar. Confira os dados (o nome do núcleo não pode repetir).</Aviso>}
      <form action={enviar} className="flex flex-wrap gap-2 mb-6"><input type="hidden" name="acao" value="novo" />
        <input name="nome" placeholder="Nome do novo núcleo" required className="input w-full sm:w-72" /><button className="btn-primary px-4 py-2 text-sm">+ Criar núcleo</button></form>
      {!d.pessoas.length && <p className="text-sm text-[var(--ink-soft)]/70 mb-4">Para vincular um responsável, antes dê a ele o perfil “Responsável de núcleo” em Usuários.</p>}
      {ok && <Aviso>✓ Divisão salva. Os responsáveis de cada núcleo já veem as fichas dos seus bairros.</Aviso>}
      <details className="card p-4 mb-6" open={!!cidadeBusca}>
        <summary className="cursor-pointer text-sm font-medium">Dividir cidade por bairros</summary>
        <form className="mt-3 flex flex-wrap gap-2"><input name="uf" defaultValue={ufBusca} placeholder="UF" aria-label="UF" maxLength={2} required className="input w-16" />
          <input name="cidade" defaultValue={cidadeBusca} placeholder="Cidade" aria-label="Cidade" required className="input w-56" /><button className="btn-primary px-4 py-2 text-sm">Carregar bairros</button></form>
        {cidadeBusca && (
          <form action={enviar} className="mt-4 space-y-2 text-sm"><input type="hidden" name="acao" value="dividir" /><input type="hidden" name="uf" value={ufBusca} /><input type="hidden" name="cidade" value={cidadeBusca} />
            <p className="text-xs text-[var(--ink-soft)]/70">Os bairros vêm das pré-fichas recebidas. Ao salvar, esta divisão substitui o que os núcleos têm hoje nesta cidade, inclusive “cidade inteira”.</p>
            {[...d.bairros.map((b) => b.bairro as string), "", "", ""].map((b, i) => (
              <div key={`${b}-${i}`} className="flex flex-wrap gap-2"><input name="bairro" defaultValue={b} placeholder="Outro bairro" aria-label="Bairro" className="input !w-64" />
                <select name="dono" aria-label={`Núcleo de ${b || "outro bairro"}`} className="input !w-56" defaultValue={d.areas.find((x) => x.uf === ufBusca && x.cidade.toLowerCase() === cidadeBusca.toLowerCase() && x.bairro === b)?.nucleo_id ?? ""}>
                  <option value="">Sem núcleo</option>{d.nucleos.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}</select></div>))}
            <button className="btn-primary px-4 py-2 text-sm">Salvar divisão</button>
          </form>)}
      </details>
      <div className="grid gap-4 lg:grid-cols-2">
        {d.nucleos.map((n) => (
          <section key={n.id} className="card overflow-hidden">
            <div className="qd-card-head">{n.nome}</div>
            <div className="p-4 space-y-4 text-sm">
              <div>
                <h3 className="text-xs font-semibold text-[var(--ink-soft)]/70 mb-1">Cidades e bairros</h3>
                <ul className="space-y-1">
                  {d.areas.filter((a) => a.nucleo_id === n.id).map((a) => (
                    <li key={a.id}><form action={enviar} className="flex items-center justify-between gap-2"><input type="hidden" name="acao" value="tirar_area" /><input type="hidden" name="id" value={a.id} />
                      <span>{a.cidade}/{a.uf} · {a.bairro ?? "cidade inteira"}</span><button className={x}>Remover</button></form></li>
                  ))}
                </ul>
                <form action={enviar} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="acao" value="area" /><input type="hidden" name="nucleo" value={n.id} />
                  <input name="uf" placeholder="UF" aria-label="UF" maxLength={2} required className="input w-16" /><input name="cidade" placeholder="Cidade" aria-label="Cidade" required className="input w-40" />
                  <input name="bairro" placeholder="Bairro (opcional)" aria-label="Bairro" className="input w-44" /><button className="btn-link px-2">Adicionar</button></form>
              </div>
              <div className="border-t border-[var(--line)] pt-3">
                <h3 className="text-xs font-semibold text-[var(--ink-soft)]/70 mb-1">Responsáveis</h3>
                <ul className="space-y-1">
                  {d.ligados.filter((l) => l.nucleo_id === n.id).map((l) => (
                    <li key={l.id}><form action={enviar} className="flex items-center justify-between gap-2"><input type="hidden" name="acao" value="tirar_responsavel" />
                      <input type="hidden" name="nucleo" value={n.id} /><input type="hidden" name="pessoa" value={l.id} /><span>{l.nome}</span><button className={x}>Remover</button></form></li>
                  ))}
                </ul>
                <form action={enviar} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="acao" value="responsavel" /><input type="hidden" name="nucleo" value={n.id} />
                  <select name="pessoa" aria-label="Responsável" required className="input w-56"><option value="">Selecione</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
                  <button className="btn-link px-2">Vincular</button></form>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
