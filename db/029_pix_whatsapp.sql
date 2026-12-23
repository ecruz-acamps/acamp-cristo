-- Pix, avisos pelo WhatsApp (Orkesio) e comprovantes, cada acampamento com a sua conta.
create table app.integracao (
  acampamento_id uuid primary key references app.acampamento on delete cascade,
  pix text, wa_url text, wa_token text, wa_inbox text, wa_ativo boolean not null default false,
  wa_numero text, wa_webhook_id text, wa_segredo text, modelos jsonb not null default '{}'
);
alter table app.integracao enable row level security;
create policy configura on app.integracao to acamp_app
  using (acampamento_id = app.acampamento_atual() and (select app.tem_permissao(array['*','configuracao.gerenciar'])))
  with check (acampamento_id = app.acampamento_atual() and (select app.tem_permissao(array['*','configuracao.gerenciar'])));
grant select, insert, update on app.integracao to acamp_app;
-- o servidor precisa ler fora de uma sessão (ficha pública, webhook); nada disto vai para o navegador
create function app.integracao_de(p_acamp uuid) returns setof app.integracao language sql stable security definer set search_path = app, pg_temp as
  $$ select * from integracao where acampamento_id = p_acamp $$;

alter table app.ficha_online add column pago_conferido_em timestamptz, add column pago_conferido_por uuid;
grant update (pago_conferido_em, pago_conferido_por) on app.ficha_online to acamp_app;

create table app.comprovante (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null references app.acampamento on delete cascade,
  ficha_id uuid,
  celular text not null, nome_contato text, mensagem_id text not null,
  tipo text not null check (tipo in ('application/pdf','image/jpeg','image/png','image/webp')),
  texto text, dados bytea not null check (octet_length(dados) between 1 and 8388608),
  ligado_por text, recebido_em timestamptz not null default now(),
  unique (acampamento_id, mensagem_id),
  foreign key (acampamento_id, ficha_id) references app.ficha_online (acampamento_id, id) on delete set null (ficha_id)
);
create table app.comprovante_contexto (
  acampamento_id uuid not null references app.acampamento on delete cascade, celular text not null,
  ficha_id uuid not null references app.ficha_online on delete cascade, informado_em timestamptz not null default now(),
  primary key (acampamento_id, celular)
);
alter table app.comprovante enable row level security;
alter table app.comprovante_contexto enable row level security;
create policy do_tenant on app.comprovante to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy quem on app.comprovante as restrictive to acamp_app
  using ((select app.tem_permissao(array['*','prefichas.editar'])) or exists (select 1 from app.ficha_online f where f.id = ficha_id));
create policy ligar on app.comprovante as restrictive for update to acamp_app using ((select app.tem_permissao(array['*','prefichas.editar'])))
  with check ((select app.tem_permissao(array['*','prefichas.editar'])));
create policy apagar on app.comprovante as restrictive for delete to acamp_app using (ficha_id is null and (select app.tem_permissao(array['*','prefichas.editar'])));
grant select, delete on app.comprovante to acamp_app;
grant update (ficha_id, ligado_por) on app.comprovante to acamp_app;

-- o número liberado pode ir para outra pessoa: solta o comprovante e o pagamento
create or replace function app.ficha_liberar(p_id uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from ficha_selfie where ficha_id = p_id;
  delete from comprovante_contexto where ficha_id = p_id;
  update comprovante set ficha_id = null, ligado_por = 'ficha liberada por desistência' where ficha_id = p_id;
  update ficha_online set status = 'DISPONIVEL', dados = null, termos_aceitos = null, enviada_em = null, motivo_devolucao = null,
    aprovada_em = null, aprovada_por = null, pre_ficha_id = null, pago_conferido_em = null, pago_conferido_por = null where id = p_id;
$$;

-- ---------- o que o webhook precisa (sem sessão) ----------
create view app.ficha_resumo as
  select f.id, f.acampamento_id, f.numero, f.status, f.nucleo_id, f.enviada_em, f.dados->>'nome' as nome,
    regexp_replace(coalesce(f.dados->>'celular',''), '[^0-9]', '', 'g') as celular,
    e.numero || 'º ' || m.rotulo as edicao, e.id as edicao_id, e.ficha_aberta and e.encerrada_em is null as aberta
  from app.ficha_online f join app.edicao e on e.id = f.edicao_id
    join app.modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade;
create function app.comp_fichas(p_acamp uuid, p_numero int, p_celulares text[])
returns table (id uuid, numero int, edicao text, celular text) language sql stable security definer set search_path = app, pg_temp as $$
  select id, numero, edicao, celular from ficha_resumo where acampamento_id = p_acamp and status <> 'DISPONIVEL'
    and case when p_numero is not null then numero = p_numero and aberta
             else celular = any(p_celulares) and enviada_em > now() - interval '180 days' end
  order by enviada_em desc
$$;
create function app.comp_contexto(p_acamp uuid, p_celular text) returns table (id uuid, numero int, edicao text)
language sql stable security definer set search_path = app, pg_temp as $$
  select f.id, f.numero, f.edicao from comprovante_contexto c join ficha_resumo f on f.id = c.ficha_id
  where c.acampamento_id = p_acamp and c.celular = p_celular and c.informado_em > now() - interval '48 hours' and f.status <> 'DISPONIVEL'
$$;
create function app.comp_gravar(p_acamp uuid, p_ficha uuid, p_celular text, p_nome text, p_mensagem text, p_tipo text, p_texto text, p_dados bytea, p_como text)
returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into comprovante (acampamento_id, ficha_id, celular, nome_contato, mensagem_id, tipo, texto, dados, ligado_por)
  values (p_acamp, (select id from ficha_online where id = p_ficha and acampamento_id = p_acamp), p_celular, p_nome, p_mensagem, p_tipo, p_texto, p_dados, p_como)
  on conflict (acampamento_id, mensagem_id) do nothing;
  return found;
end $$;
create function app.comp_existe(p_acamp uuid, p_mensagem text) returns boolean language sql stable security definer set search_path = app, pg_temp as
  $$ select exists (select 1 from comprovante where acampamento_id = p_acamp and mensagem_id = p_mensagem) $$;
-- "ficha 12": guarda para o próximo arquivo e liga os que chegaram sem ficha nas últimas 48 h
create function app.comp_informar(p_acamp uuid, p_celular text, p_ficha uuid) returns table (pendentes int, ligados int)
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_p int; v_l int := 0;
begin
  select count(*) into v_p from comprovante where acampamento_id = p_acamp and celular = p_celular and ficha_id is null and recebido_em > now() - interval '48 hours';
  if exists (select 1 from ficha_online where id = p_ficha and acampamento_id = p_acamp) then
    insert into comprovante_contexto (acampamento_id, celular, ficha_id) values (p_acamp, p_celular, p_ficha)
      on conflict (acampamento_id, celular) do update set ficha_id = excluded.ficha_id, informado_em = now();
    update comprovante set ficha_id = p_ficha, ligado_por = 'nº informado na conversa'
      where acampamento_id = p_acamp and celular = p_celular and ficha_id is null and recebido_em > now() - interval '48 hours';
    get diagnostics v_l = row_count;
  end if;
  return query select v_p, v_l;
end $$;

-- ---------- avisos ----------
create function app.wa_ficha(p_acamp uuid, p_ficha uuid) returns table (numero int, nome text, edicao text, edicao_id uuid, celular text, nucleo text, motivo text)
language sql stable security definer set search_path = app, pg_temp as $$
  select r.numero, r.nome, r.edicao, r.edicao_id, r.celular, n.nome, f.motivo_devolucao
  from ficha_resumo r join ficha_online f on f.id = r.id join nucleo n on n.id = r.nucleo_id where r.id = p_ficha and r.acampamento_id = p_acamp
$$;
create function app.wa_coordenadores(p_acamp uuid, p_ficha uuid) returns table (celular text)
language sql stable security definer set search_path = app, pg_temp as $$
  select distinct p.celular from ficha_online f
    join pessoa_nucleo pn on pn.nucleo_id = f.nucleo_id
    join pessoa p on p.id = pn.pessoa_id and p.acampamento_id = f.acampamento_id
    join pessoa_perfil pp on pp.pessoa_id = p.id join perfil pf on pf.id = pp.perfil_id
  where f.id = p_ficha and f.acampamento_id = p_acamp and 'prefichas.nucleo' = any(pf.permissoes) and p.celular is not null
$$;
create function app.wa_registrar(p_acamp uuid, p_acao text, p_detalhe jsonb) returns void language sql security definer set search_path = app, pg_temp as
  $$ insert into auditoria (acampamento_id, conta_id, acao, detalhe) values (p_acamp, app.conta_atual(), p_acao, p_detalhe) $$;

do $$ declare f text; begin
  foreach f in array array['integracao_de(uuid)','comp_fichas(uuid,int,text[])','comp_contexto(uuid,text)',
    'comp_gravar(uuid,uuid,text,text,text,text,text,bytea,text)','comp_existe(uuid,text)','comp_informar(uuid,text,uuid)',
    'wa_ficha(uuid,uuid)','wa_coordenadores(uuid,uuid)','wa_registrar(uuid,text,jsonb)'] loop
    execute format('revoke all on function app.%s from public', f);
    execute format('grant execute on function app.%s to acamp_app', f);
  end loop;
end $$;
grant execute on function app.ficha_achar(text,text,int,text) to acamp_app;

create function app.edicao_link(p_acamp uuid, p_edicao uuid) returns table (ficha_codigo text) language sql stable security definer set search_path = app, pg_temp as
  $$ select ficha_codigo from edicao where id = p_edicao and acampamento_id = p_acamp $$;
revoke all on function app.edicao_link(uuid, uuid) from public;
grant execute on function app.edicao_link(uuid, uuid) to acamp_app;
