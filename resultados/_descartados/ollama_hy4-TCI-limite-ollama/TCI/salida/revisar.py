#!/usr/bin/env python3
"""Imprime una tabla compacta id | título | tipo | superficie | áreas para revisión."""
import json, os
BASE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(BASE, "incidencias.jsonl")) as f:
    orig = {d["id"]: d for d in map(json.loads, f)}
with open(os.path.join(BASE, "clasificacion.jsonl")) as f:
    cls = [json.loads(l) for l in f]
for d in cls:
    t = orig[d["id"]]["titulo"]
    print(f'{d["id"]:14s} {d["tipo"][:4]:4s} {d["superficie"]:11s} {",".join(d["areas"]):60s} | {t[:95]}')
