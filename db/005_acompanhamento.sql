-- Acompanhamento pelo participante, por link pessoal. Guarda só o hash do código.
alter table app.pre_ficha add column acesso_hash text unique;
grant update (acesso_hash) on app.pre_ficha to acamp_app;  -- equipe gera um novo link; o RLS limita a área

create function app.acomp_ver(p_slug text, p_hash text) returns table (
  acampamento text, nome text, modalidade text, status text, posicao bigint,
  telefone text, email text, cidade text, uf text, cep text, logradouro text, numero text, complemento text, bairro text)
language sql stable security definer set search_path = app, pg_temp as $$
  select a.nome, f.nome_completo, m.rotulo, f.status,
    case when f.status in ('aguardando','em_contato') then 1 + (select count(*) from pre_ficha o
      where o.acampamento_id = f.acampamento_id and o.modalidade = f.modalidade and o.status in ('aguardando','em_contato')
        and (o.entrada_fila_em, o.id) < (f.entrada_fila_em, f.id)) end,
    f.telefone, f.email, f.cidade, f.uf, f.dados->>'cep', f.dados->>'logradouro', f.dados->>'numero', f.dados->>'complemento', f.dados->>'bairro'
  from pre_ficha f join acampamento a on a.id = f.acampamento_id
  join modalidade m on m.acampamento_id = f.acampamento_id and m.valor = f.modalidade
  where a.slug = p_slug and f.acesso_hash = p_hash
$$;

create function app.acomp_atualizar(p_slug text, p_hash text, p_telefone text, p_email text, p_cidade text, p_uf text, p_endereco jsonb)
returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v record;
begin
  update pre_ficha f set telefone = p_telefone, email = p_email, cidade = p_cidade, uf = p_uf,
    dados = f.dados || jsonb_build_object('cep', p_endereco->>'cep', 'logradouro', p_endereco->>'logradouro',
      'numero', p_endereco->>'numero', 'complemento', p_endereco->>'complemento', 'bairro', p_endereco->>'bairro')
  from acampamento a where a.id = f.acampamento_id and a.slug = p_slug and f.acesso_hash = p_hash
    and f.status in ('aguardando','em_contato','confirmado')
  returning f.id, f.acampamento_id into v;
  if not found then return false; end if;
  insert into pre_ficha_historico (acampamento_id, pre_ficha_id, conta_id, tipo, texto, autor)
  values (v.acampamento_id, v.id, null, 'edicao', 'Contato e endereço atualizados', 'participante');
  return true;
end $$;

create function app.acomp_desistir(p_slug text, p_hash text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v record;
begin
  update pre_ficha f set status = 'desistiu' from acampamento a
  where a.id = f.acampamento_id and a.slug = p_slug and f.acesso_hash = p_hash and f.status in ('aguardando','em_contato')
  returning f.id, f.acampamento_id into v;
  if not found then return false; end if;
  insert into pre_ficha_historico (acampamento_id, pre_ficha_id, conta_id, tipo, texto, autor)
  values (v.acampamento_id, v.id, null, 'status', 'Desistiu da fila', 'participante');
  return true;
end $$;

revoke all on function app.acomp_ver(text,text), app.acomp_atualizar(text,text,text,text,text,text,jsonb), app.acomp_desistir(text,text) from public;
grant execute on function app.acomp_ver(text,text), app.acomp_atualizar(text,text,text,text,text,text,jsonb), app.acomp_desistir(text,text) to acamp_app;
