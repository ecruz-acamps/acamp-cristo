/** Chamar Evangelização: os neocampistas de uma edição entram como servos (integrantes) no setor EVANGELIZAÇÃO de outra.
 * Quem tem impedimento (geladeira, bloqueio, pós-encontros, intervalo) fica de fora e é contado. */
export async function chamarEvangelizacao(tx, a, origem, destino) {
  const [e] = await tx`select 1 from app.edicao where id = ${destino} and encerrada_em is null for update`;
  const [setor] = await tx`select id from app.setor where nome = 'EVANGELIZAÇÃO'`;
  if (!e || !setor || origem === destino) return null;
  const fichas = await tx`select f.id, f.nome_completo as nome, f.telefone, f.cidade, f.dados->>'sexo' as sexo,
      f.dados->>'bairro' as bairro, f.dados->>'logradouro' as endereco,
      nullif(regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g'), '') as cpf, p.camiseta
    from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${origem} order by f.nome_completo`;
  const r = { total: fichas.length, adicionados: 0, jaEstavam: 0, barrados: [] };
  for (const f of fichas) {
    try {
      await tx.savepoint(async (sp) => {
        // mesma pessoa: ligada à pré-ficha, mesmo CPF ou mesmo nome
        const [achada] = await sp`select id, bloqueada_em from app.pessoa where pre_ficha_id = ${f.id}
          or (${f.cpf}::text is not null and regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g') = ${f.cpf})
          or app.chave_local(nome) = app.chave_local(${f.nome})
          order by (pre_ficha_id = ${f.id}) desc nulls last limit 1`;
        const pessoa = achada ?? (await sp`insert into app.pessoa (acampamento_id, nome, celular, cidade, sexo, bairro, endereco, cpf, camiseta, pre_ficha_id)
          values (${a}, ${f.nome}, ${f.telefone}, ${f.cidade}, ${["masculino", "feminino"].includes(f.sexo) ? f.sexo : null}, ${f.bairro}, ${f.endereco}, ${f.cpf}, ${f.camiseta}, ${f.id}) returning id`)[0];
        const [ja] = await sp`select 1 from app.servo where edicao_id = ${destino} and pessoa_id = ${pessoa.id}`;
        if (ja) return void r.jaEstavam++;
        if (pessoa.bloqueada_em) throw new Error("REGRA: Pessoa bloqueada para servir.");
        await sp`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id) values (${a}, ${destino}, ${pessoa.id}, ${setor.id})`;
        r.adicionados++;
      });
    } catch (erro) {
      if (!erro.message?.startsWith("REGRA: ")) throw erro;
      r.barrados.push(`${f.nome}: ${erro.message.slice(7)}`);
    }
  }
  return r;
}
