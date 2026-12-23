import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { itensDoMenu } from "@/lib/menu.mjs";
import { pode } from "@/lib/permissoes.mjs";
import { Icon } from "../icones";

export default async function Painel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug);
  const itens = itensDoMenu(permissoes);
  const edicoes = !(pode(permissoes, "quadrante.ver") || pode(permissoes, "quadrante.editar")) ? [] : await noContexto(contaId, acampamento.id, (tx) => tx`
    select e.id, e.numero || 'º ' || m.rotulo as nome,
      count(s.id) filter (where s.status = 'ATIVO')::int as ativos,
      count(s.id) filter (where s.status = 'ATIVO' and s.confirmado)::int as sim,
      count(s.id) filter (where s.status = 'RECUSOU')::int as nao,
      count(s.id) filter (where s.status = 'DESISTIU')::int as desistiu,
      count(s.id) filter (where s.status = 'ATIVO' and s.cerco_hora is not null)::int as cerco,
      count(s.id) filter (where s.status = 'ATIVO' and g.pago)::int as pagos,
      (select count(*)::int from app.participacao p where p.edicao_id = e.id) as campistas
    from app.edicao e join app.modalidade m on m.valor = e.modalidade
      left join app.servo s on s.edicao_id = e.id left join app.servo_pagamento g on g.servo_id = s.id
    where e.encerrada_em is null group by e.id, m.rotulo, m.ordem order by m.ordem, e.numero desc`);
  return (<>
    <h1>{acampamento.nome}</h1>
    {edicoes.map((e) => (<section key={e.id}>
      <h2>{e.nome}</h2>
      <ul className="indicadores">
        {([["Servos que disseram sim", `${e.sim}/${e.ativos}`, "servos", "users", "--ink"], ["Disseram não", e.nao, "servos", "ban", "--signal"],
          ["Desistiram", e.desistiu, "servos", "ban", "--signal"], ["Campistas", e.campistas, "relatorios", "clipboard", "--sky"],
          ["Escalados no Cerco", `${e.cerco}/${e.ativos}`, "escala", "clock", "--purple"], ["Servos que pagaram", `${e.pagos}/${e.ativos}`, "formacao", "coin", "--success"],
        ] as const).map(([rotulo, valor, rota, icone, tom]) => (
          <li key={rotulo}><Link href={`/${slug}/${rota}/${e.id}`} style={{ "--tom": `var(${tom})` } as React.CSSProperties}>
            <i><Icon name={icone} /></i><b>{valor}</b><span>{rotulo}</span></Link></li>))}
      </ul></section>))}
    {!edicoes.length && <ul className="blocos">{itens.map(([rota, texto]) => <li key={rota}><Link href={`/${slug}/${rota}`}>{texto}</Link></li>)}</ul>}
    {!itens.length && <p>Seu login ainda não tem nenhum módulo liberado. Fale com o administrador.</p>}
  </>);
}
