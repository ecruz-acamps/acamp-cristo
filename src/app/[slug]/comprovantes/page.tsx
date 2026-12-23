import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { nnn } from "@/lib/whatsapp-regras.mjs";
import { Aviso, Tabela, TD, Titulo } from "../../ui";
import { acaoComprovante } from "./acoes";

export default async function Comprovantes({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; aviso?: string }> }) {
  const { slug } = await params;
  const { ok, aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const gestor = permissoes.includes("*") || permissoes.includes("prefichas.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    linhas: await tx`select c.id::text, c.celular, c.nome_contato, c.texto, c.ligado_por, c.ficha_id,
        to_char(c.recebido_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as em,
        f.numero, f.edicao_id, f.dados->>'nome' as nome, f.pago_conferido_em is not null as conferido, e.numero || 'º ' || m.rotulo as edicao
      from app.comprovante c left join app.ficha_online f on f.id = c.ficha_id
      left join app.edicao e on e.id = f.edicao_id left join app.modalidade m on m.valor = e.modalidade
      order by (c.ficha_id is not null), c.recebido_em desc limit 300`,
    edicoes: await tx`select e.id, e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade
      where e.encerrada_em is null and e.ficha_codigo is not null order by e.numero desc`,
  }));
  const acao = acaoComprovante.bind(null, slug, `/${slug}/comprovantes`);
  const semFicha = d.linhas.filter((l) => !l.ficha_id), comFicha = d.linhas.filter((l) => l.ficha_id);
  const de = (l: Record<string, unknown>) => [String(l.celular).replace(/^55(\d\d)(\d{4,5})(\d{4})$/, "($1) $2-$3"), l.nome_contato].filter(Boolean).join(" · ");
  const ver = (id: string) => <a className="btn-link" href={`/${slug}/comprovantes/${id}`} target="_blank" rel="noopener">Ver</a>;
  return (
    <div data-tela>
      <Titulo texto="Comprovantes" sub="Recebidos pelo WhatsApp. O comprovante não prova que o dinheiro entrou: confira no extrato e marque o pagamento." />
      <Aviso erro={!!aviso}>{aviso ?? (ok ? "Salvo." : null)}</Aviso>
      {gestor && (<>
        <h2 className="font-semibold text-[var(--ink)] mb-2">Sem ficha ({semFicha.length})</h2>
        <Tabela colunas={["Recebido", "De", "Arquivo", "Colocar na ficha", ""]}>
          {semFicha.map((l) => (
            <tr key={l.id}><td className={`${TD} whitespace-nowrap`}>{l.em}</td><td className={TD}>{de(l)}{l.texto ? <span className="block text-xs">“{l.texto}”</span> : null}</td><td className={TD}>{ver(l.id)}</td>
              <td className={TD}><form action={acao} className="flex flex-wrap gap-2"><input type="hidden" name="acao" value="ligar" /><input type="hidden" name="comprovante" value={l.id} />
                <select name="edicao" required aria-label="Edição" className="input w-40">{d.edicoes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select>
                <input name="numero" required inputMode="numeric" placeholder="Nº" aria-label="Número da ficha" className="input w-20" /><button className="btn-link">Ligar</button></form></td>
              <td className={TD}><form action={acao}><input type="hidden" name="acao" value="apagar" /><input type="hidden" name="comprovante" value={l.id} /><button className="btn-danger-link">Apagar</button></form></td></tr>))}
        </Tabela>
      </>)}
      <h2 className="font-semibold text-[var(--ink)] mb-2">Nas fichas</h2>
      <Tabela colunas={["Recebido", "Ficha", "Arquivo", "Pagamento", ""]}>
        {comFicha.map((l) => (
          <tr key={l.id}><td className={`${TD} whitespace-nowrap`}>{l.em}</td>
            <td className={TD}><Link className="btn-link" href={`/${slug}/fichas-online/${l.edicao_id}/${l.ficha_id}`}>nº {nnn(l.numero)}</Link> {l.nome}<span className="block text-xs">{l.edicao} · {de(l)}</span></td>
            <td className={TD}>{ver(l.id)}</td>
            <td className={TD}><form action={acao}><input type="hidden" name="acao" value={l.conferido ? "desfazer" : "conferir"} /><input type="hidden" name="ficha" value={l.ficha_id} />
              <button className={l.conferido ? "btn-danger-link" : "btn-link"}>{l.conferido ? "Desfazer conferido" : "Marcar conferido"}</button></form></td>
            <td className={TD}>{gestor && <form action={acao}><input type="hidden" name="acao" value="tirar" /><input type="hidden" name="comprovante" value={l.id} /><button className="btn-danger-link">Tirar da ficha</button></form>}</td></tr>))}
      </Tabela>
      {!d.linhas.length && <p className="text-sm text-[var(--ink-soft)]/60">Nenhum comprovante recebido.</p>}
    </div>
  );
}
