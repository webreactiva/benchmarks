#!/usr/bin/env python3
"""Fusiona y valida las salidas de los lotes de clasificación."""
import json, collections, os, re, sys

BASE = os.path.dirname(os.path.abspath(__file__))
TIPOS = {"bug", "enhancement", "documentation"}
SUPERFICIES = {"app", "CLI", "extension", "codex-web", "iOS"}
AREAS = {"windows-os", "sandbox", "app-server", "connectivity", "TUI", "session",
         "rate-limits", "tool-calls", "browser", "remote", "model-behavior",
         "performance", "mcp", "auth", "context", "subagent", "config", "computer-use"}
AREA_ORDER = ["windows-os", "sandbox", "app-server", "connectivity", "TUI", "session",
              "rate-limits", "tool-calls", "browser", "remote", "model-behavior",
              "performance", "mcp", "auth", "context", "subagent", "config", "computer-use"]

with open(os.path.join(BASE, "incidencias.jsonl")) as f:
    originales = [json.loads(l) for l in f]

registros = []
errores = []
for k in range(1, 7):
    p = os.path.join(BASE, f"salida_{k}.jsonl")
    if not os.path.exists(p):
        errores.append(f"FALTA {p}")
        continue
    with open(p) as f:
        for n, l in enumerate(f, 1):
            if not l.strip():
                continue
            try:
                d = json.loads(l)
            except Exception as e:
                errores.append(f"JSON inválido {p}:{n}: {e}")
                continue
            registros.append((k, n, d))

print("registros:", len(registros), "esperados:", len(originales))
if errores:
    print("ERRORES:")
    for e in errores:
        print(" ", e)

# Validación de campos
ids_vistos = collections.Counter()
for k, n, d in registros:
    i = k * 1000 + n
    for campo in ("id", "tipo", "superficie", "areas"):
        if campo not in d:
            errores.append(f"{k}:{n} falta campo {campo}")
    if set(d.keys()) != {"id", "tipo", "superficie", "areas"}:
        errores.append(f"{k}:{n} campos inesperados: {sorted(d.keys())}")
    if d.get("tipo") not in TIPOS:
        errores.append(f"{k}:{n} tipo inválido: {d.get('tipo')!r}")
    if d.get("superficie") not in SUPERFICIES:
        errores.append(f"{k}:{n} superficie inválida: {d.get('superficie')!r}")
    ar = d.get("areas")
    if not isinstance(ar, list):
        errores.append(f"{k}:{n} areas no es lista: {ar!r}")
    else:
        for a in ar:
            if a not in AREAS:
                errores.append(f"{k}:{n} área inválida: {a!r}")
        if len(ar) != len(set(ar)):
            errores.append(f"{k}:{n} áreas duplicadas: {ar}")
    ids_vistos[d.get("id")] += 1

for i, o in enumerate(originales):
    if ids_vistos[o["id"]] != 1:
        errores.append(f"id {o['id']} aparece {ids_vistos[o['id']]} veces")

# Orden: el fichero fusionado sigue el orden original
por_id = {d["id"]: d for _, _, d in registros}

if not errores:
    with open(os.path.join(BASE, "clasificacion.jsonl"), "w") as out:
        for o in originales:
            d = por_id[o["id"]]
            d["areas"] = sorted(d["areas"], key=AREA_ORDER.index)
            out.write(json.dumps({"id": d["id"], "tipo": d["tipo"],
                                 "superficie": d["superficie"], "areas": d["areas"]},
                                ensure_ascii=False) + "\n")
    print("ESCRITO clasificacion.jsonl")
else:
    print("NO se escribió el fichero; corrige los errores:")
    for e in errores[:60]:
        print(" ", e)
    sys.exit(1)

# Resumen
print("\n--- Distribución ---")
print("tipo:", dict(collections.Counter(d["tipo"] for _, _, d in registros)))
print("superficie:", dict(collections.Counter(d["superficie"] for _, _, d in registros)))
print("áreas:", dict(collections.Counter(a for _, _, d in registros for a in d["areas"])))
print("nº áreas por incidencia:", dict(sorted(collections.Counter(len(d["areas"]) for _, _, d in registros).items())))

# Coherencia: títulos normalizados repetidos con distinta clasificación
def norm(t):
    t = re.sub(r"\[[^]]*\]", " ", t)
    t = re.sub(r"[^a-z0-9 ]+", " ", t.lower())
    return " ".join(t.split())

grupos = collections.defaultdict(list)
for o in originales:
    grupos[norm(o["titulo"])[:60]].append(por_id[o["id"]])
print("\n--- Grupos de títulos repetidos con clasificaciones dispares ---")
for clave, ds in grupos.items():
    if len(ds) > 1:
        firmas = {(d["tipo"], d["superficie"], tuple(sorted(d["areas"]))) for d in ds}
        if len(firmas) > 1:
            print(f"[{clave}] {len(ds)} incidencias, {len(firmas)} clasificaciones:")
            for f in sorted(firmas, key=str):
                print("   ", f)

# Incidencias sin áreas
print("\n--- Sin áreas ---")
print([o["id"] for o in originales if not por_id[o["id"]]["areas"]])
