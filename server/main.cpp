// ZHILU — HTTP-сервер на C++17 без внешних библиотек (POSIX-сокеты + потоки).
//
//   • раздаёт сайт (HTML/CSS/JS/картинки) из папки --root;
//   • REST API (JSON):
//       GET  /api/health                         — состояние сервера
//       GET  /api/estimate?type=&air=&photo=&room= — оценка утечки моделью на C++
//       GET  /api/risk?t=-25                     — риск для теплосетей от мороза
//       GET  /api/reports[?city=]                — заявки, отсортированные по приоритету ремонта
//       POST /api/reports                        — новая заявка (оценку считает сервер)
//       POST /api/reports/<id>/vote              — «вижу тоже»
//       GET  /api/stats                          — сводка
//   • хранит заявки в файле <data>/reports.jsonl (одна заявка — одна строка JSON).
//
// Сборка: make -C server      Запуск: ./server/zhilu-server --port 8080 --root . --data server/data

#include "../cpp/zhilu_model.hpp"
#include "json.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <csignal>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <iomanip>
#include <optional>
#include <fstream>
#include <iostream>
#include <map>
#include <mutex>
#include <random>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

namespace fs = std::filesystem;

// ---------------------------------------------------------------- настройки
struct Config {
    int port = 8080;
    fs::path root = ".";
    fs::path data = "server/data";
};
static Config cfg;
static const auto kStarted = std::chrono::steady_clock::now();
static std::atomic<long> gRequests{0};
static constexpr size_t kMaxHeader = 16 * 1024;
static constexpr size_t kMaxBody = 64 * 1024;

// ---------------------------------------------------------------- HTTP
struct Request {
    std::string method, path, query, body;
    std::map<std::string, std::string> headers;
};
struct Response {
    int status = 200;
    std::string type = "application/json; charset=utf-8";
    std::string body;
    std::vector<std::pair<std::string, std::string>> extra;
};

static const char* statusText(int s) {
    switch (s) {
        case 200: return "OK"; case 201: return "Created"; case 204: return "No Content";
        case 400: return "Bad Request"; case 404: return "Not Found"; case 405: return "Method Not Allowed";
        case 413: return "Payload Too Large"; case 422: return "Unprocessable Entity";
        default: return "Internal Server Error";
    }
}

static std::string urlDecode(const std::string& s) {
    std::string o;
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '%' && i + 2 < s.size() && std::isxdigit((unsigned char)s[i + 1]) && std::isxdigit((unsigned char)s[i + 2])) {
            o += static_cast<char>(std::stoi(s.substr(i + 1, 2), nullptr, 16));
            i += 2;
        } else if (s[i] == '+') o += ' ';
        else o += s[i];
    }
    return o;
}
static std::map<std::string, std::string> parseQuery(const std::string& q) {
    std::map<std::string, std::string> m;
    std::stringstream ss(q);
    std::string kv;
    while (std::getline(ss, kv, '&')) {
        auto eq = kv.find('=');
        if (eq == std::string::npos) m[urlDecode(kv)] = "";
        else m[urlDecode(kv.substr(0, eq))] = urlDecode(kv.substr(eq + 1));
    }
    return m;
}
static std::optional<double> toNum(const std::map<std::string, std::string>& q, const std::string& k) {
    auto it = q.find(k);
    if (it == q.end() || it->second.empty()) return std::nullopt;
    char* e = nullptr;
    double d = std::strtod(it->second.c_str(), &e);
    if (!e || *e || !std::isfinite(d)) return std::nullopt;
    return d;
}

static Response jsonErr(int status, const std::string& msg) {
    return {status, "application/json; charset=utf-8", "{\"error\":" + json::quote(msg) + "}", {}};
}

// ---------------------------------------------------------------- хранилище заявок
struct Report {
    std::string id, city, addr, type, created;
    double lat = 0, lng = 0;
    int loss = 0, sev = 2, conf = 0, votes = 0;
    double air = NAN;
};

class Store {
public:
    void load() {
        std::lock_guard<std::mutex> g(m_);
        fs::create_directories(cfg.data);
        std::ifstream in(file());
        std::string line;
        while (std::getline(in, line)) {
            auto o = json::parseObject(line);
            if (!o) continue;
            Report r;
            r.id = json::getStr(*o, "id");
            r.city = json::getStr(*o, "city");
            r.addr = json::getStr(*o, "addr");
            r.type = json::getStr(*o, "type", "melt");
            r.created = json::getStr(*o, "created");
            r.lat = json::getNum(*o, "lat").value_or(0);
            r.lng = json::getNum(*o, "lng").value_or(0);
            r.loss = static_cast<int>(json::getNum(*o, "loss").value_or(0));
            r.sev = static_cast<int>(json::getNum(*o, "sev").value_or(2));
            r.conf = static_cast<int>(json::getNum(*o, "conf").value_or(0));
            r.votes = static_cast<int>(json::getNum(*o, "votes").value_or(0));
            r.air = json::getNum(*o, "air").value_or(NAN);
            if (!r.id.empty()) items_.push_back(r);
        }
    }
    Report add(Report r) {
        std::lock_guard<std::mutex> g(m_);
        r.id = "ZH-" + std::to_string(10000 + items_.size() + 1);
        items_.push_back(r);
        std::ofstream(file(), std::ios::app) << toJson(r, false) << "\n";
        return r;
    }
    std::optional<Report> vote(const std::string& id) {
        std::lock_guard<std::mutex> g(m_);
        for (auto& r : items_)
            if (r.id == id) { ++r.votes; saveAll(); return r; }
        return std::nullopt;
    }
    std::vector<Report> all() {
        std::lock_guard<std::mutex> g(m_);
        return items_;
    }
    static std::string toJson(const Report& r, bool withPriority) {
        std::ostringstream o;
        o << "{\"id\":" << json::quote(r.id) << ",\"city\":" << json::quote(r.city) << ",\"addr\":" << json::quote(r.addr)
          << ",\"type\":" << json::quote(r.type) << ",\"lat\":" << json::number(r.lat) << ",\"lng\":" << json::number(r.lng)
          << ",\"loss\":" << r.loss << ",\"sev\":" << r.sev << ",\"conf\":" << r.conf << ",\"votes\":" << r.votes
          << ",\"air\":" << (std::isnan(r.air) ? "null" : json::number(r.air)) << ",\"created\":" << json::quote(r.created);
        if (withPriority) o << ",\"priority\":" << json::number(std::round(priority(r) * 10) / 10);
        o << "}";
        return o.str();
    }
    static double priority(const Report& r) {
        std::tm tm{};
        std::istringstream ss(r.created);
        ss >> std::get_time(&tm, "%Y-%m-%dT%H:%M:%S");
        double ageDays = 0;
        if (!ss.fail()) ageDays = std::difftime(std::time(nullptr), timegm(&tm)) / 86400.0;
        return zhilu::repairPriority(r.loss, r.sev, r.votes, ageDays, std::isnan(r.air) ? -15 : r.air);
    }

private:
    fs::path file() const { return cfg.data / "reports.jsonl"; }
    void saveAll() {
        auto tmp = file();
        tmp += ".tmp";
        {
            std::ofstream out(tmp, std::ios::trunc);
            for (auto& r : items_) out << toJson(r, false) << "\n";
        }
        fs::rename(tmp, file());
    }
    std::mutex m_;
    std::vector<Report> items_;
};
static Store store;

static std::string nowIso() {
    std::time_t t = std::time(nullptr);
    char b[32];
    std::strftime(b, sizeof b, "%Y-%m-%dT%H:%M:%SZ", std::gmtime(&t));
    return b;
}
static bool validSign(const std::string& t) {
    return t == "melt" || t == "steam" || t == "burst" || t == "cold" || t == "ice" || t == "apt";
}
static std::string trimCut(std::string s, size_t max) {
    s.erase(0, s.find_first_not_of(" \t\r\n"));
    s.erase(s.find_last_not_of(" \t\r\n") + 1);
    if (s.size() > max) s.resize(max);
    return s;
}

// ---------------------------------------------------------------- API
static std::string estimateJson(const zhilu::Estimate& e, const zhilu::Input& in) {
    std::ostringstream o;
    o << "{\"type\":" << json::quote(zhilu::signCode(in.sign)) << ",\"confidence\":" << e.confidence
      << ",\"lossGcalPerDay\":" << e.lossGcal << ",\"severity\":" << e.severity
      << ",\"airTemp\":" << (in.hasAirTemp ? json::number(in.airTemp) : "null")
      << ",\"frostRisk\":" << zhilu::frostRisk(in.hasAirTemp ? in.airTemp : -15) << ",\"engine\":\"C++17\"}";
    return o.str();
}

static Response api(const Request& rq) {
    const auto q = parseQuery(rq.query);
    const std::string& p = rq.path;

    if (p == "/api/health") {
        auto up = std::chrono::duration_cast<std::chrono::seconds>(std::chrono::steady_clock::now() - kStarted).count();
        return {200, "application/json; charset=utf-8",
                "{\"ok\":true,\"server\":\"ZHILU C++17\",\"compiler\":" + json::quote(__VERSION__) +
                    ",\"uptimeSec\":" + std::to_string(up) + ",\"requests\":" + std::to_string(gRequests.load()) +
                    ",\"reports\":" + std::to_string(store.all().size()) + "}", {}};
    }
    if (p == "/api/estimate" && rq.method == "GET") {
        zhilu::Input in;
        auto t = q.count("type") ? q.at("type") : "melt";
        if (!validSign(t)) return jsonErr(400, "type: melt|steam|burst|cold|ice|apt");
        in.sign = zhilu::signFromCode(t);
        if (auto a = toNum(q, "air")) { in.hasAirTemp = true; in.airTemp = *a; }
        if (auto r = toNum(q, "room")) { in.hasRoomTemp = true; in.roomTemp = *r; }
        in.hasPhoto = q.count("photo") && (q.at("photo") == "1" || q.at("photo") == "true");
        in.seed = static_cast<uint32_t>(toNum(q, "seed").value_or(42));
        return {200, "application/json; charset=utf-8", estimateJson(zhilu::estimate(in), in), {}};
    }
    if (p == "/api/risk" && rq.method == "GET") {
        auto t = toNum(q, "t");
        if (!t) return jsonErr(400, "нужен параметр t (температура, °C)");
        static const char* names[] = {"обычный", "повышенный", "высокий", "критический"};
        int r = zhilu::frostRisk(*t);
        return {200, "application/json; charset=utf-8",
                "{\"t\":" + json::number(*t) + ",\"risk\":" + std::to_string(r) + ",\"label\":" + json::quote(names[r]) + "}", {}};
    }
    if (p == "/api/reports" && rq.method == "GET") {
        auto list = store.all();
        if (q.count("city") && !q.at("city").empty()) {
            const auto c = q.at("city");
            list.erase(std::remove_if(list.begin(), list.end(), [&](const Report& r) { return r.city != c; }), list.end());
        }
        std::sort(list.begin(), list.end(), [](const Report& a, const Report& b) { return Store::priority(a) > Store::priority(b); });
        std::string out = "[";
        for (size_t i = 0; i < list.size(); ++i) out += (i ? "," : "") + Store::toJson(list[i], true);
        return {200, "application/json; charset=utf-8", out + "]", {}};
    }
    if (p == "/api/reports" && rq.method == "POST") {
        auto o = json::parseObject(rq.body);
        if (!o) return jsonErr(400, "тело запроса должно быть JSON-объектом");
        Report r;
        r.city = trimCut(json::getStr(*o, "city"), 60);
        r.addr = trimCut(json::getStr(*o, "addr"), 160);
        r.type = json::getStr(*o, "type", "melt");
        if (r.city.empty() || r.addr.size() < 3) return jsonErr(422, "укажите город и адрес");
        if (!validSign(r.type)) return jsonErr(422, "неизвестный тип признака");
        r.lat = json::getNum(*o, "lat").value_or(0);
        r.lng = json::getNum(*o, "lng").value_or(0);
        if (std::abs(r.lat) > 90 || std::abs(r.lng) > 180) return jsonErr(422, "неверные координаты");
        zhilu::Input in;
        in.sign = zhilu::signFromCode(r.type);
        if (auto a = json::getNum(*o, "air")) { in.hasAirTemp = true; in.airTemp = *a; r.air = *a; }
        if (auto rt = json::getNum(*o, "room")) { in.hasRoomTemp = true; in.roomTemp = *rt; }
        in.hasPhoto = json::getBool(*o, "photo");
        in.seed = static_cast<uint32_t>(std::random_device{}());
        auto e = zhilu::estimate(in);
        r.loss = e.lossGcal; r.sev = e.severity; r.conf = e.confidence;
        r.created = nowIso();
        auto saved = store.add(r);
        return {201, "application/json; charset=utf-8", Store::toJson(saved, true), {}};
    }
    if (p.rfind("/api/reports/", 0) == 0 && p.size() > 18 && p.compare(p.size() - 5, 5, "/vote") == 0) {
        if (rq.method != "POST") return jsonErr(405, "используйте POST");
        auto id = p.substr(13, p.size() - 13 - 5);
        auto r = store.vote(id);
        if (!r) return jsonErr(404, "заявка не найдена");
        return {200, "application/json; charset=utf-8", Store::toJson(*r, true), {}};
    }
    if (p == "/api/stats") {
        auto list = store.all();
        int loss = 0, high = 0;
        std::map<std::string, int> byCity;
        for (auto& r : list) { loss += r.loss; high += r.sev == 3; ++byCity[r.city]; }
        std::string cities = "{";
        bool first = true;
        for (auto& [c, n] : byCity) { cities += (first ? "" : ",") + json::quote(c) + ":" + std::to_string(n); first = false; }
        cities += "}";
        return {200, "application/json; charset=utf-8",
                "{\"reports\":" + std::to_string(list.size()) + ",\"highRisk\":" + std::to_string(high) +
                    ",\"lossGcalPerDay\":" + std::to_string(loss) + ",\"byCity\":" + cities + "}", {}};
    }
    return jsonErr(404, "нет такого метода API");
}

// ---------------------------------------------------------------- статические файлы
static std::string mime(const fs::path& f) {
    static const std::map<std::string, std::string> m = {
        {".html", "text/html; charset=utf-8"}, {".css", "text/css; charset=utf-8"}, {".js", "text/javascript; charset=utf-8"},
        {".json", "application/json; charset=utf-8"}, {".svg", "image/svg+xml"}, {".png", "image/png"},
        {".jpg", "image/jpeg"}, {".jpeg", "image/jpeg"}, {".webp", "image/webp"}, {".ico", "image/x-icon"},
        {".wasm", "application/wasm"}, {".xml", "application/xml"}, {".txt", "text/plain; charset=utf-8"},
        {".webmanifest", "application/manifest+json"}, {".woff2", "font/woff2"}};
    auto it = m.find(f.extension().string());
    return it == m.end() ? "application/octet-stream" : it->second;
}

static Response serveFile(const std::string& urlPath) {
    std::string rel = urlDecode(urlPath);
    if (rel.empty() || rel == "/") rel = "/index.html";
    // Защита от выхода за пределы папки сайта и от раздачи служебных файлов.
    if (rel.find("..") != std::string::npos || rel.find('\0') != std::string::npos) return jsonErr(400, "bad path");
    for (const char* hidden : {"/.git", "/server/", "/supabase/", "/scripts/", "/.github", "/.claude"})
        if (rel.rfind(hidden, 0) == 0) return {404, "text/plain; charset=utf-8", "Not found", {}};
    fs::path f = cfg.root / rel.substr(1);
    std::error_code ec;
    if (fs::is_directory(f, ec)) f /= "index.html";
    if (!fs::is_regular_file(f, ec)) {
        fs::path nf = cfg.root / "404.html";
        return {404, "text/html; charset=utf-8", fs::exists(nf) ? "" : "<h1>404</h1>", {}};
    }
    std::ifstream in(f, std::ios::binary);
    std::ostringstream ss;
    ss << in.rdbuf();
    Response r{200, mime(f), ss.str(), {}};
    r.extra.push_back({"Cache-Control", f.extension() == ".html" ? "no-cache" : "public, max-age=3600"});
    return r;
}

// ---------------------------------------------------------------- соединение
static bool readRequest(int fd, Request& rq, int& err) {
    std::string buf;
    char tmp[8192];
    size_t headerEnd = std::string::npos;
    while (headerEnd == std::string::npos) {
        ssize_t n = recv(fd, tmp, sizeof tmp, 0);
        if (n <= 0) return false;
        buf.append(tmp, static_cast<size_t>(n));
        headerEnd = buf.find("\r\n\r\n");
        if (headerEnd == std::string::npos && buf.size() > kMaxHeader) { err = 413; return false; }
    }
    std::istringstream hs(buf.substr(0, headerEnd));
    std::string line, target, version;
    std::getline(hs, line);
    std::istringstream rl(line);
    rl >> rq.method >> target >> version;
    while (std::getline(hs, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        auto c = line.find(':');
        if (c == std::string::npos) continue;
        std::string k = line.substr(0, c), v = line.substr(c + 1);
        std::transform(k.begin(), k.end(), k.begin(), ::tolower);
        v.erase(0, v.find_first_not_of(' '));
        rq.headers[k] = v;
    }
    auto qm = target.find('?');
    rq.path = target.substr(0, qm);
    if (qm != std::string::npos) rq.query = target.substr(qm + 1);
    size_t len = rq.headers.count("content-length") ? std::strtoul(rq.headers["content-length"].c_str(), nullptr, 10) : 0;
    if (len > kMaxBody) { err = 413; return false; }
    rq.body = buf.substr(headerEnd + 4);
    while (rq.body.size() < len) {
        ssize_t n = recv(fd, tmp, sizeof tmp, 0);
        if (n <= 0) return false;
        rq.body.append(tmp, static_cast<size_t>(n));
    }
    rq.body.resize(len);
    return !rq.method.empty();
}

static void sendAll(int fd, const std::string& s) {
    size_t off = 0;
    while (off < s.size()) {
        ssize_t n = send(fd, s.data() + off, s.size() - off, MSG_NOSIGNAL);
        if (n <= 0) return;
        off += static_cast<size_t>(n);
    }
}

static void handle(int fd) {
    timeval tv{10, 0};
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    Request rq;
    int err = 400;
    Response rs;
    if (!readRequest(fd, rq, err)) {
        if (err == 413) rs = jsonErr(413, "слишком большой запрос");
        else { close(fd); return; }
    } else if (rq.method == "OPTIONS") {
        rs = {204, "text/plain", "", {}};
    } else if (rq.path.rfind("/api/", 0) == 0) {
        try { rs = api(rq); } catch (const std::exception& e) { rs = jsonErr(500, e.what()); }
    } else if (rq.method == "GET" || rq.method == "HEAD") {
        rs = serveFile(rq.path);
    } else {
        rs = jsonErr(405, "метод не поддерживается");
    }
    ++gRequests;
    std::ostringstream h;
    h << "HTTP/1.1 " << rs.status << " " << statusText(rs.status) << "\r\n"
      << "Content-Type: " << rs.type << "\r\n"
      << "Content-Length: " << rs.body.size() << "\r\n"
      << "Server: ZHILU-cpp\r\n"
      << "X-Content-Type-Options: nosniff\r\n"
      << "Access-Control-Allow-Origin: *\r\n"
      << "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
      << "Access-Control-Allow-Headers: Content-Type\r\n"
      << "Connection: close\r\n";
    for (auto& [k, v] : rs.extra) h << k << ": " << v << "\r\n";
    h << "\r\n";
    sendAll(fd, h.str());
    if (rq.method != "HEAD") sendAll(fd, rs.body);
    std::cout << rq.method << " " << rq.path << " → " << rs.status << std::endl;
    close(fd);
}

// ---------------------------------------------------------------- main
static std::atomic<bool> gRun{true};
static int gListen = -1;

int main(int argc, char** argv) {
    for (int i = 1; i + 1 < argc; i += 2) {
        std::string k = argv[i], v = argv[i + 1];
        if (k == "--port") cfg.port = std::stoi(v);
        else if (k == "--root") cfg.root = v;
        else if (k == "--data") cfg.data = v;
    }
    if (const char* p = std::getenv("PORT")) cfg.port = std::atoi(p);  // хостинги (Render и др.) задают порт так

    store.load();
    gListen = socket(AF_INET, SOCK_STREAM, 0);
    int yes = 1;
    setsockopt(gListen, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(static_cast<uint16_t>(cfg.port));
    if (bind(gListen, reinterpret_cast<sockaddr*>(&addr), sizeof addr) < 0 || listen(gListen, 128) < 0) {
        std::perror("bind/listen");
        return 1;
    }
    std::signal(SIGINT, [](int) { gRun = false; shutdown(gListen, SHUT_RDWR); close(gListen); });
    std::signal(SIGTERM, [](int) { gRun = false; shutdown(gListen, SHUT_RDWR); close(gListen); });
    std::cout << "ZHILU C++ server: http://localhost:" << cfg.port << "  (сайт: " << fs::absolute(cfg.root).string()
              << ", данные: " << fs::absolute(cfg.data).string() << ")" << std::endl;

    while (gRun) {
        int fd = accept(gListen, nullptr, nullptr);
        if (fd < 0) { if (!gRun) break; continue; }
        std::thread(handle, fd).detach();  // каждое соединение — в своём потоке
    }
    std::cout << "остановлен" << std::endl;
    return 0;
}
