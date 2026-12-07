-- ZHILU · схема базы данных для Supabase
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Скрипт можно запускать повторно: он ничего не ломает.

-- ───────── Профили ─────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null default '',
  city        text not null default 'Астана',
  role        text not null default 'resident' check (role in ('resident','osi','utility','akimat')),
  verified    boolean not null default false,   -- true = проверенный сотрудник теплосети/акимата (ставится вручную в Table Editor)
  bio         text not null default '',
  avatar_url  text,
  points      int  not null default 50,
  notify      jsonb not null default '{"sms":true,"email":true,"push":false}',
  created_at  timestamptz not null default now()
);

-- профиль создаётся автоматически при регистрации
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data->>'role','resident');
begin
  if r not in ('resident','osi','utility','akimat') then r := 'resident'; end if;
  insert into public.profiles (id, name, city, role)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'name',''),80),
          left(coalesce(new.raw_user_meta_data->>'city','Астана'),40),
          r)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- пользователь не может сам себе накрутить баллы или выдать статус «проверенный»
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated','anon') then
    new.points := old.points; new.verified := old.verified; new.role := old.role; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- ───────── Заявки об утечках ─────────
create table if not exists public.reports (
  id          text primary key default ('R-' || upper(substr(md5(random()::text || clock_timestamp()::text),1,6))),
  author      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  city        text not null,
  lat         double precision not null,
  lng         double precision not null,
  type        text not null check (type in ('melt','steam','burst','cold','ice')),
  sev         int  not null default 2 check (sev between 1 and 3),
  status      text not null default 'new' check (status in ('new','work','done')),
  addr        text not null check (length(addr) between 1 and 200),
  loss        int  not null default 0,
  votes       int  not null default 0,
  photo_url   text,
  comment     text not null default '' check (length(comment) <= 2000),
  anon        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists reports_city_idx on public.reports(city);

-- новая заявка: всегда «Новая», 0 голосов, автор +50 баллов
create or replace function public.report_before_insert() returns trigger
language plpgsql as $$
begin
  new.status := 'new'; new.votes := 0; new.author := auth.uid(); new.created_at := now();
  return new;
end $$;
drop trigger if exists report_before_insert on public.reports;
create trigger report_before_insert before insert on public.reports
  for each row execute function public.report_before_insert();

create or replace function public.report_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set points = points + 50 where id = new.author;
  return new;
end $$;
drop trigger if exists report_after_insert on public.reports;
create trigger report_after_insert after insert on public.reports
  for each row execute function public.report_after_insert();

-- при смене статуса нельзя трогать остальные поля; за «Устранено» автор получает +100
create or replace function public.report_before_update() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated','anon') then
    new.author := old.author; new.votes := old.votes; new.created_at := old.created_at; new.id := old.id;
  end if;
  return new;
end $$;
drop trigger if exists report_before_update on public.reports;
create trigger report_before_update before update on public.reports
  for each row execute function public.report_before_update();

create or replace function public.report_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    update public.profiles set points = points + 100 where id = new.author;
  end if;
  return new;
end $$;
drop trigger if exists report_after_update on public.reports;
create trigger report_after_update after update on public.reports
  for each row execute function public.report_after_update();

-- ───────── Подтверждения «вижу тоже» ─────────
create table if not exists public.votes (
  report_id  text not null references public.reports(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);
create or replace function public.vote_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.reports  set votes  = votes + 1  where id = new.report_id;
  update public.profiles set points = points + 5 where id = new.user_id;
  return new;
end $$;
drop trigger if exists vote_after_insert on public.votes;
create trigger vote_after_insert after insert on public.votes
  for each row execute function public.vote_after_insert();

-- ───────── Комментарии к статьям ─────────
create table if not exists public.comments (
  id         bigint generated always as identity primary key,
  post_id    text not null,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments(post_id);

-- ───────── Заявки на пилот, контакты, подписка ─────────
create table if not exists public.leads (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('pilot','contact','newsletter','sos')),
  payload    jsonb not null default '{}',
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ───────── Удаление своего аккаунта ─────────
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;

-- ───────── Права доступа (RLS) ─────────
alter table public.profiles enable row level security;
alter table public.reports  enable row level security;
alter table public.votes    enable row level security;
alter table public.comments enable row level security;
alter table public.leads    enable row level security;

drop policy if exists "profiles: читать всем"       on public.profiles;
drop policy if exists "profiles: менять свой"       on public.profiles;
create policy "profiles: читать всем"  on public.profiles for select using (true);
create policy "profiles: менять свой"  on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "reports: читать всем"        on public.reports;
drop policy if exists "reports: создавать свои"     on public.reports;
drop policy if exists "reports: статус — теплосеть" on public.reports;
drop policy if exists "reports: удалять свои"       on public.reports;
create policy "reports: читать всем"        on public.reports for select using (true);
create policy "reports: создавать свои"     on public.reports for insert to authenticated with check (true);
create policy "reports: статус — теплосеть" on public.reports for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.verified));
create policy "reports: удалять свои"       on public.reports for delete to authenticated using (author = auth.uid());

drop policy if exists "votes: видеть свои"  on public.votes;
drop policy if exists "votes: голосовать"   on public.votes;
create policy "votes: видеть свои" on public.votes for select to authenticated using (user_id = auth.uid());
create policy "votes: голосовать"  on public.votes for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "comments: читать всем"  on public.comments;
drop policy if exists "comments: писать"       on public.comments;
drop policy if exists "comments: удалять свои" on public.comments;
create policy "comments: читать всем"  on public.comments for select using (true);
create policy "comments: писать"       on public.comments for insert to authenticated with check (user_id = auth.uid());
create policy "comments: удалять свои" on public.comments for delete to authenticated using (user_id = auth.uid());

drop policy if exists "leads: отправлять" on public.leads;
create policy "leads: отправлять" on public.leads for insert to anon, authenticated with check (true);

-- ───────── Права на таблицы для сайта (новые проекты Supabase не выдают их сами) ─────────
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.reports, public.comments to anon, authenticated;
grant update (name, city, bio, avatar_url, notify) on public.profiles to authenticated;
grant insert, delete on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
grant select, insert on public.votes to authenticated;
grant insert, delete on public.comments to authenticated;
grant insert on public.leads to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ───────── Хранилище фото и аватарок ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "media: загружать в свою папку" on storage.objects;
drop policy if exists "media: менять своё"            on storage.objects;
drop policy if exists "media: удалять своё"           on storage.objects;
create policy "media: загружать в свою папку" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media: менять своё" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media: удалять своё" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
