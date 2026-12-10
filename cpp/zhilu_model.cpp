#include "zhilu_model.hpp"

#include <algorithm>
#include <cmath>

namespace zhilu {
namespace {

// Базовая уверенность, что признак — это утечка (по опыту обходчиков теплосетей).
constexpr double kBaseConfidence[kSignCount] = {0.86, 0.91, 0.97, 0.64, 0.72, 0.60};
// Типичные потери для признака при перепаде температур 80° (Гкал/сут).
constexpr double kBaseLoss[kSignCount] = {40, 65, 140, 12, 25, 8};
constexpr const char* kCodes[kSignCount] = {"melt", "steam", "burst", "cold", "ice", "apt"};

// Простой детерминированный генератор (Park–Miller), как в JS-версии сайта.
double rand01(uint32_t& state) {
    if (state == 0) state = 1;
    state = static_cast<uint32_t>((static_cast<uint64_t>(state) * 16807ULL) % 2147483647ULL);
    return (state - 1) / 2147483646.0;
}

}  // namespace

Sign signFromCode(const std::string& code) {
    for (int i = 0; i < kSignCount; ++i)
        if (code == kCodes[i]) return static_cast<Sign>(i);
    return Sign::Melt;
}

const char* signCode(Sign s) {
    const int i = static_cast<int>(s);
    return (i >= 0 && i < kSignCount) ? kCodes[i] : kCodes[0];
}

Estimate estimate(const Input& in) {
    const int i = std::clamp(static_cast<int>(in.sign), 0, kSignCount - 1);
    uint32_t rng = in.seed;

    // 1. Уверенность: база признака, без фото — минус 15%, сильный мороз делает проталину надёжнее.
    const double coldBoost = in.hasAirTemp ? std::clamp(-in.airTemp / 400.0, 0.0, 0.06) : 0.0;
    double conf = kBaseConfidence[i] - (in.hasPhoto ? 0.0 : 0.15) + coldBoost + rand01(rng) * 0.04;
    const int confidence = std::min(99, static_cast<int>(std::lround(conf * 100)));

    // 2. Потери ~ перепаду между теплоносителем (~70 °C) и воздухом: Q ≈ k · ΔT.
    const double dT = in.hasAirTemp ? std::max(40.0, 70.0 - in.airTemp) : 80.0;
    const double k = dT / 80.0;
    const double jitter = 0.85 + rand01(rng) * 0.3;
    const int loss = static_cast<int>(std::lround(kBaseLoss[i] * k * jitter));

    // 3. Тяжесть: прорыв — всегда высокая; батареи — низкая; квартира — по температуре дома.
    int sev;
    switch (in.sign) {
        case Sign::Burst: sev = 3; break;
        case Sign::Cold:  sev = 1; break;
        case Sign::Apt:
            sev = !in.hasRoomTemp ? 2 : in.roomTemp < 14 ? 3 : in.roomTemp < 18 ? 2 : 1;
            break;
        default: sev = (in.hasAirTemp && in.airTemp <= -20) ? 3 : 2;
    }
    return {confidence, loss, sev};
}

int frostRisk(double t) {
    if (t <= -25) return 3;
    if (t <= -15) return 2;
    if (t <= -5) return 1;
    return 0;
}

double repairPriority(int lossGcal, int severity, int votes, double ageDays, double airTemp) {
    const double sevW = severity >= 3 ? 2.0 : severity == 2 ? 1.3 : 1.0;
    const double crowd = 1.0 + std::log1p(std::max(0, votes)) / 3.0;          // 3+ «вижу тоже» заметно поднимают
    const double fresh = 1.0 / (1.0 + std::max(0.0, ageDays) / 30.0);         // старые заявки чуть ниже
    const double frost = 1.0 + 0.15 * frostRisk(airTemp);                     // в мороз прорывы опаснее
    return std::max(0, lossGcal) * sevW * crowd * (0.5 + 0.5 * fresh) * frost;
}

}  // namespace zhilu
