-- ZHILU v4: статус привязки Telegram в профиле.
-- Сам chat_id клиенту не отдаём — только «привязан / нет», и только про себя.
create or replace function public.my_telegram_linked()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select tg_chat_id is not null from public.profiles where id = auth.uid()), false)
$$;
create or replace function public.telegram_unlink()
returns void language sql security definer set search_path = public as $$
  update public.profiles set tg_chat_id = null, tg_link_code = null where id = auth.uid()
$$;
revoke all on function public.my_telegram_linked() from public, anon;
revoke all on function public.telegram_unlink() from public, anon;
grant execute on function public.my_telegram_linked() to authenticated;
grant execute on function public.telegram_unlink() to authenticated;
