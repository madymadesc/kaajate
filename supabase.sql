-- À exécuter une seule fois : Supabase > SQL Editor > New query > Run
create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  store      text    not null,
  id         text    not null,
  data       jsonb   not null,
  updated_at bigint  not null,
  deleted    boolean not null default false,
  primary key (user_id, store, id)
);

create index if not exists records_user_updated on public.records (user_id, updated_at);

alter table public.records enable row level security;

create policy "lire ses données"     on public.records for select using (auth.uid() = user_id);
create policy "ajouter ses données"  on public.records for insert with check (auth.uid() = user_id);
create policy "modifier ses données" on public.records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "supprimer ses données" on public.records for delete using (auth.uid() = user_id);
