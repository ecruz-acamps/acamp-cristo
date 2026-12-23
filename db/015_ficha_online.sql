-- Ficha online: o núcleo entrega um cartão (nº + contra-senha), a pessoa preenche e o núcleo aprova.
alter table app.acampamento add column termos_ficha jsonb not null default '[
 "Declaro que as informações de saúde são verdadeiras e autorizo que sejam usadas para o meu cuidado durante o acampamento.",
 "Autorizo o uso dos meus dados e da minha foto pela organização do acampamento e pelo responsável do meu núcleo, somente para fins do acampamento.",
 "Autorizo o uso da minha imagem em registros e divulgações do acampamento."
]'::jsonb check (jsonb_typeof(termos_ficha) = 'array');
grant update (termos_ficha) on app.acampamento to acamp_app;

alter table app.edicao add column ficha_codigo text unique, add column ficha_aberta boolean not null default false;
grant update (ficha_codigo, ficha_aberta) on app.edicao to acamp_app;

create table app.ficha_online (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, edicao_id uuid not null,
  numero int not null check (numero between 1 and 9999),
  nucleo_id uuid not null,
  contra_senha text not null,
  status text not null default 'DISPONIVEL' check (status in ('DISPONIVEL','ENVIADA','DEVOLVIDA','APROVADA')),
  dados jsonb, termos_aceitos jsonb, enviada_em timestamptz,
  motivo_devolucao text, aprovada_em timestamptz, aprovada_por uuid,
  pre_ficha_id bigint,
  unique (edicao_id, numero), unique (acampamento_id, id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, nucleo_id) references app.nucleo (acampamento_id, id),
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete set null (pre_ficha_id)
);
create table app.ficha_selfie (
  ficha_id uuid primary key, acampamento_id uuid not null,
  dados bytea not null check (length(dados) <= 307200),
  foreign key (acampamento_id, ficha_id) references app.ficha_online (acampamento_id, id) on delete cascade
);

-- Dados de saúde: só quem edita pré-fichas ou o responsável do próprio núcleo.
create function app.ficha_pode(p_nucleo uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.tem_permissao(array['*','prefichas.editar']) or (app.tem_permissao(array['prefichas.nucleo']) and exists (
    select 1 from pessoa p join pessoa_nucleo pn on pn.pessoa_id = p.id
    where p.conta_id = app.conta_atual() and p.acampamento_id = app.acampamento_atual() and pn.nucleo_id = p_nucleo))
$$;
alter table app.ficha_online enable row level security;
alter table app.ficha_selfie enable row level security;
create policy do_tenant on app.ficha_online to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.ficha_selfie to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy nucleo on app.ficha_online as restrictive to acamp_app using (app.ficha_pode(nucleo_id));
create policy incluir on app.ficha_online as restrictive for insert to acamp_app with check ((select app.tem_permissao(array['*','prefichas.editar'])));
create policy apagar on app.ficha_online as restrictive for delete to acamp_app using ((select app.tem_permissao(array['*','prefichas.editar'])));
create policy nucleo on app.ficha_selfie as restrictive to acamp_app using (exists (select 1 from app.ficha_online f where f.id = ficha_id));
grant select, insert, delete on app.ficha_online to acamp_app;
grant update (status, motivo_devolucao, contra_senha) on app.ficha_online to acamp_app;
grant select on app.ficha_selfie to acamp_app;

-- ---------- página pública ----------
create function app.ficha_publica(p_slug text, p_codigo text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', a.id, 'acampamento', a.nome, 'edicao', e.numero || 'º ' || m.rotulo,
    'aberta', e.ficha_aberta, 'valor', e.valor_campista, 'termos', a.termos_ficha)
  from edicao e join acampamento a on a.id = e.acampamento_id
    join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
  where a.slug = p_slug and e.ficha_codigo = p_codigo and e.encerrada_em is null
$$;
create function app.ficha_achar(p_slug text, p_codigo text, p_numero int, p_contra text) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select f.id from ficha_online f join edicao e on e.id = f.edicao_id join acampamento a on a.id = f.acampamento_id
  where a.slug = p_slug and e.ficha_codigo = p_codigo and e.ficha_aberta and e.encerrada_em is null
    and f.numero = p_numero and f.contra_senha = p_contra
$$;
create function app.ficha_abrir(p_slug text, p_codigo text, p_numero int, p_contra text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('status', f.status, 'dados', case when f.status <> 'APROVADA' then f.dados end,
    'motivo', f.motivo_devolucao, 'selfie', exists (select 1 from ficha_selfie s where s.ficha_id = f.id))
  from ficha_online f where f.id = app.ficha_achar(p_slug, p_codigo, p_numero, p_contra)
$$;
create function app.ficha_enviar(p_slug text, p_codigo text, p_numero int, p_contra text, p_dados jsonb, p_selfie bytea) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare f ficha_online%rowtype; v_termos jsonb;
begin
  select * into f from ficha_online where id = app.ficha_achar(p_slug, p_codigo, p_numero, p_contra);
  if not found then return 'fechada'; end if;
  perform 1 from edicao where id = f.edicao_id for update; -- um envio por vez: o CPF não repete
  select * into f from ficha_online where id = f.id for update;
  if f.status = 'APROVADA' then return 'aprovada'; end if;
  if p_selfie is null and not exists (select 1 from ficha_selfie where ficha_id = f.id) then return 'selfie'; end if;
  if exists (select 1 from ficha_online o where o.edicao_id = f.edicao_id and o.id <> f.id and o.dados->>'cpf' = p_dados->>'cpf')
     or exists (select 1 from participacao p join pre_ficha x on x.id = p.pre_ficha_id where p.edicao_id = f.edicao_id
                and p.numero is distinct from f.numero and regexp_replace(coalesce(x.dados->>'cpf',''), '[^0-9]', '', 'g') = p_dados->>'cpf') then
    return 'cpf';
  end if;
  select termos_ficha into v_termos from acampamento where id = f.acampamento_id;
  update ficha_online set status = 'ENVIADA', dados = p_dados, termos_aceitos = v_termos, enviada_em = now(), motivo_devolucao = null where id = f.id;
  if p_selfie is not null then
    insert into ficha_selfie values (f.id, f.acampamento_id, p_selfie) on conflict (ficha_id) do update set dados = excluded.dados;
  end if;
  return 'ok';
end $$;

-- ---------- conferência pelo núcleo ----------
-- Aprovar põe a pessoa na edição com o mesmo nº. Roda como dono porque o responsável não inclui pré-fichas.
create function app.ficha_aprovar(p_id uuid) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare f ficha_online%rowtype; e edicao%rowtype; d jsonb; v bigint;
begin
  select * into f from ficha_online where id = p_id and acampamento_id = app.acampamento_atual() and app.ficha_pode(nucleo_id);
  if not found then return 'negado'; end if;
  select * into e from edicao where id = f.edicao_id for update;
  select * into f from ficha_online where id = p_id for update;
  if e.encerrada_em is not null then return 'encerrada'; end if;
  if f.status <> 'ENVIADA' then return 'situacao'; end if;
  d := f.dados;
  if exists (select 1 from participacao where edicao_id = e.id and numero = f.numero) then return 'numero'; end if;
  select id into v from pre_ficha where acampamento_id = f.acampamento_id and modalidade = e.modalidade
    and lower(nome_completo) = lower(d->>'nome') and data_nascimento = (d->>'nascimento')::date
    and status in ('aguardando','em_contato','confirmado') order by entrada_fila_em limit 1;
  if v is not null and exists (select 1 from participacao p join edicao x on x.id = p.edicao_id where p.pre_ficha_id = v and x.encerrada_em is null) then
    return 'ja';
  end if;
  if v is null then
    insert into pre_ficha (acampamento_id, modalidade, status, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos)
    values (f.acampamento_id, e.modalidade, 'confirmado', d->>'nome', (d->>'nascimento')::date, d->>'celular', d->>'email', d->>'cidade', d->>'uf',
      jsonb_build_object('sexo', d->>'sexo', 'cpf', d->>'cpf', 'bairro', d->>'bairro', 'logradouro', d->>'endereco', 'origem', 'online'),
      f.termos_aceitos) returning id into v;
  else
    update pre_ficha set status = 'confirmado', recusas_seguidas = 0, telefone = d->>'celular',
      dados = dados || jsonb_build_object('sexo', d->>'sexo', 'cpf', d->>'cpf') where id = v;
  end if;
  insert into participacao (acampamento_id, edicao_id, pre_ficha_id, numero, nucleo_id, altura, peso, camiseta)
    values (f.acampamento_id, e.id, v, f.numero, f.nucleo_id, (d->>'altura')::numeric, (d->>'peso')::numeric, d->>'camiseta');
  insert into pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
    values (f.acampamento_id, v, 'acampamento', 'Ficha online aprovada: edição ' || e.numero);
  update ficha_online set status = 'APROVADA', pre_ficha_id = v, aprovada_em = now(), aprovada_por = app.conta_atual() where id = f.id;
  insert into auditoria (acampamento_id, conta_id, acao, detalhe)
    values (f.acampamento_id, app.conta_atual(), 'ficha_online.aprovar', jsonb_build_object('ficha', f.id, 'numero', f.numero));
  return 'ok';
end $$;
-- Desistência antes de entrar na edição: apaga dados e selfie; o nº volta livre com a mesma contra-senha.
create function app.ficha_desistir(p_id uuid, p_motivo text) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare f ficha_online%rowtype;
begin
  select * into f from ficha_online where id = p_id and acampamento_id = app.acampamento_atual() and app.ficha_pode(nucleo_id) for update;
  if not found then return 'negado'; end if;
  if exists (select 1 from edicao where id = f.edicao_id and encerrada_em is not null) then return 'encerrada'; end if;
  if f.status = 'DISPONIVEL' or coalesce(trim(p_motivo), '') = '' then return 'situacao'; end if;
  if exists (select 1 from participacao where edicao_id = f.edicao_id and pre_ficha_id = f.pre_ficha_id) then return 'na-edicao'; end if;
  insert into desistencia (acampamento_id, edicao_id, numero, nome, nucleo, motivo)
    select f.acampamento_id, f.edicao_id, f.numero, f.dados->>'nome', n.nome, left(trim(p_motivo), 500) from nucleo n where n.id = f.nucleo_id;
  perform app.ficha_liberar(f.id);
  return 'ok';
end $$;
create function app.ficha_liberar(p_id uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from ficha_selfie where ficha_id = p_id;
  update ficha_online set status = 'DISPONIVEL', dados = null, termos_aceitos = null, enviada_em = null, motivo_devolucao = null,
    aprovada_em = null, aprovada_por = null, pre_ficha_id = null where id = p_id;
$$;
-- quem saiu da edição por desistência (tela Fichas) libera o número online
create function app.ficha_desistiu() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.ficha_liberar(id) from ficha_online where pre_ficha_id = new.id;
  return null;
end $$;
create trigger ficha_desistiu after update of status on app.pre_ficha for each row
  when (new.status = 'desistiu') execute function app.ficha_desistiu();

revoke all on function app.ficha_pode(uuid), app.ficha_publica(text,text), app.ficha_achar(text,text,int,text), app.ficha_abrir(text,text,int,text),
  app.ficha_enviar(text,text,int,text,jsonb,bytea), app.ficha_aprovar(uuid), app.ficha_desistir(uuid,text), app.ficha_liberar(uuid), app.ficha_desistiu() from public;
grant execute on function app.ficha_pode(uuid), app.ficha_publica(text,text), app.ficha_abrir(text,text,int,text),
  app.ficha_enviar(text,text,int,text,jsonb,bytea), app.ficha_aprovar(uuid), app.ficha_desistir(uuid,text) to acamp_app;
