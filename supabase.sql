-- À exécuter dans Supabase > SQL Editor > New query > Run (peut être relancé sans risque)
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

-- Chaque utilisateur ne voit et ne modifie que ses propres lignes
drop policy if exists "lire ses données"      on public.records;
drop policy if exists "ajouter ses données"   on public.records;
drop policy if exists "modifier ses données"  on public.records;
drop policy if exists "supprimer ses données" on public.records;
create policy "lire ses données"      on public.records for select using (auth.uid() = user_id);
create policy "ajouter ses données"   on public.records for insert with check (auth.uid() = user_id);
create policy "modifier ses données"  on public.records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "supprimer ses données" on public.records for delete using (auth.uid() = user_id);

-- IMPORTANT (règle Supabase 2026) : une nouvelle table n'est plus accessible à l'API tant qu'on ne l'autorise pas.
-- Seuls les utilisateurs connectés (authenticated) y ont accès, pas le public (anon).
grant select, insert, update, delete on table public.records to authenticated;
grant select, insert, update, delete on table public.records to service_role;


-- ---------- Sécurité renforcée ----------
-- Aucun accès pour les visiteurs non connectés (anon)
revoke all on table public.records from anon;

-- Contrôle des données reçues : types connus, identifiant court, taille limitée à 1 Mo par ligne
-- (« not valid » : ne bloque pas les lignes déjà présentes, vérifie toutes les nouvelles)
alter table public.records drop constraint if exists records_valid;
alter table public.records add constraint records_valid check (
  store in ('clients', 'impayes', 'rappels', 'ca', 'registre', 'masters', 'produits', 'documents', 'ussd', 'services', 'settings', 'entetes', 'ventes', 'coffre', 'epargne')
  and char_length(id) between 1 and 64
  and pg_column_size(data) < 1000000
  and updated_at > 0
) not valid;

-- Demande à l'API de relire le schéma
notify pgrst, 'reload schema';
