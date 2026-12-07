#!/usr/bin/env python3
"""Comprueba coherencia de los grandes grupos temáticos."""
import json, os, re, collections
BASE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(BASE, "incidencias.jsonl")) as f:
    orig = {d["id"]: d for d in map(json.loads, f)}
with open(os.path.join(BASE, "clasificacion.jsonl")) as f:
    cls = {d["id"]: d for d in map(json.loads, f)}

reglas = {
    "capacidad": (lambda t: "at capacity" in t.lower() or "model at the capacity" in t.lower() or "overloaded" in t.lower(), {"rate-limits"}),
    "sandbox_win": (lambda t: "setup refresh" in t.lower() or "error 32" in t.lower() or "node_repl" in t.lower() or "sharing violation" in t.lower() or "elevated sandbox" in t.lower() or "os error 5" in t.lower(), {"windows-os", "sandbox"}),
    "doc_attachment": (lambda t: t.startswith("Document a supported third-party attachment"), {"app-server", "remote", "auth", "session"}),
    "appcast_520": (lambda t: "520" in t or "appcast" in t.lower() or "update checks fail" in t.lower() or "update check fails" in t.lower(), {"connectivity"}),
    "retiradas": (lambda t: t.lower().startswith("withdrawn") or "no product bug report" in t.lower() or "opened in error" in t.lower() or "closed by the author" in t.lower(), None),
}
for nombre, (cond, requeridas) in reglas.items():
    ids = [i for i, o in orig.items() if cond(o["titulo"])]
    print(f"\n=== {nombre}: {len(ids)} incidencias ===")
    if requeridas:
        for i in ids:
            falta = requeridas - set(cls[i]["areas"])
            if falta:
                print(f"  {i} faltan {falta}: {cls[i]['tipo']}/{cls[i]['superficie']}/{cls[i]['areas']} | {orig[i]['titulo'][:70]}")
    c = collections.Counter((cls[i]["tipo"], cls[i]["superficie"], tuple(sorted(cls[i]["areas"]))) for i in ids)
    for firma, n in c.most_common(12):
        print("  ", n, firma)
