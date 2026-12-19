-- Coach voix : schéma. À coller dans Supabase > SQL Editor > Run.
create table public.profils (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ref_hz real check (ref_hz between 60 and 350),   -- voix posée ; null = non calibrée
  p10_hz real, p90_hz real,                        -- plage de la voix parlée
  ref_art real,                                    -- débit de référence (syllabes/s)
  grave_hz real, aigu_hz real, etendue_st real, position_pct real,
  mmhmm_hz real, voyelle_hz real, rsb_db real,
  source text, prises jsonb not null default '[]',
  calibre_le timestamptz, corrige_le timestamptz,
  modifie_le timestamptz not null,
  recu_le timestamptz not null default now()
);
create table public.calibrations (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  ref_hz real not null check (ref_hz between 60 and 350),
  p10_hz real, p90_hz real, ref_art real,
  grave_hz real, aigu_hz real, etendue_st real, position_pct real,
  mmhmm_hz real, voyelle_hz real, rsb_db real,
  source text, prises jsonb not null default '[]',
  calibre_le timestamptz not null,
  annulee boolean not null default false,          -- « Revenir à l'ancienne valeur »
  modifie_le timestamptz not null,
  recu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create table public.seances (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  jour date not null,
  debut timestamptz not null, fin timestamptz,
  termine boolean not null default false,
  etapes jsonb not null default '[]',              -- prise retenue pour chaque étape (chiffres + texte)
  modifie_le timestamptz not null,
  recu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create table public.analyses (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  origine text not null check (origine in ('studio', 'routine')),
  seance_id text, etape text,                      -- remplis seulement pour une prise de routine
  faite_le timestamptz not null,
  phrase text check (char_length(phrase) <= 200),
  indice smallint check (indice between 0 and 100),
  fins_descend smallint, fins_total smallint,
  hz real, ecart_st real, debit real, pause_decision real,
  tics smallint, reussie boolean,
  priorites text[] not null default '{}',
  modifie_le timestamptz not null,
  recu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index on public.calibrations (user_id, recu_le);
create index on public.seances (user_id, recu_le);
create index on public.analyses (user_id, recu_le);

-- La version la plus récente gagne : une écriture plus ancienne est ignorée.
create function public.garder_plus_recent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.modifie_le < old.modifie_le then return null; end if;
  new.recu_le := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profils', 'calibrations', 'seances', 'analyses'] loop
    execute format('create trigger plus_recent before insert or update on public.%I for each row execute function public.garder_plus_recent()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy lire on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy ajouter on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy modifier on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
