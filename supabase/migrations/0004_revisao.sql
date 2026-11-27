-- Fase 2, correções da revisão final.

-- data precisa ser um objeto JSON.
alter table public.fichas add constraint fichas_data_objeto check (jsonb_typeof(data) = 'object');

-- Ligar token é coisa do mestre: o jogador perde o grant na coluna token_id; o mestre usa a função.
revoke update on public.fichas from authenticated;
grant update (data) on public.fichas to authenticated;

create or replace function public.set_ficha_token(p_id uuid, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gm() then
    raise exception 'só o mestre liga ficha a token' using errcode = 'insufficient_privilege';
  end if;
  if p_token is not null then
    update public.fichas set token_id = null where token_id = p_token and id <> p_id;
  end if;
  update public.fichas set token_id = p_token where id = p_id;
  if not found then raise exception 'ficha não encontrada' using errcode = 'no_data_found'; end if;
end $$;
revoke all on function public.set_ficha_token(uuid, text) from public, anon;
grant execute on function public.set_ficha_token(uuid, text) to authenticated;

-- Guard: se pv/ch sumirem ou deixarem de ser lista, volta o valor antigo inteiro.
create or replace function public.fichas_guard_vital() returns trigger
language plpgsql set search_path = public as $$
declare k text; atual jsonb; maximo int;
begin
  if coalesce(current_setting('senda.vital', true), '') = 'on' then return new; end if;
  foreach k in array array['pv', 'ch'] loop
    if old.data->k is null then continue; end if;
    if jsonb_typeof(new.data->k) is distinct from 'array' then
      new.data := jsonb_set(new.data, array[k], old.data->k);
      continue;
    end if;
    atual := old.data->k->0;
    if atual is null then continue; end if;
    maximo := case when jsonb_typeof(new.data->k->1) = 'number' then trunc((new.data->k->>1)::numeric)::int end;
    if maximo is not null and jsonb_typeof(atual) = 'number' and (atual::text)::numeric > maximo then
      atual := to_jsonb(greatest(maximo, 0));
    end if;
    new.data := jsonb_set(new.data, array[k, '0'], atual);
  end loop;
  return new;
end $$;

-- apply_vital aceita números com fração no JSON (trunca).
create or replace function public.apply_vital(p_id uuid, p_kind text, p_delta int, p_use_rd boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb; dono uuid; atual int; maximo int; rd int; mudanca int; novo int;
  num constant text := '^-?[0-9]+(\.[0-9]+)?$';
begin
  if p_kind not in ('pv', 'ch') then
    raise exception 'tipo % inválido (use pv ou ch)', p_kind using errcode = 'invalid_parameter_value';
  end if;
  select f.data, f.owner into d, dono from public.fichas f where f.id = p_id for update;
  if not found then raise exception 'ficha não encontrada' using errcode = 'no_data_found'; end if;
  if not (public.is_gm() or (auth.uid() is not null and dono = auth.uid())) then
    raise exception 'sem permissão para editar esta ficha' using errcode = 'insufficient_privilege';
  end if;
  atual := case when (d->p_kind->>0) ~ num then trunc((d->p_kind->>0)::numeric)::int else 0 end;
  maximo := case when (d->p_kind->>1) ~ num then trunc((d->p_kind->>1)::numeric)::int else atual end;
  rd := case when (d->>'rd') ~ num then trunc((d->>'rd')::numeric)::int else 0 end;
  mudanca := p_delta;
  if p_kind = 'pv' and p_use_rd and p_delta < 0 then mudanca := least(0, p_delta + greatest(rd, 0)); end if;
  novo := greatest(0, least(maximo, atual + mudanca));
  perform set_config('senda.vital', 'on', true);
  update public.fichas set data = jsonb_set(case when jsonb_typeof(d->p_kind) = 'array' then d else jsonb_set(d, array[p_kind], jsonb_build_array(atual, maximo)) end,
    array[p_kind, '0'], to_jsonb(novo)) where id = p_id;
  perform set_config('senda.vital', '', true);
  return jsonb_build_object('atual', novo, 'max', maximo, 'aplicado', novo - atual);
end $$;
