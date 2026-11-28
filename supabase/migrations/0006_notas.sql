-- Fase 3: anotações do mestre. Os jogadores só leem as notas que o mestre mostrar.
create table public.notas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) <= 80),
  corpo text not null default '' check (char_length(corpo) <= 4000),
  visivel boolean not null default false,
  atualizada timestamptz not null default now()
);
alter table public.notas enable row level security;
create policy notas_ler on public.notas for select to authenticated using (public.is_gm() or (visivel and auth.uid() is not null));
create policy notas_criar on public.notas for insert to authenticated with check (public.is_gm());
create policy notas_editar on public.notas for update to authenticated using (public.is_gm()) with check (public.is_gm());
create policy notas_apagar on public.notas for delete to authenticated using (public.is_gm());
revoke all on public.notas from anon, authenticated;
grant select, insert, delete on public.notas to authenticated;
grant update (titulo, corpo, visivel) on public.notas to authenticated;

create or replace function public.notas_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.atualizada := now(); return new; end $$;
create trigger notas_touch before update on public.notas for each row execute function public.notas_touch();

do $$ begin
  alter publication supabase_realtime add table public.notas;
exception when undefined_object or duplicate_object then null;
end $$;
