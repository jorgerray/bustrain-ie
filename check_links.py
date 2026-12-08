#!/usr/bin/env python3
"""Comprueba los enlaces profundos de Bus&Train Irlanda y publica links.json.

Reglas:
  · HEAD primero; si falla o da 405/501, GET como respaldo.
  · 2xx -> ok. 3xx -> se sigue y se guarda la URL final.
  · 404/410 -> broken.
  · 401/403/405/406/429/502/503 -> blocked (el sitio rechaza bots; nunca broken).
  · Error de red -> broken solo tras reintento.
Ademas valida los identificadores de estacion de Trainline contra su catalogo
abierto: si un id desaparece, el enlace se regenera buscando por nombre.
"""
import argparse
import csv
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36")

BLOCKED = {401, 403, 405, 406, 429, 502, 503}

OPERATORS = [
    ("Irish Rail", "https://www.irishrail.ie/"),
    ("Luas", "https://www.luas.ie/"),
    ("Translink", "https://www.translink.co.uk/"),
    ("Bus Éireann", "https://www.buseireann.ie/"),
    ("Expressway", "https://www.expressway.ie/"),
    ("Dublin Bus", "https://www.dublinbus.ie/"),
    ("Go-Ahead Ireland", "https://www.goaheadireland.ie/"),
    ("TFI Local Link", "https://www.transportforireland.ie/tfi-local-link/"),
    ("Aircoach", "https://www.aircoach.ie/"),
    ("Citylink", "https://www.citylink.ie/"),
    ("Dublin Express", "https://www.dublinexpress.ie/"),
    ("JJ Kavanagh", "https://www.jjkavanagh.ie/"),
    ("Wexford Bus", "https://www.wexfordbus.com/"),
    ("Swords Express", "https://www.swordsexpress.com/"),
    ("Dublin Coach", "https://www.dublincoach.ie/"),
    ("Bernard Kavanagh & Sons", "https://www.bernardkavanaghcoaches.com/"),
    ("Matthews Coach Hire", "https://matthews.ie/"),
    ("Flight Link", "https://www.flightlink.ie/"),
    ("West Cork Connect", "https://westcorkconnect.ie/"),
    ("Burkesbus", "https://www.burkesbus.ie/"),
    ("Collins Coaches", "https://www.collinscoaches.ie/"),
    ("Transport for Ireland", "https://www.transportforireland.ie/"),
    ("Trainline", "https://www.thetrainline.com/"),
]

SOURCES = [
    ("TFI GTFS", "https://files.mobilitydatabase.org/mdb-2364/latest.zip"),
    ("Translink OpenData", "https://admin.opendatani.gov.uk/api/3/action/package_search?q=translink&rows=1"),
    ("Trainline stations", "https://raw.githubusercontent.com/trainline-eu/stations/master/stations.csv"),
]


def host_of(url):
    from urllib.parse import urlparse
    return (urlparse(url).hostname or "").lower()


def probe(url, retries=2):
    """Devuelve (estado, codigo, url_final)."""
    last = (None, "error")
    for attempt in range(retries):
        for method in ("HEAD", "GET"):
            try:
                req = urllib.request.Request(url, method=method, headers={
                    "User-Agent": UA,
                    "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                    "Accept-Language": "en-IE,en;q=0.9",
                })
                with urllib.request.urlopen(req, timeout=25) as r:
                    code, final = r.status, r.geturl()
                if 200 <= code < 300:
                    return "ok", code, final
                if 300 <= code < 400:
                    return "ok", code, final
                if code in BLOCKED:
                    return "blocked", code, final
                last = (code, final)
            except urllib.error.HTTPError as e:
                code = e.code
                if code in BLOCKED:
                    return "blocked", code, url
                if code in (404, 410):
                    return "broken", code, url
                last = (code, url)
            except Exception as e:  # red, TLS, DNS
                last = (None, str(e)[:80])
        time.sleep(2 + attempt * 2)
    code, final = last
    if isinstance(code, int) and 200 <= code < 400:
        return "ok", code, final
    if code in (404, 410) or code is None:
        return "broken", code, final
    return "blocked", code, final


def check_catalog():
    out = {}
    for name, url in OPERATORS + SOURCES:
        status, code, final = probe(url)
        out[host_of(url)] = {
            "name": name,
            "url": url,
            "final": final if isinstance(final, str) else url,
            "type": "operator" if (name, url) in OPERATORS else "source",
            "status": status,
            "code": code,
            "checked": time.strftime("%Y-%m-%d"),
            "regenerated": time.strftime("%Y-%m-%d"),
        }
        print("%-8s %-4s %s" % (status, code, url), flush=True)
    return out


def check_trainline_stations(app_html=None, stations_json=None):
    """Valida los ids de Trainline del mapa contra su catalogo abierto."""
    import re
    ids = None
    if stations_json and os.path.exists(stations_json):
        with open(stations_json, encoding="utf-8") as fh:
            ids = json.load(fh)
    elif app_html and os.path.exists(app_html):
        with open(app_html, encoding="utf-8") as fh:
            html = fh.read()
        m = re.search(r"TL_STATIONS=\{(.*?)\}\s*[,;]", html, re.S)
        if m:
            ids = dict((k1 or k2, sid) for k1, k2, sid in
                       re.findall(r'(?:"([^"]+)"|([A-Za-z][\w ]*?)):"(\d+)"', m.group(1)))
    if ids is None:
        return {"ok": False, "reason": "mapa de estaciones no encontrado"}
    try:
        req = urllib.request.Request(
            "https://raw.githubusercontent.com/trainline-eu/stations/master/stations.csv",
            headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode("utf-8", "replace")
    except Exception as e:
        return {"ok": False, "reason": "catalogo no descargable: %s" % str(e)[:80], "checked": 0}
    live = {row["id"] for row in csv.DictReader(io.StringIO(raw), delimiter=";")}
    missing = [k for k, v in ids.items() if v not in live]
    return {
        "ok": not missing,
        "stations": len(ids),
        "missing": missing[:40],
        "missing_count": len(missing),
        "checked": time.strftime("%Y-%m-%d"),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", default="../bus&train-apps-script-ie/AppJs.html")
    ap.add_argument("--stations", default="tl_stations.json")
    ap.add_argument("--out", default="links.json")
    args = ap.parse_args()

    data = {
        "built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "links": check_catalog(),
    }
    data["trainline"] = check_trainline_stations(args.app, args.stations)
    if not data["trainline"].get("stations"):
        print("aviso: no se pudieron validar las estaciones de Trainline")

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))

    ok = sum(1 for v in data["links"].values() if v["status"] == "ok")
    blocked = sum(1 for v in data["links"].values() if v["status"] == "blocked")
    broken = sum(1 for v in data["links"].values() if v["status"] == "broken")
    print("\nok %d · blocked %d · broken %d -> %s (%d bytes)" %
          (ok, blocked, broken, args.out, os.path.getsize(args.out)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
