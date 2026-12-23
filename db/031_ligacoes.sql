-- Ligações entre ficha online, ficha do neocampista e fila que os sistemas antigos faziam entre si.

create or replace function app.ficha_aprovar(p_id uuid) returns text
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
  -- a pré-ficha é achada pelo CPF; só sem CPF nela vale nome e nascimento
  select id into v from pre_ficha where acampamento_id = f.acampamento_id and modalidade = e.modalidade
    and status in ('aguardando','em_contato','confirmado')
    and (regexp_replace(coalesce(dados->>'cpf',''), '[^0-9]', '', 'g') = d->>'cpf'
      or (coalesce(dados->>'cpf','') = '' and lower(nome_completo) = lower(d->>'nome') and data_nascimento = (d->>'nascimento')::date))
    order by (coalesce(dados->>'cpf','') <> '') desc, entrada_fila_em limit 1;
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

-- O comprovante recebido pelo WhatsApp também vale para a regra "PIX só pago com comprovante".
create or replace function app.pix_sem_comprovante() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and new.pago and new.pagamento_forma = 'PIX'
     and not exists (select 1 from ficha_anexo a where a.edicao_id = new.edicao_id and a.pre_ficha_id = new.pre_ficha_id and a.especie = 'comprovante')
     and not exists (select 1 from ficha_online f join comprovante c on c.ficha_id = f.id
       where f.edicao_id = new.edicao_id and f.pre_ficha_id = new.pre_ficha_id) then
    new.pago := false;
  end if;
  return new;
end $$;

-- Pagamento conferido ou comprovante da ficha online aprovada vale na ficha do neocampista.
create function app.levar_pagamento(p_ficha uuid, p_desfeito boolean default false) returns void
language sql security definer set search_path = app, pg_temp as $$
  update participacao p set
    pagamento_forma = coalesce(p.pagamento_forma, case when exists (select 1 from comprovante c where c.ficha_id = f.id) then 'PIX' end),
    pago = case when f.pago_conferido_em is not null then true when p_desfeito then false else p.pago end
  from ficha_online f where f.id = p_ficha and f.status = 'APROVADA' and p.edicao_id = f.edicao_id and p.pre_ficha_id = f.pre_ficha_id
$$;
create function app.ao_pagar_ficha() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.levar_pagamento(new.id, old.status = 'APROVADA' and old.pago_conferido_em is not null and new.pago_conferido_em is null);
  return null;
end $$;
create trigger levar_pagamento after update of status, pago_conferido_em on app.ficha_online for each row
  when (new.status = 'APROVADA') execute function app.ao_pagar_ficha();
create function app.ao_ligar_comprovante() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.levar_pagamento(new.ficha_id);
  return null;
end $$;
create trigger levar_comprovante after insert or update of ficha_id on app.comprovante for each row
  when (new.ficha_id is not null) execute function app.ao_ligar_comprovante();

-- Tirar o comprovante desfaz o pago no PIX, se não sobrar outro.
create function app.ao_tirar_comprovante() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update participacao p set pago = false from ficha_online f
    where f.id = old.ficha_id and f.status = 'APROVADA' and p.edicao_id = f.edicao_id and p.pre_ficha_id = f.pre_ficha_id
      and p.pagamento_forma = 'PIX' and f.pago_conferido_em is null
      and not exists (select 1 from comprovante c where c.ficha_id = f.id)
      and not exists (select 1 from ficha_anexo a where a.edicao_id = p.edicao_id and a.pre_ficha_id = p.pre_ficha_id and a.especie = 'comprovante');
  return null;
end $$;
create trigger tirar_comprovante after update of ficha_id on app.comprovante for each row
  when (old.ficha_id is not null and old.ficha_id is distinct from new.ficha_id) execute function app.ao_tirar_comprovante();

-- Quem sai da edição devolve o cartão: o comprovante e o pagamento não podem ficar para o próximo.
create or replace function app.liberar_cartao() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.ficha_liberar(id) from ficha_online
    where edicao_id = old.edicao_id and pre_ficha_id = old.pre_ficha_id and acampamento_id = old.acampamento_id;
  return old;
end $$;

select app.levar_pagamento(id) from app.ficha_online where status = 'APROVADA';
revoke all on function app.levar_pagamento(uuid, boolean), app.ao_pagar_ficha(), app.ao_ligar_comprovante(), app.ao_tirar_comprovante() from public;
