-- Regras do sistema antigo que faltavam: intervalo de 3 meses, "novo servo" só padre/pregador e PIX com comprovante.
alter table app.pessoa add column if not exists somente_padre boolean not null default false;

-- Quem foi cadastrado direto no quadrante como padre ou pregador só fica nesses setores (o administrador libera).
create or replace function app.barrar_setor_de_padre() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and not app.tem_permissao(array['*'])
     and exists (select 1 from pessoa p where p.id = new.pessoa_id and p.somente_padre)
     and not exists (select 1 from setor t where t.id = new.setor_id and t.nome in ('DIRETOR ESPIRITUAL', 'CONDUÇÃO/PREGADOR')) then
    raise exception 'REGRA: Cadastrado como padre ou pregador: só pode ficar em DIRETOR ESPIRITUAL ou CONDUÇÃO/PREGADOR.';
  end if;
  return new;
end $$;
revoke all on function app.barrar_setor_de_padre() from public;
create trigger barrar_setor_de_padre before insert or update of setor_id, pessoa_id on app.servo
  for each row execute function app.barrar_setor_de_padre();

-- Menos de 3 meses entre duas missões em que a pessoa é servo ativo (só compara missões com data).
create or replace function app.intervalo_curto(p_pessoa uuid, p_edicao uuid) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select o.numero || 'º ' || m.rotulo from edicao e
    join servo s on s.pessoa_id = p_pessoa and s.status = 'ATIVO' and s.edicao_id <> e.id
    join edicao o on o.id = s.edicao_id join modalidade m on m.acampamento_id = o.acampamento_id and m.valor = o.modalidade
  where e.id = p_edicao and e.acampamento_id = app.acampamento_atual() and o.acampamento_id = e.acampamento_id
    and abs((extract(year from o.data_inicio) - extract(year from e.data_inicio)) * 12
          + extract(month from o.data_inicio) - extract(month from e.data_inicio)) < 3
  limit 1
$$;
revoke all on function app.intervalo_curto(uuid, uuid) from public;

-- vale só ao incluir ou reativar; o administrador pode autorizar, como na geladeira
create or replace function app.barrar_intervalo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if session_user = 'acamp_app' and new.status = 'ATIVO' and (tg_op = 'INSERT' or old.status <> 'ATIVO' or new.pessoa_id <> old.pessoa_id)
     and not exists (select 1 from liberacao l where l.edicao_id = new.edicao_id and l.pessoa_id = new.pessoa_id) then
    v := app.intervalo_curto(new.pessoa_id, new.edicao_id);
    if v is not null then
      raise exception 'REGRA: Já serve no %, a menos de 3 meses desta missão. O administrador pode liberar.', v;
    end if;
  end if;
  return new;
end $$;
revoke all on function app.barrar_intervalo() from public;
create trigger barrar_intervalo before insert or update on app.servo for each row execute function app.barrar_intervalo();

-- PIX só fica como pago com o comprovante anexado.
alter table app.ficha_anexo add column if not exists especie text not null default 'ficha' check (especie in ('ficha', 'comprovante'));

create or replace function app.pix_sem_comprovante() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and new.pago and new.pagamento_forma = 'PIX' and not exists (select 1 from ficha_anexo a
      where a.edicao_id = new.edicao_id and a.pre_ficha_id = new.pre_ficha_id and a.especie = 'comprovante') then
    new.pago := false;
  end if;
  return new;
end $$;
revoke all on function app.pix_sem_comprovante() from public;
create trigger pix_sem_comprovante before insert or update of pago, pagamento_forma on app.participacao
  for each row execute function app.pix_sem_comprovante();

create or replace function app.comprovante_removido() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if old.especie = 'comprovante' then
    update participacao p set pago = false where p.edicao_id = old.edicao_id and p.pre_ficha_id = old.pre_ficha_id and p.pagamento_forma = 'PIX'
      and not exists (select 1 from ficha_anexo a where a.edicao_id = p.edicao_id and a.pre_ficha_id = p.pre_ficha_id and a.especie = 'comprovante');
  end if;
  return old;
end $$;
revoke all on function app.comprovante_removido() from public;
create trigger comprovante_removido after delete on app.ficha_anexo for each row execute function app.comprovante_removido();
