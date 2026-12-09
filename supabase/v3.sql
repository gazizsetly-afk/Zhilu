-- ZHILU · обновление v3 (запускать после schema.sql и admin.sql). Можно запускать повторно.

-- ───────── Новый тип заявки: «холодно в квартире» + температура в комнате ─────────
alter table public.reports drop constraint if exists reports_type_check;
alter table public.reports add constraint reports_type_check check (type in ('melt','steam','burst','cold','ice','apt'));
alter table public.reports add column if not exists room_temp numeric;
alter table public.reports drop constraint if exists reports_room_temp_check;
alter table public.reports add constraint reports_room_temp_check check (room_temp is null or room_temp between -30 and 40);

-- ───────── Жалобы на заявки (спам, фейк) ─────────
alter table public.leads drop constraint if exists leads_kind_check;
alter table public.leads add constraint leads_kind_check check (kind in ('pilot','contact','newsletter','sos','abuse'));

-- ───────── Передача заявки в органы (eOtinish, 109, акимат, теплосеть) ─────────
create table if not exists public.report_events (
  id         bigint generated always as identity primary key,
  report_id  text not null references public.reports(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null default 'forwarded' check (kind in ('forwarded')),
  channel    text not null check (channel in ('eotinish','109','akimat','utility','other')),
  created_at timestamptz not null default now(),
  unique (report_id, user_id, kind, channel)
);
alter table public.report_events enable row level security;
drop policy if exists "events: читать всем" on public.report_events;
drop policy if exists "events: добавлять свои" on public.report_events;
create policy "events: читать всем"     on public.report_events for select using (true);
create policy "events: добавлять свои" on public.report_events for insert to authenticated with check (user_id = auth.uid());
grant select on public.report_events to anon, authenticated;
grant insert on public.report_events to authenticated;

-- ───────── Уведомления на сайте (колокольчик) ─────────
create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  link       text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notif: свои" on public.notifications;
drop policy if exists "notif: отметить прочитанным" on public.notifications;
drop policy if exists "notif: удалить свои" on public.notifications;
create policy "notif: свои"                 on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notif: отметить прочитанным" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notif: удалить свои"         on public.notifications for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

create or replace function public.notify(uid uuid, msg text, lnk text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, text, link) values (uid, msg, lnk);
$$;
revoke all on function public.notify(uuid, text, text) from public, anon, authenticated;

-- статус заявки изменился → автору
create or replace function public.report_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    update public.profiles set points = points + 100 where id = new.author;
  end if;
  if new.status <> old.status then
    perform public.notify(new.author,
      'Заявка ' || new.id || ': ' || case new.status when 'work' then 'теплосеть взяла в работу' when 'done' then 'утечку устранили! +100 баллов' else 'статус изменён' end,
      'map.html?id=' || new.id);
  end if;
  return new;
end $$;

-- сосед подтвердил → автору
create or replace function public.vote_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  update public.reports  set votes  = votes + 1  where id = new.report_id returning author into a;
  update public.profiles set points = points + 5 where id = new.user_id;
  if a is not null and a <> new.user_id then
    perform public.notify(a, 'Сосед подтвердил вашу заявку ' || new.report_id || ' — она поднялась в очереди', 'map.html?id=' || new.report_id);
  end if;
  return new;
end $$;

-- заявку передали в органы → автору (если передал не он сам)
create or replace function public.event_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  select author into a from public.reports where id = new.report_id;
  if a is not null and a <> new.user_id then
    perform public.notify(a, 'Вашу заявку ' || new.report_id || ' передали в ' ||
      case new.channel when 'eotinish' then 'eOtinish' when '109' then 'службу 109' when 'akimat' then 'акимат' when 'utility' then 'теплосеть' else 'органы' end,
      'map.html?id=' || new.report_id);
  end if;
  return new;
end $$;
drop trigger if exists event_after_insert on public.report_events;
create trigger event_after_insert after insert on public.report_events for each row execute function public.event_after_insert();

-- приветствие новым пользователям
create or replace function public.welcome_after_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.id, 'Добро пожаловать в ZHILU! Первая заявка — +50 баллов. Нажмите «Сообщить», когда увидите проталину или пар.', 'report.html');
  return new;
end $$;
drop trigger if exists welcome_after_profile on public.profiles;
create trigger welcome_after_profile after insert on public.profiles for each row execute function public.welcome_after_profile();

-- ───────── Telegram: привязка аккаунта и черновики заявок из бота ─────────
alter table public.profiles add column if not exists tg_chat_id bigint unique;
alter table public.profiles add column if not exists tg_link_code text unique;
grant update (tg_link_code) on public.profiles to authenticated;
create table if not exists public.tg_sessions (
  chat_id bigint primary key, lat double precision, lng double precision, type text, photo_file_id text, step text,
  updated_at timestamptz not null default now()
);
alter table public.tg_sessions enable row level security;   -- политик нет: доступ только у бота (service role)
-- бот создаёт заявки от имени пользователя: разрешаем service role задавать автора
create or replace function public.report_before_insert() returns trigger
language plpgsql as $$
begin
  new.status := 'new'; new.votes := 0; new.created_at := now();
  if auth.uid() is not null then new.author := auth.uid(); end if;
  if new.author is null then raise exception 'author required'; end if;
  return new;
end $$;

-- ───────── Безопасность: служебные поля Telegram никому не видны ─────────
-- (публично читаются только поля для рейтинга и профиля; tg_chat_id и tg_link_code — нет)
revoke select on public.profiles from anon, authenticated;
grant select (id, name, city, role, verified, is_admin, bio, avatar_url, points, notify, created_at) on public.profiles to anon, authenticated;

-- ───────── Серверная роль (Telegram-бот, функции) — в новых проектах Supabase права не выдаются сами ─────────
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
