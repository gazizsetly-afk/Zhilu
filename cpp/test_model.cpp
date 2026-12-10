// Тесты модели: g++ -std=c++17 cpp/test_model.cpp cpp/zhilu_model.cpp -o /tmp/t && /tmp/t
#include "zhilu_model.hpp"

#include <cstdio>
#include <cstdlib>

using namespace zhilu;

static int fails = 0;
#define CHECK(cond)                                                   \
    do {                                                              \
        if (!(cond)) { std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond); ++fails; } \
    } while (0)

int main() {
    Input in;
    in.sign = Sign::Burst; in.hasAirTemp = true; in.airTemp = -30; in.hasPhoto = true; in.seed = 7;
    Estimate burst = estimate(in);
    CHECK(burst.severity == 3);
    CHECK(burst.confidence >= 90 && burst.confidence <= 99);

    // В мороз потери больше, чем в оттепель (при том же зерне).
    Input warm = in; warm.airTemp = 0;
    CHECK(estimate(in).lossGcal > estimate(warm).lossGcal);

    // Без фото уверенность ниже.
    Input nophoto = in; nophoto.hasPhoto = false;
    CHECK(estimate(nophoto).confidence < estimate(in).confidence);

    // Детерминированность: одно зерно — один ответ.
    CHECK(estimate(in).lossGcal == estimate(in).lossGcal);

    // «Холодно в квартире»: +12 °C — высокий риск, +20 °C — низкий.
    Input apt; apt.sign = Sign::Apt; apt.hasRoomTemp = true; apt.roomTemp = 12;
    CHECK(estimate(apt).severity == 3);
    apt.roomTemp = 20;
    CHECK(estimate(apt).severity == 1);

    CHECK(frostRisk(-30) == 3 && frostRisk(-16) == 2 && frostRisk(-6) == 1 && frostRisk(2) == 0);
    CHECK(signFromCode("steam") == Sign::Steam && signFromCode("???") == Sign::Melt);

    // Приоритет: больше подтверждений — выше в очереди.
    CHECK(repairPriority(50, 2, 10, 1, -20) > repairPriority(50, 2, 0, 1, -20));
    CHECK(repairPriority(50, 3, 0, 1, -20) > repairPriority(50, 1, 0, 1, -20));

    std::printf(fails ? "%d test(s) failed\n" : "all model tests passed\n", fails);
    return fails ? EXIT_FAILURE : EXIT_SUCCESS;
}
