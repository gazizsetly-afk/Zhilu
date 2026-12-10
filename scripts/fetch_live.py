#!/usr/bin/env python3
"""Собирает живые данные для сайта ZHILU в data/live.json:
- официальные курсы Национального банка РК (сегодня и вчера — для изменения);
- заголовки новостей Казахстана из RSS нескольких СМИ (только заголовок, ссылка, источник, время).
Запускается GitHub Actions каждые 30 минут (.github/workflows/live-data.yml). Только стандартная библиотека Python.
"""
import json, os, re, sys, html
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'live.json')
UA = 'Mozilla/5.0 (compatible; ZHILU-bot/1.0; +https://gazizsetly-afk.github.io/Zhilu/)'
KZ = timezone(timedelta(hours=5))

CURRENCIES = ['USD', 'EUR', 'RUB', 'CNY', 'KGS', 'UZS', 'TRY', 'GBP', 'AED']
NAMES = {'USD': 'Доллар США', 'EUR': 'Евро', 'RUB': 'Российский рубль', 'CNY': 'Китайский юань', 'KGS': 'Кыргызский сом',
         'UZS': 'Узбекский сум', 'TRY': 'Турецкая лира', 'GBP': 'Фунт стерлингов', 'AED': 'Дирхам ОАЭ'}
FEEDS = [
    ('Tengrinews', 'https://tengrinews.kz/news.rss'),
    ('Kazinform', 'https://www.inform.kz/rss/rus.xml'),
    ('Kapital.kz', 'https://kapital.kz/feed'),
    ('Kursiv', 'https://kursiv.media/feed/'),
    ('NUR.KZ', 'https://www.nur.kz/rss/all.rss'),
]
FEEDS_KK = [
    ('Tengrinews', 'https://kaz.tengrinews.kz/news.rss'),
    ('NUR.KZ', 'https://kaz.nur.kz/rss/all.rss'),
    ('Egemen Qazaqstan', 'https://egemen.kz/rss'),
]
HEAT_KK = re.compile(r'(жылу|жылыт|ЖЭО|қазандық|аяз|коммунал|ТКШ|құбыр|газбен жабдық|жарықсыз|электрсіз)', re.I)
HEAT = re.compile(r'\b(тепл|отоплен|тэц|котельн|теплосет|теплоснаб|мороз|холод|авари|коммунал|жкх|труб|газоснаб|электроснаб|энергоснаб|отключен)', re.I)


def get(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def nbk(day):
    raw = get('https://nationalbank.kz/rss/get_rates.cfm?fdate=' + day.strftime('%d.%m.%Y'))
    root = ET.fromstring(raw)
    out = {}
    for it in root.iter('item'):
        code = (it.findtext('title') or '').strip()
        try:
            out[code] = {'name': (it.findtext('fullname') or '').strip().capitalize(),
                         'rate': float(it.findtext('description')), 'quant': int(it.findtext('quant') or 1)}
        except (TypeError, ValueError):
            pass
    return out, (root.findtext('date') or '').strip()


def rates():
    today = datetime.now(KZ)
    cur, date = nbk(today)
    prev = {}
    for back in range(1, 6):  # ближайший предыдущий рабочий день
        p, d = nbk(today - timedelta(days=back))
        if p and d != date:
            prev = p
            break
    res = []
    for c in CURRENCIES:
        if c in cur:
            r = cur[c]
            ch = round(r['rate'] - prev[c]['rate'], 2) if c in prev else None
            res.append({'code': c, 'name': NAMES.get(c, r['name']), 'rate': r['rate'], 'quant': r['quant'], 'change': ch})
    return {'date': date, 'source': 'Национальный банк РК', 'items': res}


def clean(t):
    t = html.unescape(re.sub(r'<[^>]+>', '', t or '')).strip()
    return re.sub(r'\s+', ' ', t)


def news(feeds=FEEDS, heat=HEAT):
    items, ok = [], []
    for name, url in feeds:
        try:
            root = ET.fromstring(get(url))
        except Exception as e:  # источник недоступен — пропускаем
            print('feed fail', name, e, file=sys.stderr)
            continue
        n = 0
        for it in root.iter('item'):
            title, link = clean(it.findtext('title')), (it.findtext('link') or '').strip()
            if not title or not link.startswith('http'):
                continue
            try:
                dt = parsedate_to_datetime(it.findtext('pubDate')).astimezone(timezone.utc)
            except Exception:
                dt = datetime.now(timezone.utc)
            if (datetime.now(timezone.utc) - dt).days > 7:  # старые записи в ленте не показываем
                continue
            items.append({'title': title[:220], 'link': link, 'source': name, 'date': dt.isoformat(timespec='seconds'),
                          'heat': bool(heat.search(title))})
            n += 1
            if n >= 30:
                break
        ok.append(name)
    # чередуем источники, чтобы одно СМИ не вытесняло остальные
    by = {}
    for x in sorted(items, key=lambda x: x['date'], reverse=True):
        by.setdefault(x['source'], []).append(x)
    mixed, i = [], 0
    while any(i < len(v) for v in by.values()):
        for v in by.values():
            if i < len(v):
                mixed.append(v[i])
        i += 1
    seen, uniq = set(), []
    for x in mixed:
        k = x['title'].lower()[:80]
        if k not in seen:
            seen.add(k)
            uniq.append(x)
    return {'sources': ok, 'items': uniq[:80]}


def main():
    old = {}
    if os.path.exists(OUT):
        try:
            old = json.load(open(OUT, encoding='utf-8'))
        except Exception:
            old = {}
    data = {'updated': datetime.now(timezone.utc).isoformat(timespec='seconds')}
    try:
        data['rates'] = rates()
    except Exception as e:
        print('rates fail', e, file=sys.stderr)
        data['rates'] = old.get('rates')
    n = news()
    data['news'] = n if n['items'] else old.get('news', {'sources': [], 'items': []})
    nk = news(FEEDS_KK, HEAT_KK)
    data['news_kk'] = nk if nk['items'] else old.get('news_kk', {'sources': [], 'items': []})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('rates', len((data.get('rates') or {}).get('items', [])), 'news', len(data['news']['items']), 'sources', data['news']['sources'], 'kk', len(data['news_kk']['items']))


if __name__ == '__main__':
    main()
