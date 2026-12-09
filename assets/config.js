/* Подключение к серверу ZHILU (Supabase).
   Оставьте пустым — сайт работает в демо-режиме, данные хранятся в браузере.
   Ключ "anon" — публичный, его можно хранить в коде: доступ ограничен правилами RLS в базе.
   НИКОГДА не вставляйте сюда ключ service_role / secret. */
window.ZHILU_CONFIG = {
  supabaseUrl: "https://vwfkzqrwrkuxtvvarwgx.supabase.co",
  // имя Telegram-бота без @ (появится после создания в @BotFather), например "zhilu_kz_bot"
  telegramBot: "zhiluqalabot",
  supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3Zmt6cXJ3cmt1eHR2dmFyd2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNTY5NTAsImV4cCI6MjExMTkzMjk1MH0.cNXmgACQx5N_oz9AFgVSrCGxgMbencAwGLpVXyYeDkk"
};
