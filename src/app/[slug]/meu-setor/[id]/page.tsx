import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { compararServos } from "@/lib/ordem.mjs";
import { Escolha, Respostas } from "../../servos/[id]/controles";
import { Chamar, Foto } from "../../servos/[id]/extras";
import { TD, Tabela, Titulo } from "../../../ui";

const TAMANHOS: [string, string][] = [["", "—"], ...["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"].map((t) => [t, t] as [string, string])];

export default async function MeuSetor({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.setor");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    const meus = await tx`select distinct s.setor_id::text as id, t.nome from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where p.conta_id = ${contaId} and s.edicao_id = ${id} and s.funcao in ('COORDENADOR','AUXILIAR') and s.status = 'ATIVO'`;
    return { e, meus,
      servos: meus.length ? await tx`select s.id, s.setor_id::text as setor, s.funcao, s.status, s.confirmado, s.motivo, s.ordem, p.id as pessoa_id, p.nome, p.celular, p.camiseta
        from app.servo s join app.pessoa p on p.id = s.pessoa_id where s.edicao_id = ${id} and s.setor_id::text = any(${meus.map((m) => m.id as string)})` : [],
      fotos: new Set((await tx`select app.pessoas_com_foto()::text as id`).map((x) => x.id as string)),
    };
  });
  if (!d) notFound();
  const missao = `${d.e.numero}º ${d.e.rotulo}`, aberta = !d.e.encerrada_em;
  if (!d.meus.length) return (<div data-tela className="max-w-2xl"><Titulo texto="Meu setor" sub={missao} />
    <p className="text-sm text-[var(--ink-soft)]/70">Você não está como coordenador ou auxiliar de nenhum setor nesta missão. Peça ao administrador para incluir você no quadrante.</p></div>);

  const tabela = (lista: any[], setor: string) => (
    <Tabela colunas={["Nome", "Função", "Celular", "Camiseta", "Vai servir?", ""]}>
      {lista.map((s) => {
        let fone = String(s.celular ?? "").replace(/\D/g, "");
        if (fone.length === 10 || fone.length === 11) fone = `55${fone}`;
        return (<tr key={s.id}>
          <td className={TD}><span className="flex items-center gap-2.5"><Foto slug={slug} pessoa={s.pessoa_id} nome={s.nome} tem={d.fotos.has(s.pessoa_id)} />
            <Link href={`/${slug}/meu-setor/${id}/${s.id}`} className="btn-link">{s.nome}</Link></span></td>
          <td className={TD}>{s.funcao}</td>
          <td className={TD}>{fone.length >= 12 ? <a className="btn-link" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${fone}?text=${encodeURIComponent(`Olá,\nTudo bem?\nFalo com ${s.nome}?`)}`}>{s.celular}</a> : s.celular || "—"}</td>
          <td className={TD}><Escolha onde={{ slug, edicao: id, servo: s.id }} campo="camiseta" valorInicial={s.camiseta ?? ""} desativado={!aberta} opcoes={TAMANHOS} /></td>
          <td className={TD}>{aberta ? <div className="flex flex-wrap items-center gap-1"><Respostas onde={{ slug, edicao: id, servo: s.id }} confirmado={s.confirmado} nome={s.nome} editar={false} /></div> : s.status.toLowerCase()}
            {s.motivo && <div className="text-xs text-[var(--signal)]">{s.motivo}</div>}</td>
          <td className={TD}>{aberta && <Chamar nome={s.nome} missao={missao} setor={setor} />}</td>
        </tr>);
      })}
    </Tabela>);

  return (
    <div data-tela>
      {d.meus.map((meu) => {
        const lista = d.servos.filter((s) => s.setor === meu.id).sort(compararServos);
        const vao = lista.filter((s) => s.status === "ATIVO"), nao = lista.filter((s) => s.status !== "ATIVO");
        return (<section key={meu.id} className="mb-10">
          <Titulo texto="Meu setor" sub={`${meu.nome} · ${missao} · ${vao.length} ${vao.length === 1 ? "servo" : "servos"}`} />
          {tabela(vao, meu.nome)}
          {nao.length > 0 && <details className="mt-4"><summary className="cursor-pointer text-sm">Não vão servir ({nao.length})</summary><div className="mt-3">{tabela(nao, meu.nome)}</div></details>}
        </section>);
      })}
    </div>
  );
}
