-- Asserções de RLS das fichas (fase 2). Rodar no SQL Editor do Supabase (ou localmente com scripts/test-db.sh).
-- Tudo dentro de uma transação desfeita no fim: não deixa usuários nem fichas de teste.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'mestre@teste.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'jogador-a@teste.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'jogador-b@teste.local');
insert into public.members (user_id, obr_player_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'obr-teste-mestre', 'gm'),
  ('00000000-0000-0000-0000-0000000000b2', 'obr-teste-a', 'player'),
  ('00000000-0000-0000-0000-0000000000c3', 'obr-teste-b', 'player');

create temp table _ids (k text primary key, id uuid) on commit drop;
grant all on _ids to authenticated;

-- mestre cria um NPC
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
with x as (
  insert into public.fichas (owner, is_npc, data)
  values (null, true, '{"nome":"Zabuza","pv":[1100,1100],"ch":[900,900],"rd":0}') returning id)
insert into _ids select 'npc', id from x;

-- jogador A
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
with x as (
  insert into public.fichas (owner, is_npc, data)
  values ('00000000-0000-0000-0000-0000000000b2', false, '{"nome":"Kenji","pv":[100,100],"ch":[80,80],"rd":20}') returning id)
insert into _ids select 'a', id from x;

do $$
declare n int; r jsonb; a uuid := (select id from _ids where k = 'a');
begin
  -- A não cria ficha de outro dono
  begin
    insert into public.fichas (owner, is_npc, data) values ('00000000-0000-0000-0000-0000000000c3', false, '{}');
    raise exception 'FALHOU: A criou ficha para B';
  exception when insufficient_privilege then null;
  end;
  -- A não cria NPC
  begin
    insert into public.fichas (owner, is_npc, data) values (auth.uid(), true, '{}');
    raise exception 'FALHOU: A criou NPC';
  exception when insufficient_privilege then null;
  end;
  -- A não vê o NPC
  select count(*) into n from public.fichas where is_npc;
  if n <> 0 then raise exception 'FALHOU: jogador vê % NPC', n; end if;
  -- A não muda owner nem is_npc da própria ficha
  begin
    update public.fichas set owner = '00000000-0000-0000-0000-0000000000c3' where id = a;
    raise exception 'FALHOU: A mudou o dono';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.fichas set is_npc = true where id = a;
    raise exception 'FALHOU: A virou NPC';
  exception when insufficient_privilege then null;
  end;
  -- apply_vital: PV 100/100, RD 20
  r := public.apply_vital(a, 'pv', -50, true);
  if (r->>'atual')::int <> 70 or (r->>'aplicado')::int <> -30 then raise exception 'FALHOU: dano com RD deu %', r; end if;
  perform public.apply_vital(a, 'pv', 1000, false);
  r := public.apply_vital(a, 'pv', -50, false);
  if (r->>'atual')::int <> 50 then raise exception 'FALHOU: dano sem RD deu %', r; end if;
  r := public.apply_vital(a, 'pv', 1000, false);
  if (r->>'atual')::int <> 100 or (r->>'max')::int <> 100 then raise exception 'FALHOU: cura passou do máximo: %', r; end if;
  r := public.apply_vital(a, 'pv', -5000, false);
  if (r->>'atual')::int <> 0 then raise exception 'FALHOU: PV ficou negativo: %', r; end if;
  -- dois −10 seguidos somam −20
  perform public.apply_vital(a, 'ch', -10, false);
  perform public.apply_vital(a, 'ch', -10, false);
  select (data->'ch'->>0)::int into n from public.fichas where id = a;
  if n <> 60 then raise exception 'FALHOU: dois −10 deram chakra %', n; end if;
  -- salvar a ficha inteira não mexe no PV/Chakra atual (só apply_vital mexe)
  update public.fichas set data = jsonb_set(jsonb_set(data, '{pv}', '[999,100]'), '{ch}', '[1,80]') where id = a;
  select (data->'pv'->>0)::int into n from public.fichas where id = a;
  if n <> 0 then raise exception 'FALHOU: salvar a ficha mudou o PV atual para %', n; end if;
  select (data->'ch'->>0)::int into n from public.fichas where id = a;
  if n <> 60 then raise exception 'FALHOU: salvar a ficha mudou o chakra atual para %', n; end if;
  -- baixar o máximo puxa o atual junto
  update public.fichas set data = jsonb_set(data, '{ch}', '[80,40]') where id = a;
  select (data->'ch'->>0)::int into n from public.fichas where id = a;
  if n <> 40 then raise exception 'FALHOU: máximo menor não limitou o atual (%)', n; end if;
  -- tipo inválido
  begin
    perform public.apply_vital(a, 'xp', -1, false);
    raise exception 'FALHOU: apply_vital aceitou tipo xp';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- jogador A: token, guard e RD (fase 2, correções da revisão)
do $$
declare n int; r jsonb; a uuid := (select id from _ids where k = 'a');
begin
  begin
    update public.fichas set token_id = 'tk-qualquer' where id = a;
    raise exception 'FALHOU: jogador ligou token direto';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_ficha_token(a, 'tk-qualquer');
    raise exception 'FALHOU: jogador usou set_ficha_token';
  exception when insufficient_privilege then null;
  end;
  perform public.apply_vital(a, 'pv', 30, false);
  update public.fichas set data = data - 'pv' where id = a;
  select (data->'pv'->>0)::int into n from public.fichas where id = a;
  if n is distinct from 30 then raise exception 'FALHOU: tirar pv burlou o guard (%)', n; end if;
  update public.fichas set data = jsonb_set(data, '{pv}', '{"0":999}') where id = a;
  select (data->'pv'->>0)::int into n from public.fichas where id = a;
  if n is distinct from 30 then raise exception 'FALHOU: pv como objeto burlou o guard (%)', n; end if;
  update public.fichas set data = jsonb_set(data, '{rd}', '2.5') where id = a;
  r := public.apply_vital(a, 'pv', -10, true);
  if (r->>'atual')::int <> 22 then raise exception 'FALHOU: RD com fração deu %', r; end if;
  begin
    insert into public.fichas (owner, is_npc, data) values (auth.uid(), false, '[]');
    raise exception 'FALHOU: aceitou data que não é objeto';
  exception when check_violation then null;
  end;
end $$;

-- jogador B
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
declare n int; a uuid := (select id from _ids where k = 'a');
begin
  -- B lê a ficha de A
  select count(*) into n from public.fichas where id = a;
  if n <> 1 then raise exception 'FALHOU: B não lê a ficha de A'; end if;
  -- B não altera a ficha de A
  update public.fichas set data = '{"nome":"hackeado"}' where id = a;
  select count(*) into n from public.fichas where id = a and data->>'nome' = 'hackeado';
  if n <> 0 then raise exception 'FALHOU: B alterou a ficha de A'; end if;
  -- B não aplica dano na ficha de A
  begin
    perform public.apply_vital(a, 'pv', -10, false);
    raise exception 'FALHOU: B aplicou dano na ficha de A';
  exception when insufficient_privilege then null;
  end;
  -- B não apaga
  delete from public.fichas where id = a;
  select count(*) into n from public.fichas where id = a;
  if n <> 1 then raise exception 'FALHOU: B apagou a ficha de A'; end if;
  -- B não troca o dono pela função do mestre
  begin
    perform public.set_ficha_owner(a, auth.uid(), false);
    raise exception 'FALHOU: B usou set_ficha_owner';
  exception when insufficient_privilege then null;
  end;
end $$;

-- mestre
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int; r jsonb; a uuid := (select id from _ids where k = 'a'); npc uuid := (select id from _ids where k = 'npc');
begin
  select count(*) into n from public.fichas where id in (a, npc);
  if n <> 2 then raise exception 'FALHOU: mestre vê % de 2 fichas', n; end if;
  update public.fichas set data = jsonb_set(data, '{nome}', '"Kenji Editado"') where id = a;
  select count(*) into n from public.fichas where id = a and data->>'nome' = 'Kenji Editado';
  if n <> 1 then raise exception 'FALHOU: mestre não editou a ficha de A'; end if;
  r := public.apply_vital(npc, 'pv', -300, true);
  if (r->>'atual')::int <> 800 then raise exception 'FALHOU: mestre no NPC deu %', r; end if;
  perform public.set_ficha_token(a, 'tk-1');
  perform public.set_ficha_token(npc, 'tk-1');
  select count(*) into n from public.fichas where token_id = 'tk-1';
  if n <> 1 then raise exception 'FALHOU: dois tokens iguais (%)', n; end if;
  select count(*) into n from public.fichas where id = npc and token_id = 'tk-1';
  if n <> 1 then raise exception 'FALHOU: set_ficha_token não ligou o NPC'; end if;
  perform public.set_ficha_token(npc, null);
  perform public.set_ficha_owner(npc, '00000000-0000-0000-0000-0000000000c3', false);
  select count(*) into n from public.fichas where id = npc and owner = '00000000-0000-0000-0000-0000000000c3' and not is_npc;
  if n <> 1 then raise exception 'FALHOU: set_ficha_owner do mestre'; end if;
  delete from public.fichas where id = npc;
  select count(*) into n from public.fichas where id = npc;
  if n <> 0 then raise exception 'FALHOU: mestre não apagou'; end if;
end $$;

select 'RLS OK' as resultado;
rollback;
