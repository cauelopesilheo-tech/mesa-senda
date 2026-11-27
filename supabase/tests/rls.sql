-- Asserções de RLS da fase 1. Rodar no SQL Editor do Supabase (ou localmente com scripts/test-db.sh).
-- Tudo dentro de uma transação desfeita no fim: não deixa usuários de teste.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'mestre@teste.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'jogador@teste.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'outro@teste.local');

-- o mestre entra, se vincula e é promovido à mão (como no passo [mestre])
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.link_obr_player('obr-mestre');
reset role;
update public.members set role = 'gm' where user_id = '00000000-0000-0000-0000-0000000000a1';

-- jogador se vincula
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
select public.link_obr_player('obr-1');

do $$
declare n int; r public.members;
begin
  -- vincular de novo (outro aparelho) devolve a mesma linha e não muda o papel
  r := public.link_obr_player('obr-1');
  if r.user_id <> '00000000-0000-0000-0000-0000000000b2' or r.role <> 'player' then raise exception 'FALHOU: revínculo mudou a linha'; end if;
  select count(*) into n from public.members where obr_player_id = 'obr-1';
  if n <> 1 then raise exception 'FALHOU: revínculo duplicou (%)', n; end if;
  -- jogador vê só a própria linha de members
  select count(*) into n from public.members;
  if n <> 1 then raise exception 'FALHOU: jogador vê % linhas de members', n; end if;
  -- jogador não se promove
  begin
    update public.members set role = 'gm' where user_id = auth.uid();
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.members where role = 'gm' and user_id = auth.uid();
  if n <> 0 then raise exception 'FALHOU: jogador virou mestre'; end if;
  -- jogador não grava segredo
  begin
    insert into public.secret_probe (body) values ('do jogador');
    raise exception 'FALHOU: jogador gravou segredo';
  exception when insufficient_privilege then null;
  end;
  if public.is_gm() then raise exception 'FALHOU: is_gm() verdadeiro para jogador'; end if;
end $$;

-- mestre grava e lê segredo
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int;
begin
  if not public.is_gm() then raise exception 'FALHOU: is_gm() falso para o mestre'; end if;
  insert into public.secret_probe (body) values ('Haku fica escondido até o segundo turno');
  select count(*) into n from public.secret_probe;
  if n <> 1 then raise exception 'FALHOU: mestre lê % segredos', n; end if;
  select count(*) into n from public.members;
  if n < 2 then raise exception 'FALHOU: mestre não vê todos os membros'; end if;
end $$;

-- jogador não lê o segredo gravado pelo mestre
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
do $$
declare n int;
begin
  select count(*) into n from public.secret_probe;
  if n <> 0 then raise exception 'FALHOU: jogador leu % segredos', n; end if;
end $$;

-- outra conta não toma um id do Owlbear já vinculado
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
begin
  begin
    perform public.link_obr_player('obr-1');
    raise exception 'FALHOU: outra conta tomou obr-1';
  exception when unique_violation then null;
  end;
end $$;

-- visitante sem login não lê nada
set local role anon;
set local request.jwt.claims = '';
do $$
declare n int;
begin
  begin
    select count(*) into n from public.secret_probe;
    if n <> 0 then raise exception 'FALHOU: anônimo leu segredos'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

select 'RLS OK' as resultado;
rollback;
