# Как запустить Telegram-бота ZHILU (≈15 минут)

Код бота готов: `supabase/functions/telegram-bot/index.ts`. Он работает как функция Supabase — отдельный сервер не нужен.
Перед этим должен быть применён `supabase/v3.sql`.

## 1. Создать бота (делаете вы, в Telegram)
1. Откройте **@BotFather** → `/newbot`.
2. Имя: `ZHILU`, юзернейм: например `zhilu_kz_bot` (должен кончаться на `bot`).
3. BotFather пришлёт **токен** вида `123456:ABC…`. Это секрет: никому не показывайте и не вставляйте в код сайта.

## 2. Загрузить функцию в Supabase
Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**:
- имя функции: `telegram-bot`;
- вставьте весь код из `supabase/functions/telegram-bot/index.ts`;
- **Deploy**.
В настройках функции выключите **Verify JWT** (Telegram не умеет его присылать — вместо этого функция проверяет свой секрет).

## 3. Секреты функции
Supabase → **Edge Functions → Secrets** → добавить:
- `TELEGRAM_BOT_TOKEN` = токен от BotFather;
- `TELEGRAM_WEBHOOK_SECRET` = любая длинная случайная строка (придумайте сами, латиницей и цифрами).

## 4. Подключить бота к функции (один раз)
Откройте в браузере, подставив свои значения:
```
(или проще: откройте https://vwfkzqrwrkuxtvvarwgx.supabase.co/functions/v1/telegram-bot?setup=1 — функция подключит себя сама; состояние: ...?status=1)
```
Ответ должен быть `"ok":true`.

## 5. Включить кнопку на сайте
В `assets/config.js` впишите имя бота: `telegramBot: "zhilu_kz_bot"` и залейте сайт.
Теперь в **Профиль → Настройки** кнопка «Подключить Telegram» откроет бота и привяжет аккаунт.

## 6. (по желанию) Статусы заявок в Telegram
Supabase → **Database → Webhooks** → Create:
- таблица `public.notifications`, событие **Insert**;
- тип **HTTP Request**, метод POST, URL функции `…/functions/v1/telegram-bot`;
- заголовок `x-zhilu-secret` = тот же `TELEGRAM_WEBHOOK_SECRET`.

## Как пользоваться
- `/start` — приветствие; привязка идёт по кнопке на сайте.
- Отправить 📍 геолокацию → выбрать «что видите» → (фото) → написать адрес → заявка на карте.
- `/cancel` — отменить незаконченную заявку.
