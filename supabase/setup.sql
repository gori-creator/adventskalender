-- ════════════════════════════════════════════════════════════════
--  Adventskalender – Supabase Setup
--  Einmal komplett im Supabase SQL Editor ausführen ("Run").
--  Kann gefahrlos mehrfach ausgeführt werden.
-- ════════════════════════════════════════════════════════════════

-- Welche Tür darf heute offen sein? (0 = noch keine, 24 = alle)
-- Gerechnet wird immer in deutscher Zeit, also ab 0:00 Uhr Berlin.
create or replace function public.advent_today() returns int
language sql stable as $$
  select case
    when extract(month from now() at time zone 'Europe/Berlin') = 12
      then least(extract(day from now() at time zone 'Europe/Berlin')::int, 24)
    when extract(month from now() at time zone 'Europe/Berlin') <= 2 then 24
    else 0
  end;
$$;

-- Türchen
create table if not exists public.doors (
  day        int primary key check (day between 1 and 24),
  title      text not null default '',
  blocks     jsonb not null default '[]'::jsonb,
  opened_at  timestamptz,
  updated_at timestamptz not null default now()
);

-- Wer darf bearbeiten?
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Zugriff über die API freigeben (neue Supabase-Projekte tun das nicht mehr automatisch).
-- Was jemand wirklich sehen darf, regeln darunter die Row-Level-Security-Regeln.
grant usage on schema public to anon, authenticated;
grant select on public.doors to anon, authenticated;
grant insert, update, delete on public.doors to authenticated;
grant execute on function public.advent_today() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.doors  enable row level security;
alter table public.admins enable row level security;  -- keine Policies = über die API unsichtbar

drop policy if exists "doors read"   on public.doors;
drop policy if exists "doors insert" on public.doors;
drop policy if exists "doors update" on public.doors;
drop policy if exists "doors delete" on public.doors;

-- Lesen: nur Türen, die schon offen sind (Admin sieht alles)
create policy "doors read" on public.doors for select to anon, authenticated
  using (day <= public.advent_today() or public.is_admin());
create policy "doors insert" on public.doors for insert to authenticated
  with check (public.is_admin());
create policy "doors update" on public.doors for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "doors delete" on public.doors for delete to authenticated
  using (public.is_admin());

-- "Geöffnet um …" merken (darf jeder, aber nur für offene Türen und nur einmal)
create or replace function public.mark_opened(d int) returns void
language sql security definer set search_path = public as $$
  update public.doors set opened_at = now()
  where day = d and opened_at is null and d <= public.advent_today();
$$;
revoke all on function public.mark_opened(int) from public;
grant execute on function public.mark_opened(int) to anon, authenticated;

-- ── Speicher für Bilder, Videos, Audios ──
-- Dateien liegen unter "<tag>/<datei>", z. B. "5/ab12cd.jpg"
insert into storage.buckets (id, name, public, file_size_limit)
values ('advent', 'advent', false, 52428800)  -- 50 MB pro Datei (Free-Plan-Maximum)
on conflict (id) do update set public = false;

drop policy if exists "advent read"   on storage.objects;
drop policy if exists "advent insert" on storage.objects;
drop policy if exists "advent update" on storage.objects;
drop policy if exists "advent delete" on storage.objects;

create policy "advent read" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'advent' and (
      public.is_admin()
      or (case when split_part(name, '/', 1) ~ '^[0-9]{1,2}$'
               then split_part(name, '/', 1)::int else 99 end) <= public.advent_today()
    )
  );
create policy "advent insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'advent' and public.is_admin());
create policy "advent update" on storage.objects for update to authenticated
  using (bucket_id = 'advent' and public.is_admin());
create policy "advent delete" on storage.objects for delete to authenticated
  using (bucket_id = 'advent' and public.is_admin());

-- ════════════════════════════════════════════════════════════════
--  SCHRITT 2 (separat, NACHDEM du unter Authentication → Users
--  deinen eigenen Benutzer angelegt hast):
--
--    insert into public.admins (user_id) select id from auth.users
--    on conflict do nothing;
--
--  Danach unter Authentication → Sign In / Providers die Option
--  "Allow new users to sign up" ausschalten.
-- ════════════════════════════════════════════════════════════════
