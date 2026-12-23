-- Troca e redefinição de senha; perfis e vínculo de login só para quem gerencia usuários.
alter table app.conta add column trocar_senha boolean not null default false;

-- Conta criada por alguém logado no sistema nasce com senha provisória.
create or replace function app.conta_obter_ou_criar(p_email text, p_hash text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into conta (email, senha_hash, trocar_senha) values (p_email, p_hash, app.conta_atual() is not null) on conflict (email) do nothing;
  select c.id into v from conta c where c.email = p_email;
  return v;
end $$;

-- Dados da própria sessão, para a tela de senha.
create function app.sessao_dados(p_sessao text) returns table (conta_id uuid, email text, trocar boolean)
language sql security definer set search_path = app, pg_temp as
  $$ select c.id, c.email, c.trocar_senha from sessao s join conta c on c.id = s.conta_id where s.token_hash = p_sessao and s.expira_em > now() $$;
-- Troca a senha do dono da sessão e derruba as outras sessões dele.
create function app.senha_trocar(p_sessao text, p_hash text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select s.conta_id into v from sessao s where s.token_hash = p_sessao and s.expira_em > now();
  if v is null then return false; end if;
  update conta set senha_hash = p_hash, trocar_senha = false where id = v;
  delete from sessao where conta_id = v and token_hash <> p_sessao;
  return true;
end $$;

-- Administrador do acampamento redefine a senha de quem só existe neste acampamento e não tem mais poderes que ele.
create function app.senha_redefinir(p_pessoa uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; minhas text[];
begin
  if not app.tem_permissao(array['*','usuarios.gerenciar']) then return false; end if;
  select conta_id into v from pessoa where id = p_pessoa and acampamento_id = app.acampamento_atual();
  if v is null or v = app.conta_atual() then return false; end if;
  if (select count(*) from pessoa where conta_id = v) > 1 then return false; end if;
  select coalesce(array_agg(x), '{}') into minhas from pessoa pe join pessoa_perfil pp on pp.pessoa_id = pe.id
    join perfil f on f.id = pp.perfil_id, unnest(f.permissoes) x where pe.conta_id = app.conta_atual() and pe.acampamento_id = app.acampamento_atual();
  if not '*' = any(minhas) and exists (select 1 from pessoa_perfil pp join perfil f on f.id = pp.perfil_id, unnest(f.permissoes) x
    where pp.pessoa_id = p_pessoa and x <> all(minhas)) then return false; end if;
  update conta set senha_hash = p_hash, trocar_senha = true where id = v;
  delete from sessao where conta_id = v;
  return true;
end $$;
revoke all on function app.sessao_dados(text), app.senha_trocar(text,text), app.senha_redefinir(uuid,text) from public;
grant execute on function app.sessao_dados(text), app.senha_trocar(text,text), app.senha_redefinir(uuid,text) to acamp_app;

do $$ declare t text; begin
  foreach t in array array['perfil','pessoa_perfil'] loop
    execute format('create policy usr_incluir on app.%I as restrictive for insert to acamp_app with check (app.tem_permissao(array[''*'',''usuarios.gerenciar'']))', t);
    execute format('create policy usr_alterar on app.%I as restrictive for update to acamp_app using (app.tem_permissao(array[''*'',''usuarios.gerenciar'']))', t);
    execute format('create policy usr_apagar on app.%I as restrictive for delete to acamp_app using (app.tem_permissao(array[''*'',''usuarios.gerenciar'']))', t);
  end loop;
end $$;
create function app.proteger_vinculo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and new.conta_id is distinct from (case when tg_op = 'UPDATE' then old.conta_id end)
     and not app.tem_permissao(array['*','usuarios.gerenciar']) then
    raise exception 'Só quem gerencia usuários liga ou desliga um login';
  end if;
  return new;
end $$;
create trigger proteger_vinculo before insert or update on app.pessoa for each row execute function app.proteger_vinculo();
