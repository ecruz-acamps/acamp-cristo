-- Inscrição de servos: formulário público por edição e triagem.
alter table app.edicao add column servir_codigo text unique, add column servir_aberto boolean not null default false, add column servir_datas text;
grant update (servir_codigo, servir_aberto, servir_datas) on app.edicao to acamp_app;

create table app.pergunta_servir (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  ordem int not null default 100, titulo text not null check (length(titulo) between 1 and 200),
  tipo text not null check (tipo in ('TEXTO_CURTO','TEXTO_LONGO','SIM_NAO','ESCOLHA_UMA','ESCOLHA_VARIAS','NUMERO','DATA')),
  obrigatoria boolean not null default false, opcoes jsonb not null default '[]', permite_outra boolean not null default false,
  ativa boolean not null default true
);
create function app.perguntas_padrao(p_acamp uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into pergunta_servir (acampamento_id, ordem, titulo, tipo, obrigatoria, opcoes, permite_outra)
  select p_acamp, v.* from (values
    (1,'Data de nascimento','DATA',true,'[]'::jsonb,false),
    (2,'Você fez algum acampamento?','SIM_NAO',true,'[]'::jsonb,false),
    (3,'Quais setores você já serviu?','ESCOLHA_VARIAS',false,
       (select jsonb_agg(nome order by ordem, nome) from setor where acampamento_id = p_acamp),true),
    (4,'Em qual paróquia você serve?','TEXTO_CURTO',true,'[]'::jsonb,false),
    (5,'Participa de alguma pastoral?','SIM_NAO',true,'[]'::jsonb,false),
    (6,'Se sim, qual?','TEXTO_CURTO',false,'[]'::jsonb,false)) v
$$;
create or replace function app.ao_criar_acampamento() returns trigger language plpgsql security definer set search_path = app, pg_temp as
  $$ begin perform tribos_padrao(new.id); perform setores_padrao(new.id); perform perguntas_padrao(new.id); return null; end $$;
select app.perguntas_padrao(id) from app.acampamento;

create table app.candidato (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, edicao_id uuid not null,
  nome text not null, cpf text not null, dados jsonb not null,
  status text not null default 'PENDENTE' check (status in ('PENDENTE','APROVADO','RECUSADO')),
  servo_id uuid, enviado_em timestamptz not null default now(),
  unique (edicao_id, cpf),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, servo_id) references app.servo (acampamento_id, id) on delete set null (servo_id)
);
alter table app.pergunta_servir enable row level security;
alter table app.candidato enable row level security;
create policy do_tenant on app.pergunta_servir to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.candidato to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy conf_incluir on app.pergunta_servir as restrictive for insert to acamp_app with check ((select app.tem_permissao(array['*','configuracao.gerenciar'])));
create policy conf_alterar on app.pergunta_servir as restrictive for update to acamp_app using ((select app.tem_permissao(array['*','configuracao.gerenciar'])));
create policy ver on app.candidato as restrictive for select to acamp_app using ((select app.tem_permissao(array['*','quadrante.ver','quadrante.editar'])));
create policy alterar on app.candidato as restrictive for update to acamp_app using ((select app.tem_permissao(array['*','quadrante.editar'])));
grant select, insert, update on app.pergunta_servir to acamp_app;
grant select on app.candidato to acamp_app;
grant update (status, servo_id) on app.candidato to acamp_app;

create function app.servir_publico(p_slug text, p_codigo text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('acampamento', a.nome, 'edicao', e.numero || 'º ' || m.rotulo, 'aberto', e.servir_aberto, 'datas', e.servir_datas,
    'perguntas', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'titulo', q.titulo, 'tipo', q.tipo, 'obrigatoria', q.obrigatoria,
      'opcoes', q.opcoes, 'permiteOutra', q.permite_outra) order by q.ordem, q.titulo)
      from pergunta_servir q where q.acampamento_id = a.id and q.ativa), '[]'::jsonb))
  from edicao e join acampamento a on a.id = e.acampamento_id
    join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
  where a.slug = p_slug and e.servir_codigo = p_codigo and e.encerrada_em is null
$$;
-- Reenvio com o mesmo CPF atualiza; quem já foi aprovado continua aprovado.
create function app.servir_enviar(p_slug text, p_codigo text, p_nome text, p_cpf text, p_dados jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare e edicao%rowtype; v text;
begin
  select x.* into e from edicao x join acampamento a on a.id = x.acampamento_id
    where a.slug = p_slug and x.servir_codigo = p_codigo and x.servir_aberto and x.encerrada_em is null;
  if not found then return 'fechado'; end if;
  select x.numero || 'º ' || m.rotulo into v from participacao c join pre_ficha f on f.id = c.pre_ficha_id
    join edicao x on x.id = c.edicao_id join modalidade m on m.acampamento_id = x.acampamento_id and m.valor = x.modalidade
    cross join lateral (select regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g') as cpf) d
    where x.acampamento_id = e.acampamento_id and x.encerrada_em is null
      and case when length(d.cpf) = 11 then d.cpf = p_cpf else app.chave_local(f.nome_completo) = app.chave_local(p_nome) end
    limit 1;
  if found then return 'pos:' || v; end if;
  insert into candidato (acampamento_id, edicao_id, nome, cpf, dados) values (e.acampamento_id, e.id, p_nome, p_cpf, p_dados)
    on conflict (edicao_id, cpf) do update set nome = excluded.nome, dados = excluded.dados, enviado_em = now(),
      status = case when candidato.status = 'APROVADO' then 'APROVADO' else 'PENDENTE' end;
  return 'ok';
end $$;
revoke all on function app.perguntas_padrao(uuid), app.servir_publico(text,text), app.servir_enviar(text,text,text,text,jsonb) from public;
grant execute on function app.servir_publico(text,text), app.servir_enviar(text,text,text,text,jsonb) to acamp_app;
