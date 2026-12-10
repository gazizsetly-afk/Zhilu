// ZHILU — модель оценки утечки тепла (ядро на C++).
// Одно и то же ядро работает в двух местах:
//   • в браузере — скомпилированное в WebAssembly (cpp/wasm_api.cpp → assets/wasm/zhilu_model.wasm);
//   • на сервере — внутри HTTP-сервера ZHILU (server/main.cpp).
#pragma once
#include <cstdint>
#include <string>

namespace zhilu {

// Признак, который увидел житель.
enum class Sign : int { Melt = 0, Steam = 1, Burst = 2, Cold = 3, Ice = 4, Apt = 5 };
constexpr int kSignCount = 6;

// Код признака в базе/на сайте ("melt", "steam", …) → Sign. Неизвестный код → Melt.
Sign signFromCode(const std::string& code);
const char* signCode(Sign s);

struct Input {
    Sign sign = Sign::Melt;
    bool hasAirTemp = false;   // есть ли данные о погоде
    double airTemp = -15.0;    // температура воздуха, °C
    bool hasPhoto = false;     // приложено ли фото
    bool hasRoomTemp = false;  // для признака «холодно в квартире»
    double roomTemp = 20.0;    // температура в квартире, °C
    uint32_t seed = 1;         // зерно для небольшого разброса (детерминированно)
};

struct Estimate {
    int confidence;   // похоже на утечку, %
    int lossGcal;     // потери, Гкал/сут
    int severity;     // 1 — низкий, 2 — средний, 3 — высокий риск прорыва
};

// Главная функция модели: оценка одной заявки.
Estimate estimate(const Input& in);

// Риск для теплосетей от мороза: 0 обычный, 1 повышенный, 2 высокий, 3 критический.
int frostRisk(double airTemp);

// Приоритет ремонта (чем больше — тем раньше чинить):
// потери × тяжесть × подтверждения жителей × «свежесть» × мороз.
double repairPriority(int lossGcal, int severity, int votes, double ageDays, double airTemp);

}  // namespace zhilu
