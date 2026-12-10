-- Tetrazz : comptes joueurs, parties et classements.
-- À coller dans Supabase : SQL Editor, nouvelle requête, puis « Run ». On peut le relancer sans risque.

-- ─── Profils : un par compte, avec un pseudo unique ─────────────────────────────

create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z0-9_-]{3,16}$'),
  created_at timestamptz not null default now(),
  -- progression du mode Zen, qui n'a pas de fin
  zen_level  integer not null default 1 check (zen_level between 1 and 100000),
  zen_lines  integer not null default 0 check (zen_lines between 0 and 100000000),
  zen_score  bigint  not null default 0 check (zen_score between 0 and 100000000000)
);
create unique index if not exists profiles_username_unique on public.profiles (lower(username));

-- ─── Parties terminées (40 lignes et Blitz) ─────────────────────────────────────

create table if not exists public.games (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  mode       text    not null check (mode in ('sprint', 'blitz')),
  completed  boolean not null,          -- 40 lignes faites, ou 2 minutes de Blitz tenues
  score      integer not null default 0 check (score >= 0),
  time_ms    integer not null check (time_ms between 1000 and 3600000),
  lines      integer not null check (lines between 0 and 10000),
  pieces     integer not null check (pieces between 1 and 50000),
  attack     integer not null default 0 check (attack between 0 and 50000),
  -- garde-fous contre les valeurs impossibles
  constraint vitesse_humaine  check (pieces::bigint * 1000 <= time_ms::bigint * 15),
  constraint score_atteignable check (score::bigint <= lines::bigint * 50000 + pieces::bigint * 100),
  constraint sprint_valide    check (mode <> 'sprint' or not completed or (lines >= 40 and pieces >= 100 and time_ms >= 10000)),
  constraint blitz_valide     check (mode <> 'blitz' or (time_ms <= 121000 and (not completed or time_ms >= 119000)))
);
create index if not exists games_user_recent on public.games (user_id, created_at desc);
create index if not exists games_mode_user  on public.games (mode, user_id) where completed;

-- une partie enregistrée toutes les 5 secondes au plus par joueur
create or replace function public.games_limite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.games g
             where g.user_id = new.user_id and g.created_at > now() - interval '5 seconds') then
    raise exception 'Trop de parties envoyées d''affilée';
  end if;
  return new;
end $$;
drop trigger if exists games_limite on public.games;
create trigger games_limite before insert on public.games
  for each row execute function public.games_limite();

-- ─── Droits : tout le monde lit, chacun n'écrit que ses propres lignes ─────────

alter table public.profiles enable row level security;
alter table public.games    enable row level security;

drop policy if exists "Profils publics"        on public.profiles;
drop policy if exists "Créer son profil"       on public.profiles;
drop policy if exists "Modifier son profil"    on public.profiles;
create policy "Profils publics"     on public.profiles for select to anon, authenticated using (true);
create policy "Créer son profil"    on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Modifier son profil" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Parties publiques"      on public.games;
drop policy if exists "Ajouter ses parties"    on public.games;
create policy "Parties publiques"   on public.games for select to anon, authenticated using (true);
create policy "Ajouter ses parties" on public.games for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.profiles, public.games from anon, authenticated;
grant select on public.profiles, public.games to anon, authenticated;
grant insert (id, username) on public.profiles to authenticated;
grant update (username, zen_level, zen_lines, zen_score) on public.profiles to authenticated;
grant insert (mode, completed, score, time_ms, lines, pieces, attack) on public.games to authenticated;

-- ─── Classements : le meilleur résultat de chaque joueur ────────────────────────

create or replace view public.leaderboard_sprint with (security_invoker = true) as
select p.username, b.time_ms, b.pieces, b.attack, b.created_at
from (
  select distinct on (user_id) user_id, time_ms, pieces, attack, created_at
  from public.games where mode = 'sprint' and completed
  order by user_id, time_ms asc, created_at asc
) b join public.profiles p on p.id = b.user_id;

create or replace view public.leaderboard_blitz with (security_invoker = true) as
select p.username, b.score, b.lines, b.pieces, b.time_ms, b.created_at,
       -- record 40 lignes du joueur, qui donne son titre et la couleur de son pseudo
       (select min(s.time_ms) from public.games s where s.user_id = b.user_id and s.mode = 'sprint' and s.completed) as best_sprint
from (
  select distinct on (user_id) user_id, score, lines, pieces, time_ms, created_at
  from public.games where mode = 'blitz' and completed
  order by user_id, score desc, created_at asc
) b join public.profiles p on p.id = b.user_id;

-- dernières parties terminées, pour la page d'accueil
create or replace view public.recent_games with (security_invoker = true) as
select p.username, g.mode, g.score, g.time_ms, g.lines, g.pieces, g.created_at,
       (select min(s.time_ms) from public.games s where s.user_id = g.user_id and s.mode = 'sprint' and s.completed) as best_sprint
from public.games g join public.profiles p on p.id = g.user_id
where g.completed
order by g.created_at desc
limit 20;

-- chiffres du site, pour la page d'accueil
create or replace view public.site_stats with (security_invoker = true) as
select (select count(*) from public.profiles)::integer        as players,
       (select count(*) from public.games)::integer           as games,
       (select coalesce(sum(lines), 0) from public.games)::bigint  as lines,
       (select coalesce(sum(pieces), 0) from public.games)::bigint as pieces;

-- statistiques d'un joueur, pour sa page de profil
create or replace view public.player_stats with (security_invoker = true) as
select user_id,
       count(*)::integer                                              as games,
       coalesce(sum(lines), 0)::bigint                                as lines,
       coalesce(sum(pieces), 0)::bigint                               as pieces,
       coalesce(sum(time_ms), 0)::bigint                              as time_ms,
       min(time_ms) filter (where mode = 'sprint' and completed)      as best_sprint,
       max(score)   filter (where mode = 'blitz' and completed)       as best_blitz,
       count(*)     filter (where mode = 'sprint' and completed)::integer as sprints_done,
       count(*)     filter (where mode = 'blitz' and completed)::integer  as blitz_done
from public.games group by user_id;

grant select on public.leaderboard_sprint, public.leaderboard_blitz, public.player_stats,
                public.recent_games, public.site_stats to anon, authenticated;

-- ─── Supprimer son compte (et toutes ses parties) ───────────────────────────────

create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
