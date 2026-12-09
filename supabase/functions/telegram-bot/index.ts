// ZHILU · Telegram-бот (Supabase Edge Function).
// Что умеет:
//   1) /start <код> — привязывает Telegram к аккаунту ZHILU (код берётся в Профиле → «Подключить Telegram»);
//   2) заявка прямо из чата: геолокация → что видите → (фото) → адрес → заявка на карте;
//   3) пересылает уведомления сайта (статус заявки, подтверждения) в Telegram — через Database Webhook на таблицу notifications.
// Нужны секреты функции: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET. SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.
import { createClient } from "npm:@supabase/supabase-js@2";

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const SITE = Deno.env.get("ZHILU_SITE") ?? "https://gazizsetly-afk.github.io/Zhilu/";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TG = `https://api.telegram.org/bot${TOKEN}`;
// Telegram принимает в secret_token только A-Z a-z 0-9 _ -, поэтому отдаём ему SHA-256 от нашего секрета (hex) — подойдёт любой секрет
const TG_SECRET = SECRET
  ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SECRET)))].map((b) => b.toString(16).padStart(2, "0")).join("")
  : "";

const CITIES: Record<string, [number, number]> = {
  "Экибастуз": [51.729, 75.322], "Риддер": [50.344, 83.513], "Алматы": [43.238, 76.889], "Астана": [51.128, 71.43],
  "Караганда": [49.806, 73.085], "Павлодар": [52.287, 76.967], "Усть-Каменогорск": [49.948, 82.628], "Семей": [50.411, 80.227],
  "Темиртау": [50.054, 72.964], "Шымкент": [42.341, 69.59], "Актобе": [50.283, 57.167], "Костанай": [53.214, 63.624],
  "Петропавловск": [54.866, 69.135], "Уральск": [51.233, 51.367], "Кокшетау": [53.283, 69.383],
};
const TYPES: [string, string][] = [["melt", "Проталина на снегу"], ["steam", "Пар из грунта / люка"], ["burst", "Прорыв трубы"],
  ["cold", "Холодные батареи"], ["ice", "Наледь у теплотрассы"], ["apt", "Холодно в квартире"]];
const LOSS: Record<string, number> = { melt: 40, steam: 65, burst: 140, cold: 12, ice: 25, apt: 8 };

async function tg(method: string, body: unknown) {
  const r = await fetch(`${TG}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}
const say = (chat: number, text: string, extra: Record<string, unknown> = {}) => tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...extra });

function nearestCity(lat: number, lng: number) {
  let best = "Астана", d = Infinity;
  for (const [n, [a, b]] of Object.entries(CITIES)) { const x = (a - lat) ** 2 + (b - lng) ** 2; if (x < d) { d = x; best = n; } }
  return best;
}
async function profileByChat(chat: number) {
  const { data } = await db.from("profiles").select("id,name").eq("tg_chat_id", chat).maybeSingle();
  return data;
}
async function session(chat: number) {
  const { data } = await db.from("tg_sessions").select("*").eq("chat_id", chat).maybeSingle();
  return data ?? { chat_id: chat };
}
const saveSession = (s: Record<string, unknown>) => db.from("tg_sessions").upsert({ ...s, updated_at: new Date().toISOString() });
const clearSession = (chat: number) => db.from("tg_sessions").delete().eq("chat_id", chat);

async function uploadPhoto(fileId: string, userId: string) {
  const f = await tg("getFile", { file_id: fileId });
  if (!f.ok) return null;
  const bin = await (await fetch(`https://api.telegram.org/file/bot${TOKEN}/${f.result.file_path}`)).arrayBuffer();
  const path = `${userId}/tg-${Date.now()}.jpg`;
  const { error } = await db.storage.from("media").upload(path, bin, { contentType: "image/jpeg" });
  if (error) return null;
  return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}

async function onMessage(m: any) {
  const chat: number = m.chat.id;
  const text: string = (m.text ?? "").trim();

  // привязка аккаунта
  if (text.startsWith("/start")) {
    const code = text.split(/\s+/)[1];
    if (code) {
      const { data } = await db.from("profiles").update({ tg_chat_id: chat, tg_link_code: null }).eq("tg_link_code", code).select("name").maybeSingle();
      if (data) return say(chat, `Готово, ${data.name || "друг"}! Telegram привязан к ZHILU.\n\nЧтобы сообщить об утечке, отправьте 📍 геолокацию (скрепка → Геопозиция). Сюда же будут приходить статусы ваших заявок.`);
      return say(chat, "Код не подошёл или устарел. Откройте сайт → Профиль → «Подключить Telegram» и нажмите кнопку ещё раз.");
    }
    return say(chat, `Сәлем! Это бот ZHILU — народной тепловой карты Казахстана.\n\n1) Привяжите аккаунт: <a href="${SITE}profile.html#settings">Профиль → Подключить Telegram</a>\n2) Отправьте 📍 геолокацию места, где видите проталину, пар или прорыв.\n\nЭкстренно: 112 · акимат: 109`);
  }
  if (text === "/cancel") { await clearSession(chat); return say(chat, "Заявка отменена."); }

  const prof = await profileByChat(chat);
  if (!prof) return say(chat, `Сначала привяжите аккаунт: <a href="${SITE}profile.html#settings">Профиль → Подключить Telegram</a>`);
  const s: any = await session(chat);

  if (m.location) {
    await saveSession({ chat_id: chat, lat: m.location.latitude, lng: m.location.longitude, type: null, photo_file_id: null, step: "type" });
    return say(chat, "Что вы видите?", { reply_markup: { inline_keyboard: TYPES.map(([k, t]) => [{ text: t, callback_data: "t:" + k }]) } });
  }
  if (m.photo && s.step) {
    const big = m.photo[m.photo.length - 1];
    await saveSession({ ...s, photo_file_id: big.file_id });
    return say(chat, s.step === "addr" ? "Фото добавлено. Теперь напишите адрес или ориентир." : "Фото добавлено.");
  }
  if (s.step === "addr" && text) {
    const city = nearestCity(s.lat, s.lng);
    const photo_url = s.photo_file_id ? await uploadPhoto(s.photo_file_id, prof.id) : null;
    const { data, error } = await db.from("reports").insert({
      author: prof.id, city, lat: s.lat, lng: s.lng, type: s.type, sev: s.type === "burst" ? 3 : 2, addr: text.slice(0, 200),
      loss: LOSS[s.type] ?? 20, comment: "Через Telegram", photo_url,
    }).select("id").single();
    await clearSession(chat);
    if (error) return say(chat, "Не получилось сохранить заявку: " + error.message);
    const link = `${SITE}map.html?id=${data.id}&city=${encodeURIComponent(city)}`;
    return say(chat, `✅ Заявка <b>${data.id}</b> на карте (+50 баллов).\n${link}\n\nОтправьте ссылку соседям — пусть подтвердят. Передать в акимат или 109 можно кнопкой на карте.`);
  }
  if (s.step === "type") return say(chat, "Выберите вариант кнопкой выше 👆 (или /cancel).");
  return say(chat, "Чтобы сообщить об утечке, отправьте 📍 геолокацию (скрепка → Геопозиция).");
}

async function onCallback(q: any) {
  const chat: number = q.message.chat.id;
  await tg("answerCallbackQuery", { callback_query_id: q.id });
  if (!q.data?.startsWith("t:")) return;
  const s: any = await session(chat);
  if (!s.lat) return say(chat, "Сначала отправьте 📍 геолокацию.");
  await saveSession({ ...s, type: q.data.slice(2), step: "addr" });
  return say(chat, "Пришлите фото (по желанию), затем напишите адрес или ориентир — например «Абая 45, за школой».");
}

// уведомления сайта → Telegram (Database Webhook на INSERT в public.notifications)
async function onNotification(rec: any) {
  const { data } = await db.from("profiles").select("tg_chat_id").eq("id", rec.user_id).maybeSingle();
  if (data?.tg_chat_id) await say(data.tg_chat_id, `🔔 ${rec.text}${rec.link ? `\n${SITE}${rec.link}` : ""}`);
}

const json = (o: unknown) => new Response(JSON.stringify(o, null, 1), { headers: { "content-type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "GET") {
    const u = new URL(req.url);
    // ?status=1 — состояние бота без раскрытия токена
    if (u.searchParams.get("status") === "1") {
      if (!TOKEN) return json({ ok: false, token_set: false, secret_set: !!SECRET, hint: "Нет секрета TELEGRAM_BOT_TOKEN" });
      const me = await tg("getMe", {});
      const info = await tg("getWebhookInfo", {});
      return json({ ok: me.ok, token_set: true, secret_set: !!SECRET, bot: me.result?.username ?? null, token_error: me.ok ? null : me.description,
        webhook_url: info.result?.url || null, pending_updates: info.result?.pending_update_count ?? null,
        last_error: info.result?.last_error_message ?? null,
        last_error_at: info.result?.last_error_date ? new Date(info.result.last_error_date * 1000).toISOString() : null });
    }
    // ?setup=1 — функция сама подключает бота к себе (setWebhook) и задаёт меню команд
    if (u.searchParams.get("setup") === "1") {
      if (!TOKEN || !SECRET) return json({ ok: false, hint: "Нужны оба секрета: TELEGRAM_BOT_TOKEN и TELEGRAM_WEBHOOK_SECRET" });
      const self = `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-bot`;
      const r = await tg("setWebhook", { url: self, secret_token: TG_SECRET, allowed_updates: ["message", "callback_query"] });
      await tg("setMyCommands", { commands: [{ command: "start", description: "Начать / привязать аккаунт" }, { command: "cancel", description: "Отменить заявку" }] });
      return json({ ok: r.ok, description: r.description });
    }
    return new Response("ZHILU bot is running");
  }
  if (!SECRET) return new Response("bot is not configured", { status: 503 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== TG_SECRET && req.headers.get("x-zhilu-secret") !== SECRET)
    return new Response("forbidden", { status: 403 });
  const body = await req.json();
  try {
    if (body.type === "INSERT" && body.table === "notifications") await onNotification(body.record);
    else if (body.message) await onMessage(body.message);
    else if (body.callback_query) await onCallback(body.callback_query);
  } catch (e) { console.error(e); }
  return new Response("ok");
});
