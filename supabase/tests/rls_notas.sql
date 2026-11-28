-- Asserções das anotações (fase 3). Transação desfeita no fim.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'mestre@teste.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'jogador-a@teste.local');
insert into public.members (user_id, obr_player_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'obr-teste-mestre', 'gm'),
  ('00000000-0000-0000-0000-0000000000b2', 'obr-teste-a', 'player');
create temp table _ids (k text primary key, id uuid) on commit drop;
grant all on _ids to authenticated;
set local role authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
with x as (insert into public.notas (titulo, corpo) values ('Sessão 12', 'Zabuza espera na névoa.') returning id)
insert into _ids select 'n', id from x;
do $$ begin
  begin insert into public.notas (titulo) values (repeat('a', 81)); raise exception 'FALHOU: título de 81';
  exception when check_violation then null; end;
  begin insert into public.notas (titulo, corpo) values ('x', repeat('a', 4001)); raise exception 'FALHOU: corpo de 4001';
  exception when check_violation then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
do $$
declare n int; nid uuid := (select id from _ids where k = 'n');
begin
  select count(*) into n from public.notas;
  if n <> 0 then raise exception 'FALHOU: jogador vê nota escondida'; end if;
  begin insert into public.notas (titulo) values ('hack'); raise exception 'FALHOU: jogador criou nota';
  exception when insufficient_privilege then null; end;
  update public.notas set titulo = 'hack' where id = nid;
  delete from public.notas where id = nid;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int; nid uuid := (select id from _ids where k = 'n');
begin
  select count(*) into n from public.notas where id = nid and titulo = 'Sessão 12';
  if n <> 1 then raise exception 'FALHOU: jogador mexeu na nota escondida'; end if;
  update public.notas set visivel = true where id = nid;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
do $$
declare n int; nid uuid := (select id from _ids where k = 'n');
begin
  select count(*) into n from public.notas where id = nid;
  if n <> 1 then raise exception 'FALHOU: jogador não vê a nota mostrada'; end if;
  update public.notas set titulo = 'hack' where id = nid;
  delete from public.notas where id = nid;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int; nid uuid := (select id from _ids where k = 'n');
begin
  select count(*) into n from public.notas where id = nid and titulo = 'Sessão 12';
  if n <> 1 then raise exception 'FALHOU: jogador alterou ou apagou a nota mostrada'; end if;
  delete from public.notas where id = nid;
  select count(*) into n from public.notas;
  if n <> 0 then raise exception 'FALHOU: mestre não apagou'; end if;
end $$;

select 'RLS OK' as resultado;
rollback;
