-- ZHILU · админ-панель (запускать ПОСЛЕ schema.sql). Можно запускать повторно.

-- ───────── Роль администратора ─────────
alter table public.profiles add column if not exists is_admin boolean not null default false;

-- пользователь не может сам себе выдать админа/проверку/баллы
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated','anon') then
    new.points := old.points; new.verified := old.verified; new.role := old.role;
    new.created_at := old.created_at; new.is_admin := old.is_admin;
  end if;
  return new;
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- ───────── Настройки сайта (цвета, тексты, блоки, меню, фото) ─────────
create table if not exists public.site_settings (
  key        text primary key,
  value      jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
insert into public.site_settings (key, value) values ('site', '{}') on conflict (key) do nothing;
alter table public.site_settings enable row level security;
drop policy if exists "site: читать всем"   on public.site_settings;
drop policy if exists "site: менять админу" on public.site_settings;
drop policy if exists "site: создавать админу" on public.site_settings;
create policy "site: читать всем"      on public.site_settings for select using (true);
create policy "site: менять админу"    on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "site: создавать админу" on public.site_settings for insert to authenticated with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;

-- ───────── Реклама и объявления ─────────
create table if not exists public.ads (
  id         bigint generated always as identity primary key,
  placement  text not null check (placement in ('top','home','map','journal')),
  title      text not null default '' check (length(title) <= 120),
  body       text not null default '' check (length(body) <= 600),
  image_url  text,
  link       text,
  cta        text not null default 'Подробнее',
  active     boolean not null default true,
  sort       int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.ads enable row level security;
drop policy if exists "ads: видеть активные" on public.ads;
drop policy if exists "ads: админ создаёт"   on public.ads;
drop policy if exists "ads: админ меняет"    on public.ads;
drop policy if exists "ads: админ удаляет"   on public.ads;
create policy "ads: видеть активные" on public.ads for select using (active or public.is_admin());
create policy "ads: админ создаёт"   on public.ads for insert to authenticated with check (public.is_admin());
create policy "ads: админ меняет"    on public.ads for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "ads: админ удаляет"   on public.ads for delete to authenticated using (public.is_admin());
grant select on public.ads to anon, authenticated;
grant insert, update, delete on public.ads to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ───────── Модерация заявок ─────────
drop policy if exists "reports: админ меняет"  on public.reports;
drop policy if exists "reports: админ удаляет" on public.reports;
create policy "reports: админ меняет"  on public.reports for update to authenticated using (public.is_admin());
create policy "reports: админ удаляет" on public.reports for delete to authenticated using (public.is_admin());

-- ───────── Обращения (пилот, контакты, подписка, SOS) ─────────
drop policy if exists "leads: читать админу"   on public.leads;
drop policy if exists "leads: удалять админу"  on public.leads;
create policy "leads: читать админу"  on public.leads for select to authenticated using (public.is_admin());
create policy "leads: удалять админу" on public.leads for delete to authenticated using (public.is_admin());
grant select, delete on public.leads to authenticated;

-- ───────── Комментарии: админ удаляет любые ─────────
drop policy if exists "comments: админ удаляет" on public.comments;
create policy "comments: админ удаляет" on public.comments for delete to authenticated using (public.is_admin());

-- ───────── Пользователи: список и права (только через функции) ─────────
create or replace function public.admin_users()
returns table (id uuid, email text, name text, city text, role text, verified boolean, is_admin boolean, points int, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Только для администраторов'; end if;
  return query select p.id, u.email::text, p.name, p.city, p.role, p.verified, p.is_admin, p.points, p.created_at
    from public.profiles p join auth.users u on u.id = p.id order by p.created_at desc;
end $$;

create or replace function public.admin_set_user(uid uuid, p_verified boolean, p_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Только для администраторов'; end if;
  if uid = auth.uid() and not p_admin then raise exception 'Нельзя снять права администратора с самого себя'; end if;
  update public.profiles set verified = p_verified, is_admin = p_admin where id = uid;
end $$;

revoke all on function public.admin_users() from public, anon;
revoke all on function public.admin_set_user(uuid, boolean, boolean) from public, anon;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_set_user(uuid, boolean, boolean) to authenticated;

-- ───────── Файлы сайта (фон, логотип, реклама, фото команды) — папка media/site ─────────
drop policy if exists "media: админ загружает site" on storage.objects;
drop policy if exists "media: админ меняет site"    on storage.objects;
drop policy if exists "media: админ удаляет site"   on storage.objects;
create policy "media: админ загружает site" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = 'site' and public.is_admin());
create policy "media: админ меняет site" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = 'site' and public.is_admin());
create policy "media: админ удаляет site" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = 'site' and public.is_admin());

-- ───────── Первый админ ─────────
-- Выдать права: update public.profiles set is_admin = true
--   where id = (select id from auth.users where email = 'ваша@почта');
