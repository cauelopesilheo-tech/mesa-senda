-- Asserções das rolagens (fase 3). Rodar no SQL Editor do Supabase (ou localmente com scripts/test-db.sh).
-- Tudo dentro de uma transação desfeita no fim.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'mestre@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000b2', 'jogador-a@teste.local', '{"full_name":"Kenji"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'hana@teste.local', '{}');
insert into public.members (user_id, obr_player_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'obr-teste-mestre', 'gm'),
  ('00000000-0000-0000-0000-0000000000b2', 'obr-teste-a', 'player'),
  ('00000000-0000-0000-0000-0000000000c3', 'obr-teste-b', 'player');

create temp table _ids (k text primary key, id bigint) on commit drop;
grant all on _ids to authenticated;
set local role authenticated;

-- mestre rola em segredo
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare r jsonb; n int;
begin
  r := public.rolar('[{"n":1,"d":20,"sinal":1}]', 3, 'normal', 'Iniciativa', 'mestre');
  if (r->>'total')::int not between 4 and 23 then raise exception 'FALHOU: total fora de 1d20+3: %', r; end if;
  if r->>'autor_nome' <> 'Mestre' then raise exception 'FALHOU: nome do mestre %', r->>'autor_nome'; end if;
  insert into _ids values ('seg', (r->>'id')::bigint);
  select count(*) into n from public.rolagens where id = (r->>'id')::bigint and total is null and rotulo is null and detalhe is null and expr is null;
  if n <> 1 then raise exception 'FALHOU: linha secreta mostra resultado'; end if;
  select count(*) into n from public.rolagens_segredo where id = (r->>'id')::bigint;
  if n <> 1 then raise exception 'FALHOU: mestre não lê o próprio segredo'; end if;
end $$;

-- jogador B (não é o autor)
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
declare n int; s bigint := (select id from _ids where k = 'seg');
begin
  select count(*) into n from public.rolagens where id = s and total is null and rotulo is null;
  if n <> 1 then raise exception 'FALHOU: B não vê a linha secreta (sem resultado)'; end if;
  select count(*) into n from public.rolagens_segredo;
  if n <> 0 then raise exception 'FALHOU: B lê % segredos', n; end if;
  begin perform public.revelar_rolagem(s); raise exception 'FALHOU: B revelou';
  exception when insufficient_privilege then null; end;
  begin perform public.limpar_rolagens(); raise exception 'FALHOU: B limpou';
  exception when insufficient_privilege then null; end;
  begin insert into public.rolagens (autor, autor_nome, modo, total) values (auth.uid(), 'x', 'publica', 20); raise exception 'FALHOU: B inseriu direto';
  exception when insufficient_privilege then null; end;
  begin update public.rolagens set total = 20 where id = s; raise exception 'FALHOU: B alterou';
  exception when insufficient_privilege then null; end;
  begin delete from public.rolagens where id = s; raise exception 'FALHOU: B apagou';
  exception when insufficient_privilege then null; end;
  begin insert into public.rolagens_segredo (id, autor, expr, detalhe, total) values (s, auth.uid(), 'x', '{}', 1); raise exception 'FALHOU: B inseriu segredo';
  exception when insufficient_privilege then null; end;
end $$;

-- jogador com nome de Discord "Mestre" não se passa pelo mestre
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000d4', 'falso@teste.local', '{"full_name":" mestre "}');
insert into public.members (user_id, obr_player_id, role) values ('00000000-0000-0000-0000-0000000000d4', 'obr-teste-d', 'player');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4"}';
do $$
declare r jsonb;
begin
  r := public.rolar('[{"n":1,"d":20,"sinal":1}]', 0, 'normal', 'Dano do Dragão', 'publica');
  if lower(trim(r->>'autor_nome')) = 'mestre' then raise exception 'FALHOU: jogador virou %', r->>'autor_nome'; end if;
  if (r->>'autor_mestre')::boolean then raise exception 'FALHOU: jogador marcado como mestre'; end if;
  if (select autor_mestre from public.rolagens where id = (r->>'id')::bigint) then raise exception 'FALHOU: coluna autor_mestre do jogador'; end if;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare r jsonb;
begin
  r := public.rolar('[{"n":1,"d":4,"sinal":1}]', 0, 'normal', null, 'publica');
  if not (r->>'autor_mestre')::boolean then raise exception 'FALHOU: mestre sem autor_mestre'; end if;
  if not (select autor_mestre from public.rolagens where id = (r->>'id')::bigint) then raise exception 'FALHOU: coluna autor_mestre do mestre'; end if;
end $$;

-- jogador A
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
do $$
declare r jsonb; n int; t text; i int;
begin
  r := public.rolar('[{"n":2,"d":6,"sinal":1}]', 0, 'normal', 'Percepção', 'mestre');
  if r->>'autor_nome' <> 'Kenji' then raise exception 'FALHOU: nome do Discord: %', r->>'autor_nome'; end if;
  select count(*) into n from public.rolagens_segredo where id = (r->>'id')::bigint;
  if n <> 1 then raise exception 'FALHOU: A não lê o próprio segredo'; end if;
  select count(*) into n from public.rolagens_segredo;
  if n <> 1 then raise exception 'FALHOU: A lê segredo alheio (%)', n; end if;
  r := public.rolar('[{"n":1,"d":8,"sinal":1},{"n":1,"d":4,"sinal":-1}]', 2, 'normal', null, 'publica');
  select count(*) into n from public.rolagens where id = (r->>'id')::bigint and total = (r->>'total')::int and expr = '1d8 − 1d4 + 2';
  if n <> 1 then raise exception 'FALHOU: rolagem pública sem resultado ou expr errada: %', r; end if;
  if jsonb_array_length(r->'detalhe'->'termos'->0->'dados') <> 1 then raise exception 'FALHOU: detalhe dos dados'; end if;
  -- limites
  foreach t in array array[
    '[{"n":1,"d":1,"sinal":1}]', '[{"n":1,"d":1001,"sinal":1}]', '[{"n":0,"d":6,"sinal":1}]', '[{"n":101,"d":6,"sinal":1}]',
    '[{"n":60,"d":6,"sinal":1},{"n":60,"d":6,"sinal":1}]', '[]', '[{"n":1,"d":6,"sinal":2}]', '{"n":1}',
    '[{"n":1,"d":6}]', '[{"n":1,"sinal":1}]', '[{"d":6,"sinal":1}]', '[{"n":"1","d":6,"sinal":1}]', '[{"n":1,"d":6,"sinal":null}]',
    '[{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1},{"n":1,"d":4,"sinal":1}]'
  ] loop
    begin perform public.rolar(t::jsonb, 0, 'normal', null, 'publica'); raise exception 'FALHOU: aceitou %', t;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin perform public.rolar('[{"n":1,"d":6,"sinal":1}]', 1001, 'normal', null, 'publica'); raise exception 'FALHOU: mod 1001';
  exception when invalid_parameter_value then null; end;
  begin perform public.rolar('[{"n":1,"d":6,"sinal":1}]', 0, 'normal', null, 'x'); raise exception 'FALHOU: modo x';
  exception when invalid_parameter_value then null; end;
  begin perform public.rolar('[{"n":1,"d":6,"sinal":1}]', 0, 'x', null, 'publica'); raise exception 'FALHOU: vantagem x';
  exception when invalid_parameter_value then null; end;
  begin perform public.rolar('[{"n":1,"d":6,"sinal":1}]', 0, 'normal', repeat('a', 81), 'publica'); raise exception 'FALHOU: rótulo de 81';
  exception when invalid_parameter_value then null; end;
  -- vantagem e desvantagem
  for i in 1..30 loop
    r := public.rolar('[{"n":1,"d":20,"sinal":1}]', 0, 'vantagem', null, 'publica');
    if jsonb_array_length(r->'detalhe'->'d20') <> 2 then raise exception 'FALHOU: vantagem sem 2 d20: %', r; end if;
    if (r->'detalhe'->>'natural')::int <> greatest((r->'detalhe'->'d20'->>0)::int, (r->'detalhe'->'d20'->>1)::int) then raise exception 'FALHOU: vantagem natural %', r; end if;
    if (r->>'total')::int <> (r->'detalhe'->>'natural')::int then raise exception 'FALHOU: total com vantagem %', r; end if;
    r := public.rolar('[{"n":1,"d":20,"sinal":1}]', 0, 'desvantagem', null, 'publica');
    if (r->'detalhe'->>'natural')::int <> least((r->'detalhe'->'d20'->>0)::int, (r->'detalhe'->'d20'->>1)::int) then raise exception 'FALHOU: desvantagem natural %', r; end if;
    r := public.rolar('[{"n":3,"d":6,"sinal":1}]', 0, 'normal', null, 'publica');
    if (r->>'total')::int not between 3 and 18 then raise exception 'FALHOU: 3d6 fora: %', r; end if;
    if r->'detalhe'->'natural' <> 'null'::jsonb then raise exception 'FALHOU: 3d6 com natural %', r; end if;
  end loop;
end $$;

-- mestre revela
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$ begin perform public.revelar_rolagem((select id from _ids where k = 'seg')); end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
declare n int;
begin
  select count(*) into n from public.rolagens where id = (select id from _ids where k = 'seg') and total is not null and revelada and rotulo = 'Iniciativa';
  if n <> 1 then raise exception 'FALHOU: B não vê a rolagem revelada'; end if;
end $$;

-- retenção e limpeza
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare i int; n int;
begin
  for i in 1..205 loop perform public.rolar('[{"n":1,"d":4,"sinal":1}]', 0, 'normal', null, 'publica'); end loop;
  select count(*) into n from public.rolagens;
  if n > 200 then raise exception 'FALHOU: histórico com % linhas', n; end if;
  perform public.limpar_rolagens();
  select count(*) into n from public.rolagens;
  if n <> 0 then raise exception 'FALHOU: limpar deixou %', n; end if;
end $$;

select 'RLS OK' as resultado;
rollback;
