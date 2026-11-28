-- Fase 3, correções da revisão final.
-- 1. rolar recusa termos com chave faltando ou com tipo errado (antes passava com total nulo).
-- 2. autor_mestre marca de verdade quem é o mestre; jogador com nome "Mestre" no Discord ganha " (jogador)".

alter table public.rolagens add column autor_mestre boolean not null default false;

create or replace function public.rolar(p_termos jsonb, p_mod int, p_vantagem text, p_rotulo text, p_modo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t jsonb; n int; d int; s int; i int; v int; soma int := 0; qtd int := 0;
  termos jsonb := '[]'::jsonb; dados jsonb; expr text := ''; d20 jsonb := null; nat int := null;
  achou_d20 boolean := false; a int; b int; meta jsonb; email text; nome text; novo bigint; total int; mestre boolean := public.is_gm();
begin
  if auth.uid() is null then raise exception 'entre na mesa primeiro' using errcode = 'insufficient_privilege'; end if;
  if p_modo is null or p_modo not in ('publica', 'mestre') then
    raise exception 'modo inválido' using errcode = 'invalid_parameter_value'; end if;
  if p_vantagem is null or p_vantagem not in ('normal', 'vantagem', 'desvantagem') then
    raise exception 'vantagem inválida' using errcode = 'invalid_parameter_value'; end if;
  if p_mod is null or p_mod not between -1000 and 1000 then
    raise exception 'modificador fora de −1000 a +1000' using errcode = 'invalid_parameter_value'; end if;
  if p_rotulo is not null and char_length(p_rotulo) > 80 then
    raise exception 'rótulo com mais de 80 caracteres' using errcode = 'invalid_parameter_value'; end if;
  if jsonb_typeof(p_termos) is distinct from 'array' or jsonb_array_length(p_termos) not between 1 and 10 then
    raise exception 'de 1 a 10 termos de dado' using errcode = 'invalid_parameter_value'; end if;

  for t in select value from jsonb_array_elements(p_termos) loop
    if jsonb_typeof(t) is distinct from 'object' or jsonb_typeof(t->'n') is distinct from 'number'
       or jsonb_typeof(t->'d') is distinct from 'number' or jsonb_typeof(t->'sinal') is distinct from 'number' then
      raise exception 'termo malformado' using errcode = 'invalid_parameter_value'; end if;
    n := (t->>'n')::int; d := (t->>'d')::int; s := (t->>'sinal')::int;
    if n is null or d is null or s is null or n not between 1 and 100 or d not between 2 and 1000 or s not in (1, -1) then
      raise exception 'termo fora dos limites' using errcode = 'invalid_parameter_value'; end if;
    qtd := qtd + n;
    if qtd > 100 then raise exception 'no máximo 100 dados' using errcode = 'invalid_parameter_value'; end if;

    dados := '[]'::jsonb;
    if d = 20 and n = 1 and not achou_d20 then
      achou_d20 := true;
      a := 1 + floor(random() * 20)::int;
      if p_vantagem = 'normal' then
        v := a; d20 := jsonb_build_array(a);
      else
        b := 1 + floor(random() * 20)::int;
        d20 := jsonb_build_array(a, b);
        v := case when p_vantagem = 'vantagem' then greatest(a, b) else least(a, b) end;
      end if;
      nat := v;
      dados := jsonb_build_array(v);
      soma := soma + s * v;
    else
      if d = 20 then achou_d20 := true; end if;
      for i in 1..n loop
        v := 1 + floor(random() * d)::int;
        dados := dados || to_jsonb(v);
        soma := soma + s * v;
      end loop;
    end if;
    termos := termos || jsonb_build_object('n', n, 'd', d, 'sinal', s, 'dados', dados);
    expr := expr || case when expr = '' then (case when s < 0 then '−' else '' end)
                         else (case when s < 0 then ' − ' else ' + ' end) end || n || 'd' || d;
  end loop;
  if p_mod <> 0 then expr := expr || (case when p_mod < 0 then ' − ' else ' + ' end) || abs(p_mod); end if;
  total := soma + p_mod;

  if mestre then nome := 'Mestre';
  else
    select u.raw_user_meta_data, u.email into meta, email from auth.users u where u.id = auth.uid();
    nome := coalesce(nullif(meta->>'full_name', ''), nullif(meta->>'name', ''), nullif(meta->>'user_name', ''),
                     nullif(split_part(email, '@', 1), ''), 'Jogador');
  end if;
  nome := left(trim(nome), 40);
  -- Ninguém além do mestre aparece como "Mestre" no histórico.
  if not mestre and lower(nome) in ('mestre', 'o mestre', 'gm', 'narrador') then nome := nome || ' (jogador)'; end if;

  t := jsonb_build_object('termos', termos, 'mod', p_mod, 'vantagem', p_vantagem, 'd20', d20, 'natural', nat);
  if p_modo = 'publica' then
    insert into public.rolagens (autor, autor_nome, autor_mestre, modo, rotulo, expr, detalhe, total)
      values (auth.uid(), nome, mestre, 'publica', p_rotulo, expr, t, total) returning id into novo;
  else
    insert into public.rolagens (autor, autor_nome, autor_mestre, modo) values (auth.uid(), nome, mestre, 'mestre') returning id into novo;
    insert into public.rolagens_segredo (id, autor, rotulo, expr, detalhe, total)
      values (novo, auth.uid(), p_rotulo, expr, t, total);
  end if;
  delete from public.rolagens where id <= novo - 200;
  return jsonb_build_object('id', novo, 'autor_nome', nome, 'autor_mestre', mestre, 'modo', p_modo, 'rotulo', p_rotulo, 'expr', expr,
                            'detalhe', t, 'total', total);
end $$;

