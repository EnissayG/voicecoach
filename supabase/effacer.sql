-- Facultatif. Autorise « Recommencer à zéro » à supprimer tes lignes au complet.
-- Sans ce script, l'app vide le contenu des lignes et n'en laisse que la date.
-- À coller dans Supabase > SQL Editor > Run, après schema.sql.
do $$
declare t text;
begin
  foreach t in array array['profils', 'calibrations', 'seances', 'analyses'] loop
    execute format('grant delete on public.%I to authenticated', t);
    execute format('drop policy if exists supprimer on public.%I', t);
    execute format('create policy supprimer on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
