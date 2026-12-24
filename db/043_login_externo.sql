-- Login pelo Google Workspace ou Microsoft Entra ID. Só entra quem JÁ tem conta: nada é criado pelo provedor.
-- O vínculo guarda o identificador fixo da pessoa no provedor: um e-mail reaproveitado não herda a conta.
create table app.conta_externa (
  conta_id uuid not null references app.conta on delete cascade,
  provedor text not null,
  sujeito text not null,
  criado_em timestamptz not null default now(),
  primary key (provedor, sujeito),
  unique (conta_id, provedor)
);

-- A aplicação só chega aqui depois de conferir a resposta do provedor. Devolve a conta que entrou, ou null.
create function app.externo_entrar(p_provedor text, p_sujeito text, p_email text, p_sessao text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select conta_id into v from conta_externa where provedor = p_provedor and sujeito = p_sujeito;
  if v is null then
    select id into v from conta where email = p_email;
    if v is null then return null; end if;
    -- a conta já está ligada a outra pessoa deste provedor
    insert into conta_externa (conta_id, provedor, sujeito) values (v, p_provedor, p_sujeito) on conflict do nothing;
    if not found then return null; end if;
    -- quem nunca trocou a senha provisória passa a entrar só pelo provedor: a provisória deixa de valer
    update conta set senha_hash = 'externo', trocar_senha = false where id = v and trocar_senha;
  end if;
  insert into sessao values (p_sessao, v, now() + interval '12 hours');
  return v;
end $$;

-- Administrador de algum acampamento (ou da plataforma): pode ser obrigado a entrar pelo provedor.
create function app.conta_administra(p_conta uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select plataforma from conta where id = p_conta), false) or exists (
    select 1 from pessoa p join pessoa_perfil pp on pp.pessoa_id = p.id join perfil f on f.id = pp.perfil_id
    where p.conta_id = p_conta and f.permissoes && array['*','usuarios.gerenciar'])
$$;

revoke all on function app.externo_entrar(text,text,text,text), app.conta_administra(uuid) from public;
grant execute on function app.externo_entrar(text,text,text,text), app.conta_administra(uuid) to acamp_app;
