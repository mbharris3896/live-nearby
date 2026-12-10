-- Live Nearby database setup
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.
-- Safe to run once on a new, empty project.

-- ---------- Tables ----------

create table public.cities (
  id    text primary key,              -- e.g. 'oldtown'
  name  text not null,                 -- 'Old Town Alexandria, VA'
  short text not null,                 -- 'Old Town'
  lat   double precision not null,
  lng   double precision not null,
  zoom  int not null default 16,
  note  text,
  sort  int not null default 0
);

create table public.venues (
  id         uuid primary key default gen_random_uuid(),
  city_id    text not null references public.cities(id),
  name       text not null check (char_length(name) between 1 and 80),
  address    text check (char_length(address) <= 120),
  lat        double precision not null,
  lng        double precision not null,
  approved   boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.shows (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues(id) on delete cascade,
  band       text not null check (char_length(band) between 1 and 80),
  show_date  date not null,
  start_time time not null,
  end_time   time not null,
  genre      text not null check (genre in ('Irish','Jazz','Rock & covers','Blues','Country','Acoustic','Other')),
  cover      text not null default 'Free' check (char_length(cover) <= 20),
  weekly     boolean not null default false,
  posted_as  text not null default 'band' check (posted_as in ('band','venue')),
  posted_by  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

create index shows_date_idx on public.shows (show_date);
create index shows_venue_idx on public.shows (venue_id);

-- ---------- Helpers ----------

-- True when the signed-in person is an admin.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Make a profile row for every new sign-up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Non-admins can never approve their own venue or make themselves admin.
create or replace function public.guard_venue()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is empty when run from the SQL editor, which is trusted.
  if auth.uid() is not null and not public.is_admin() then new.approved := false; end if;
  return new;
end;
$$;
create trigger venues_guard before insert on public.venues
  for each row execute function public.guard_venue();

create or replace function public.guard_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then new.is_admin := old.is_admin; end if;
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile();

-- ---------- Security rules (row level security) ----------

alter table public.cities   enable row level security;
alter table public.venues   enable row level security;
alter table public.profiles enable row level security;
alter table public.shows    enable row level security;

-- Cities: everyone reads, only admins change.
create policy "cities readable" on public.cities for select using (true);
create policy "cities admin write" on public.cities for all using (public.is_admin()) with check (public.is_admin());

-- Venues: everyone sees approved ones; people see their own suggestions; admins see all.
create policy "venues readable" on public.venues for select
  using (approved or created_by = auth.uid() or public.is_admin());
create policy "venues suggest" on public.venues for insert to authenticated
  with check (created_by = auth.uid());
create policy "venues admin update" on public.venues for update using (public.is_admin()) with check (public.is_admin());
create policy "venues admin delete" on public.venues for delete using (public.is_admin());

-- Profiles: you see and edit your own; admins see all.
create policy "profiles own read" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles own update" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- Shows: everyone reads; signed-in people post as themselves at approved venues;
-- you edit or remove your own; admins can remove any.
create policy "shows readable" on public.shows for select using (true);
create policy "shows post" on public.shows for insert to authenticated
  with check (
    posted_by = auth.uid()
    and exists (select 1 from public.venues v where v.id = venue_id and v.approved)
  );
create policy "shows own update" on public.shows for update
  using (posted_by = auth.uid() or public.is_admin())
  with check (posted_by = auth.uid() or public.is_admin());
create policy "shows own delete" on public.shows for delete
  using (posted_by = auth.uid() or public.is_admin());

-- ---------- Starting data ----------
-- Map positions are approximate: fix any pin on the admin page by dragging it.

insert into public.cities (id, name, short, lat, lng, zoom, note, sort) values
  ('oldtown', 'Old Town Alexandria, VA', 'Old Town', 38.8050, -77.0470, 16, null, 1),
  ('capemay', 'Cape May, NJ', 'Cape May', 38.9330, -74.9185, 16, 'Many spots are busiest in summer.', 2);

insert into public.venues (city_id, name, address, lat, lng, approved) values
  ('oldtown', 'Blackwall Hitch', '5 Cameron St', 38.8058, -77.0394, true),
  ('oldtown', 'Daniel O''Connell''s', '112 King St', 38.8044, -77.0408, true),
  ('oldtown', '219 Restaurant · Basin Street Lounge', '219 King St', 38.8046, -77.0425, true),
  ('oldtown', 'Murphy''s Grand Irish Pub', '713 King St', 38.8053, -77.0478, true),
  ('oldtown', 'The Light Horse', '715 King St', 38.8051, -77.0480, true),
  ('oldtown', 'Augie''s Mussel House', '1106 King St', 38.8061, -77.0527, true),
  ('oldtown', 'Laporta''s', '1600 Duke St', 38.8044, -77.0596, true),
  ('capemay', 'The Rusty Nail', '205 Beach Ave', 38.9316, -74.9254, true),
  ('capemay', 'Carney''s', '401 Beach Ave', 38.9322, -74.9218, true),
  ('capemay', 'Cabanas Beach Bar & Grill', '429 Beach Ave', 38.9324, -74.9210, true),
  ('capemay', 'The Ugly Mug', '426 Washington St Mall', 38.9343, -74.9220, true),
  ('capemay', 'King Edward Bar at the Chalfonte', '301 Howard St', 38.9345, -74.9178, true),
  ('capemay', 'Harry''s Ocean Bar & Grille', '1025 Beach Ave', 38.9348, -74.9110, true);

-- ---------- Make yourself the admin (run AFTER you sign in on the site once) ----------
-- update public.profiles set is_admin = true
--   where id = (select id from auth.users where email = 'YOUR-EMAIL@example.com');
