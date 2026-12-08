#!/usr/bin/env python3
"""F8 · avisos de incidencias.

Consulta el feed GTFS-RT de alertas de la NTA (Irlanda) y escribe alerts.json.
Sin clave escribe un estado 'unconfigured': la web muestra entonces el enlace
oficial, sin inventar incidencias.

Uso:
  NTA_API_KEY=xxx python3 alerts.py --out feed-out
"""
import argparse, json, os, sys, urllib.request, datetime, gzip

# Produccion por defecto. Si tu suscripcion es la de pruebas, define
# NTA_BASE=https://apiuat.nationaltransport.ie
BASE = os.environ.get("NTA_BASE", "https://api.nationaltransport.ie").rstrip("/")
NTA = BASE + "/gtfsr/v2/Alerts?format=json"
MAX = 8


def get(url, key):
    req = urllib.request.Request(url, headers={
        "x-api-key": key,
        "User-Agent": "bustrain-ie/1.0 (link and alert checker)",
        "Accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=45) as r:
        raw = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw)


def pick_text(t):
    if not t:
        return ""
    if isinstance(t, list):
        for x in t:
            s = pick_text(x)
            if s:
                return s
        return ""
    return (t.get("text") or "").strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="feed-out")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    key = os.environ.get("NTA_API_KEY", "").strip()
    data = {"built": now, "status": "unconfigured", "source": "NTA GTFS-RT Alerts",
            "official": "https://www.transportforireland.ie/service-updates/",
            "alerts": []}
    if key:
        try:
            j = get(NTA, key)
            ents = j.get("entity") or j.get("Entities") or []
            out = []
            for e in ents:
                al = e.get("alert") or e.get("Alert") or {}
                hdr = pick_text(al.get("header_text") or al.get("headerText"))
                desc = pick_text(al.get("description_text") or al.get("descriptionText"))
                if not hdr and not desc:
                    continue
                out.append({"title": hdr[:140] or desc[:140], "text": desc[:280],
                            "effect": (al.get("effect") or "").lower()})
            data.update(status="ok", alerts=out[:MAX], count=len(out))
            print("alertas:", len(out))
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                data.update(status="unauthorized",
                            error="La clave NTA_API_KEY no es válida o la suscripción no está activa.")
                print("aviso: clave rechazada (HTTP %s). Revisa la suscripción en "
                      "developer.nationaltransport.ie." % e.code, file=sys.stderr)
            else:
                data.update(status="error", error="HTTP %s" % e.code)
                print("aviso: HTTP %s" % e.code, file=sys.stderr)
        except Exception as e:
            data.update(status="error", error=str(e)[:160])
            print("aviso: no se pudieron leer las alertas:", e, file=sys.stderr)
    else:
        print("sin NTA_API_KEY: se publica el estado 'unconfigured'")
    with open(os.path.join(a.out, "alerts.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print("->", os.path.join(a.out, "alerts.json"), data["status"])


if __name__ == "__main__":
    main()
