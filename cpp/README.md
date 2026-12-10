# C++ в ZHILU

| Часть | Файл | Где работает |
|---|---|---|
| Модель оценки утечки | `cpp/zhilu_model.hpp`, `cpp/zhilu_model.cpp` | в браузере (WebAssembly) и на сервере |
| Обёртка для WebAssembly | `cpp/wasm_api.cpp` | компилируется в `assets/wasm/zhilu_model.wasm` |
| Тесты модели | `cpp/test_model.cpp` | GitHub Actions и локально |
| HTTP-сервер с API | `server/main.cpp`, `server/json.hpp` | локально или на хостинге (Docker) |

## Что считает модель
- **Вероятность утечки, %**: база по признаку (прорыв 97%, пар 91%, проталина 86%…), минус 15% без фото, плюс до 6% в сильный мороз.
- **Потери, Гкал/сут**: `Q ≈ Q_признака · ΔT / 80`, где `ΔT = 70 °C − T воздуха` (теплоноситель ~70 °C).
- **Риск прорыва (1–3)**: прорыв всегда 3, в мороз ниже −20° проталина/пар тоже 3, «холодно в квартире» зависит от температуры дома.
- **Приоритет ремонта**: потери × тяжесть × подтверждения жителей × свежесть заявки × мороз. По нему сортируется очередь ремонтов в кабинете теплосети.

## Запуск
```bash
# тесты модели
g++ -std=c++17 cpp/test_model.cpp cpp/zhilu_model.cpp -o test_model && ./test_model

# сервер: сайт + API на http://localhost:8080
make -C server && ./server/zhilu-server --port 8080 --root . --data server/data
```

## API сервера
```
GET  /api/health
GET  /api/estimate?type=burst&air=-30&photo=1
GET  /api/risk?t=-27
GET  /api/reports?city=Экибастуз        (отсортировано по приоритету ремонта)
POST /api/reports   {"city":"Экибастуз","addr":"ул. Энергетиков, 12","type":"steam","lat":51.72,"lng":75.32,"air":-24,"photo":true}
POST /api/reports/ZH-10001/vote
GET  /api/stats
```
Сервер написан без внешних библиотек: POSIX-сокеты, поток на соединение, свой разбор HTTP и JSON,
защита от выхода за папку сайта (`..`), лимиты на размер запроса (16 КБ заголовки, 64 КБ тело).

## WebAssembly
GitHub Actions (`.github/workflows/cpp.yml`) при каждом изменении C++-кода запускает тесты,
собирает сервер и компилирует модель через Emscripten (`em++ … -sSTANDALONE_WASM`).
Сайт загружает `.wasm` в `assets/model.js`; если WebAssembly недоступен — считает той же формулой на JS
(результаты совпадают с C++ при одинаковом зерне).

## Хостинг сервера
Сервер работает на Render: **https://zhilu-cpp.onrender.com** (проверка: https://zhilu-cpp.onrender.com/api/health).
`Dockerfile` и `render.yaml` в корне репозитория; после каждого push в `main` Render пересобирает сервер сам.
Бесплатный тариф: после ~15 минут без посещений сервер засыпает, первое открытие — до минуты.
