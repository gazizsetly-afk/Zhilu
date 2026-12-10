// Обёртка для WebAssembly: простые C-функции, которые вызывает сайт (assets/model.js).
#include "zhilu_model.hpp"

#if defined(__EMSCRIPTEN__)
#include <emscripten/emscripten.h>
#define ZH_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define ZH_EXPORT
#endif

using namespace zhilu;

static Estimate last{0, 0, 0};

extern "C" {

// Считает оценку и запоминает её; результат читается через zh_conf / zh_loss / zh_sev.
// air/room = NaN, если данных нет.
ZH_EXPORT void zh_estimate(int sign, double air, int hasPhoto, double room, unsigned seed) {
    Input in;
    in.sign = static_cast<Sign>(sign < 0 || sign >= kSignCount ? 0 : sign);
    in.hasAirTemp = air == air;  // NaN != NaN
    in.airTemp = in.hasAirTemp ? air : -15.0;
    in.hasPhoto = hasPhoto != 0;
    in.hasRoomTemp = room == room;
    in.roomTemp = in.hasRoomTemp ? room : 20.0;
    in.seed = seed ? seed : 1;
    last = estimate(in);
}
ZH_EXPORT int zh_conf() { return last.confidence; }
ZH_EXPORT int zh_loss() { return last.lossGcal; }
ZH_EXPORT int zh_sev() { return last.severity; }
ZH_EXPORT int zh_risk(double t) { return frostRisk(t); }
ZH_EXPORT double zh_priority(int loss, int sev, int votes, double ageDays, double air) {
    return repairPriority(loss, sev, votes, ageDays, air);
}
ZH_EXPORT int zh_version() { return 1; }

}
