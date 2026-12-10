-- Tétrade : classement en ligne
-- À coller dans Supabase : SQL Editor, nouvelle requête, puis « Run ». On peut le relancer sans risque.

create table if not exists public.scores (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  mode       text    not null check (mode in ('sprint', 'marathon')),
  name       text    not null check (char_length(name) between 1 and 16 and name = btrim(name) and name !~ '[[:cntrl:]]'),
  score      integer not null default 0 check (score >= 0),
  time_ms    integer not null check (time_ms between 1000 and 36000000),
  lines      integer not null check (lines between 0 and 10000),
  pieces     integer not null check (pieces between 1 and 50000),
  attack     integer not null default 0 check (attack between 0 and 50000),
  -- garde-fous contre les scores absurdes
  constraint vitesse_humaine check (pieces::bigint * 1000 <= time_ms::bigint * 15),
  constraint score_atteignable check (score::bigint <= lines::bigint * 50000 + pieces::bigint * 100),
  constraint sprint_complet check (mode <> 'sprint' or (lines >= 40 and pieces >= 100 and time_ms >= 10000))
);

create index if not exists scores_mode_nom on public.scores (mode, lower(name));

-- un seul envoi toutes les 15 secondes par pseudo
create or replace function public.scores_limite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.scores s
             where lower(s.name) = lower(new.name)
               and s.created_at > now() - interval '15 seconds') then
    raise exception 'Un seul envoi toutes les 15 secondes par pseudo';
  end if;
  return new;
end $$;

drop trigger if exists scores_limite on public.scores;
create trigger scores_limite before insert on public.scores
  for each row execute function public.scores_limite();

-- tout le monde peut lire et ajouter, personne ne peut modifier ni effacer
-- (toi, tu peux toujours supprimer une ligne depuis le Table Editor)
alter table public.scores enable row level security;
drop policy if exists "Lecture publique" on public.scores;
create policy "Lecture publique" on public.scores for select to anon, authenticated using (true);
drop policy if exists "Ajout public" on public.scores;
create policy "Ajout public" on public.scores for insert to anon, authenticated with check (true);
grant select, insert on public.scores to anon, authenticated;

-- meilleur résultat de chaque joueur, par mode
create or replace view public.top_sprint with (security_invoker = true) as
select name, score, time_ms, lines, pieces, attack, created_at from (
  select distinct on (lower(name)) name, score, time_ms, lines, pieces, attack, created_at
  from public.scores where mode = 'sprint'
  order by lower(name), time_ms asc, created_at asc
) meilleur;

create or replace view public.top_marathon with (security_invoker = true) as
select name, score, time_ms, lines, pieces, attack, created_at from (
  select distinct on (lower(name)) name, score, time_ms, lines, pieces, attack, created_at
  from public.scores where mode = 'marathon'
  order by lower(name), score desc, created_at asc
) meilleur;

grant select on public.top_sprint, public.top_marathon to anon, authenticated;
