-- Histórico de quem está no setor do coordenador: só missão, setor, função, situação e tribo (sem contato).
create or replace function app.historico_servo(p_servo uuid)
returns table (nome text, missao text, setor text, funcao text, status text, tribo text)
language sql stable security definer set search_path = app, pg_temp as $$
  select p.nome, e.numero || 'º ' || m.rotulo, t.nome, s.funcao, s.status, tr.nome
  from servo alvo join pessoa p on p.id = alvo.pessoa_id
    join servo s on s.pessoa_id = p.id
    join edicao e on e.id = s.edicao_id join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
    join setor t on t.id = s.setor_id
    left join tribo_lider l on l.servo_id = s.id left join tribo tr on tr.id = l.tribo_id
  where alvo.id = p_servo and alvo.acampamento_id = app.acampamento_atual()
    and (app.tem_permissao(array['*','quadrante.ver','quadrante.editar']) or app.meu_setor(alvo.edicao_id, alvo.setor_id))
  order by e.data_inicio nulls first, e.numero
$$;
revoke all on function app.historico_servo(uuid) from public;
grant execute on function app.historico_servo(uuid) to acamp_app;
