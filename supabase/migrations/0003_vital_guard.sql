-- Fase 2: o PV e o Chakra atuais só mudam por apply_vital.
-- Salvar a ficha inteira (texto, atributos, máximos) não desfaz um dano aplicado ao mesmo tempo.
-- Se o máximo baixar, o atual é limitado a ele.

create or replace function public.fichas_guard_vital() returns trigger
language plpgsql set search_path = public as $$
declare k text; atual jsonb; maximo int;
begin
  if coalesce(current_setting('senda.vital', true), '') = 'on' then return new; end if;
  foreach k in array array['pv', 'ch'] loop
    atual := old.data->k->0;
    if atual is null or jsonb_typeof(new.data->k) <> 'array' then continue; end if;
    maximo := case when jsonb_typeof(new.data->k->1) = 'number' then (new.data->k->>1)::int end;
    if maximo is not null and jsonb_typeof(atual) = 'number' and (atual::text)::int > maximo then
      atual := to_jsonb(greatest(maximo, 0));
    end if;
    new.data := jsonb_set(new.data, array[k, '0'], atual);
  end loop;
  return new;
end $$;

create trigger fichas_guard_vital before update of data on public.fichas
  for each row execute function public.fichas_guard_vital();

-- apply_vital marca a transação para o guard deixar passar.
create or replace function public.apply_vital(p_id uuid, p_kind text, p_delta int, p_use_rd boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb; dono uuid; atual int; maximo int; rd int; mudanca int; novo int;
begin
  if p_kind not in ('pv', 'ch') then
    raise exception 'tipo % inválido (use pv ou ch)', p_kind using errcode = 'invalid_parameter_value';
  end if;
  select f.data, f.owner into d, dono from public.fichas f where f.id = p_id for update;
  if not found then raise exception 'ficha não encontrada' using errcode = 'no_data_found'; end if;
  if not (public.is_gm() or (auth.uid() is not null and dono = auth.uid())) then
    raise exception 'sem permissão para editar esta ficha' using errcode = 'insufficient_privilege';
  end if;
  atual := coalesce((d->p_kind->>0)::int, 0);
  maximo := coalesce((d->p_kind->>1)::int, atual);
  rd := case when jsonb_typeof(d->'rd') = 'number' then (d->>'rd')::int else 0 end;
  mudanca := p_delta;
  if p_kind = 'pv' and p_use_rd and p_delta < 0 then mudanca := least(0, p_delta + greatest(rd, 0)); end if;
  novo := greatest(0, least(maximo, atual + mudanca));
  perform set_config('senda.vital', 'on', true);
  update public.fichas set data = jsonb_set(d, array[p_kind, '0'], to_jsonb(novo)) where id = p_id;
  perform set_config('senda.vital', '', true);
  return jsonb_build_object('atual', novo, 'max', maximo, 'aplicado', novo - atual);
end $$;
