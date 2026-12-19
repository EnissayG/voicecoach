-- Profil affiché (nom et photo). À coller dans Supabase > SQL Editor > Run, après schema.sql.
create table public.comptes (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nom text check (char_length(nom) <= 40),
  photo text check (photo like 'data:image/jpeg;base64,%' and char_length(photo) <= 100000)  -- 256 × 256 px
);
alter table public.comptes enable row level security;
revoke all on public.comptes from anon, authenticated;
grant select, insert, update on public.comptes to authenticated;
create policy lire on public.comptes for select to authenticated using ((select auth.uid()) = user_id);
create policy ajouter on public.comptes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy modifier on public.comptes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
