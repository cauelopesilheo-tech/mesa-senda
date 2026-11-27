-- Fase 1: quem é quem na mesa e o teste de segredo do mestre.

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  obr_player_id text not null unique,
  role text not null default 'player' check (role in ('gm', 'player')),
  created_at timestamptz not null default now()
);

create table public.secret_probe (
  id bigserial primary key,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;
alter table public.secret_probe enable row level security;

-- Verdadeiro só para a conta marcada como mestre.
create or replace function public.is_gm() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role = 'gm');
$$;

-- Liga a conta logada ao id de jogador do Owlbear. Entrar de outro aparelho
-- atualiza o id sem mexer no papel; um id já ligado a outra conta dá unique_violation.
create or replace function public.link_obr_player(p_obr_id text) returns public.members
language plpgsql security definer set search_path = public as $$
declare r public.members;
begin
  if auth.uid() is null then
    raise exception 'login necessário' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(trim(p_obr_id), '') = '' then
    raise exception 'id do Owlbear vazio' using errcode = 'invalid_parameter_value';
  end if;
  insert into public.members (user_id, obr_player_id) values (auth.uid(), p_obr_id)
  on conflict (user_id) do update set obr_player_id = excluded.obr_player_id
  returning * into r;
  return r;
end $$;

-- members: cada um lê a própria linha; o mestre lê todas. Ninguém escreve direto.
create policy members_read on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_gm());

-- secret_probe: só o mestre lê e grava.
create policy probe_gm_read on public.secret_probe for select to authenticated using (public.is_gm());
create policy probe_gm_write on public.secret_probe for insert to authenticated with check (public.is_gm());

revoke all on public.members, public.secret_probe from anon, authenticated;
grant select on public.members to authenticated;
grant select, insert on public.secret_probe to authenticated;
grant usage on sequence public.secret_probe_id_seq to authenticated;
revoke all on function public.is_gm(), public.link_obr_player(text) from public, anon;
grant execute on function public.is_gm(), public.link_obr_player(text) to authenticated;
