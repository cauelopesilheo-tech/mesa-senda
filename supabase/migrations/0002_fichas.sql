-- Fase 2: fichas de personagem e de NPC.

create table public.fichas (
  id uuid primary key default gen_random_uuid(),
  owner uuid null references auth.users (id) on delete set null,
  is_npc boolean not null default false,
  token_id text null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.fichas enable row level security;

create or replace function public.fichas_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger fichas_touch before update on public.fichas
  for each row execute function public.fichas_touch();

-- Ler: o mestre lê tudo; jogadores logados leem as fichas que não são de NPC.
create policy fichas_read on public.fichas for select to authenticated
  using (public.is_gm() or (not is_npc and auth.uid() is not null));
-- Criar: o mestre cria qualquer uma; o jogador só a própria, e nunca NPC.
create policy fichas_insert on public.fichas for insert to authenticated
  with check (public.is_gm() or (owner = auth.uid() and not is_npc));
-- Editar: o mestre e o dono. Dono e NPC só mudam pela função do mestre (grant por coluna).
create policy fichas_update on public.fichas for update to authenticated
  using (public.is_gm() or owner = auth.uid())
  with check (public.is_gm() or owner = auth.uid());
-- Apagar: só o mestre.
create policy fichas_delete on public.fichas for delete to authenticated using (public.is_gm());

-- Muda dono e NPC. Só o mestre.
create or replace function public.set_ficha_owner(p_id uuid, p_owner uuid, p_is_npc boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gm() then
    raise exception 'só o mestre muda o dono da ficha' using errcode = 'insufficient_privilege';
  end if;
  update public.fichas set owner = p_owner, is_npc = p_is_npc where id = p_id;
  if not found then raise exception 'ficha não encontrada' using errcode = 'no_data_found'; end if;
end $$;

-- Soma ou tira PV/Chakra de forma atômica, travando a linha.
-- O RD só reduz dano de PV e nunca transforma dano em cura.
-- Devolve {atual, max, aplicado}, onde aplicado é a mudança real depois dos limites.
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
  update public.fichas set data = jsonb_set(d, array[p_kind, '0'], to_jsonb(novo)) where id = p_id;
  return jsonb_build_object('atual', novo, 'max', maximo, 'aplicado', novo - atual);
end $$;

revoke all on public.fichas from anon, authenticated;
grant select, insert, delete on public.fichas to authenticated;
grant update (data, token_id) on public.fichas to authenticated;
revoke all on function public.set_ficha_owner(uuid, uuid, boolean), public.apply_vital(uuid, text, int, boolean) from public, anon;
grant execute on function public.set_ficha_owner(uuid, uuid, boolean), public.apply_vital(uuid, text, int, boolean) to authenticated;

-- Mudanças ao vivo. No Postgres local de teste a publicação não existe.
do $$ begin
  alter publication supabase_realtime add table public.fichas;
exception when undefined_object or duplicate_object then null;
end $$;
