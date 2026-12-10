// Мини-JSON для сервера ZHILU: разбор плоских объектов и экранирование строк.
// Без внешних библиотек — только стандартная библиотека C++17.
#pragma once
#include <cctype>
#include <cstdlib>
#include <map>
#include <optional>
#include <sstream>
#include <string>

namespace json {

// Значение поля плоского объекта: строка, число, логическое или null.
struct Value {
    enum Kind { Null, Bool, Number, String } kind = Null;
    bool b = false;
    double num = 0;
    std::string str;
};
using Object = std::map<std::string, Value>;

inline std::string escape(const std::string& s) {
    std::string o;
    o.reserve(s.size() + 2);
    for (unsigned char c : s) {
        switch (c) {
            case '"': o += "\\\""; break;
            case '\\': o += "\\\\"; break;
            case '\n': o += "\\n"; break;
            case '\r': o += "\\r"; break;
            case '\t': o += "\\t"; break;
            default:
                if (c < 0x20) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); o += b; }
                else o += static_cast<char>(c);
        }
    }
    return o;
}
inline std::string quote(const std::string& s) { return "\"" + escape(s) + "\""; }

inline std::string number(double v) {
    std::ostringstream os;
    os.precision(10);
    os << v;
    return os.str();
}

namespace detail {
struct Parser {
    const std::string& s;
    size_t i = 0;
    void ws() { while (i < s.size() && std::isspace(static_cast<unsigned char>(s[i]))) ++i; }
    bool eat(char c) { ws(); if (i < s.size() && s[i] == c) { ++i; return true; } return false; }

    static void utf8(std::string& o, unsigned cp) {
        if (cp < 0x80) o += static_cast<char>(cp);
        else if (cp < 0x800) { o += static_cast<char>(0xC0 | (cp >> 6)); o += static_cast<char>(0x80 | (cp & 0x3F)); }
        else { o += static_cast<char>(0xE0 | (cp >> 12)); o += static_cast<char>(0x80 | ((cp >> 6) & 0x3F)); o += static_cast<char>(0x80 | (cp & 0x3F)); }
    }
    std::optional<std::string> str() {
        ws();
        if (i >= s.size() || s[i] != '"') return std::nullopt;
        ++i;
        std::string o;
        while (i < s.size()) {
            char c = s[i++];
            if (c == '"') return o;
            if (c != '\\') { o += c; continue; }
            if (i >= s.size()) return std::nullopt;
            char e = s[i++];
            switch (e) {
                case 'n': o += '\n'; break;
                case 't': o += '\t'; break;
                case 'r': o += '\r'; break;
                case 'b': o += '\b'; break;
                case 'f': o += '\f'; break;
                case 'u': {
                    if (i + 4 > s.size()) return std::nullopt;
                    unsigned cp = static_cast<unsigned>(std::strtoul(s.substr(i, 4).c_str(), nullptr, 16));
                    i += 4;
                    utf8(o, cp);
                    break;
                }
                default: o += e;
            }
        }
        return std::nullopt;
    }
    std::optional<Value> value() {
        ws();
        Value v;
        if (i >= s.size()) return std::nullopt;
        if (s[i] == '"') { auto t = str(); if (!t) return std::nullopt; v.kind = Value::String; v.str = *t; return v; }
        if (s.compare(i, 4, "true") == 0) { i += 4; v.kind = Value::Bool; v.b = true; return v; }
        if (s.compare(i, 5, "false") == 0) { i += 5; v.kind = Value::Bool; return v; }
        if (s.compare(i, 4, "null") == 0) { i += 4; return v; }
        char* end = nullptr;
        double d = std::strtod(s.c_str() + i, &end);
        if (end == s.c_str() + i) return std::nullopt;
        i = static_cast<size_t>(end - s.c_str());
        v.kind = Value::Number; v.num = d;
        return v;
    }
};
}  // namespace detail

// Разбирает плоский объект {"ключ": значение, …}. Вложенные объекты/массивы не поддерживаются.
inline std::optional<Object> parseObject(const std::string& text) {
    detail::Parser p{text};
    Object o;
    if (!p.eat('{')) return std::nullopt;
    if (p.eat('}')) return o;
    do {
        auto k = p.str();
        if (!k || !p.eat(':')) return std::nullopt;
        auto v = p.value();
        if (!v) return std::nullopt;
        o[*k] = *v;
    } while (p.eat(','));
    if (!p.eat('}')) return std::nullopt;
    return o;
}

inline std::string getStr(const Object& o, const std::string& k, const std::string& def = "") {
    auto it = o.find(k);
    return it != o.end() && it->second.kind == Value::String ? it->second.str : def;
}
inline std::optional<double> getNum(const Object& o, const std::string& k) {
    auto it = o.find(k);
    if (it == o.end()) return std::nullopt;
    if (it->second.kind == Value::Number) return it->second.num;
    if (it->second.kind == Value::String && !it->second.str.empty()) {
        char* e = nullptr; double d = std::strtod(it->second.str.c_str(), &e);
        if (e && *e == 0) return d;
    }
    return std::nullopt;
}
inline bool getBool(const Object& o, const std::string& k) {
    auto it = o.find(k);
    if (it == o.end()) return false;
    if (it->second.kind == Value::Bool) return it->second.b;
    if (it->second.kind == Value::Number) return it->second.num != 0;
    return it->second.kind == Value::String && (it->second.str == "1" || it->second.str == "true");
}

}  // namespace json
