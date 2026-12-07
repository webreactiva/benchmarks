#!/usr/bin/env python3
"""Prueba de humo end-to-end contra un servidor en marcha (sin dependencias externas)."""
import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("BASE", "http://127.0.0.1:3000")


def call(method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req_headers = {**(headers or {})}
    if data is not None:
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=req_headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            return res.status, json.loads(res.read())
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read())


def check(label, condition, detail=""):
    if not condition:
        print(f"FAIL  {label}: {detail}")
        sys.exit(1)
    print(f"OK    {label}")


def main():
    status, health = call("GET", "/healthz")
    check("GET /healthz", status == 200, health)

    status, cart = call("POST", "/v1/carts", {"currency": "EUR"})
    check("POST /v1/carts", status == 201 and "cartToken" in cart, cart)
    cart_id, token = cart["id"], cart["cartToken"]
    guest = {"X-Cart-Token": token}

    idem = {"Idempotency-Key": "smoke-00000001"}
    status, first = call("POST", f"/v1/carts/{cart_id}/items",
                         {"sku": "SKU-TSHIRT-BLK", "quantity": 1}, {**guest, **idem})
    status2, replay = call("POST", f"/v1/carts/{cart_id}/items",
                           {"sku": "SKU-TSHIRT-BLK", "quantity": 1}, {**guest, **idem})
    check("idempotencia: el reintento no duplica", first == replay and
          first["items"][0]["quantity"] == 1, (first, replay))

    status, updated = call("PUT", f"/v1/carts/{cart_id}/items/SKU-BOOK",
                           {"quantity": 2}, guest)
    check("PUT cantidad", status == 200 and len(updated["items"]) == 2, updated)

    status, coupon = call("POST", f"/v1/carts/{cart_id}/coupon",
                          {"code": "welcome10"}, guest)
    check("cupón WELCOME10", coupon["totals"]["discountMinor"] > 0, coupon)

    status, view = call("GET", f"/v1/carts/{cart_id}", None, guest)
    check("precios calculados en servidor",
          view["totals"]["subtotalMinor"] == 1990 + 2 * 3500 and
          view["totals"]["grandTotalMinor"] > 0, view)

    status, tok = call("POST", "/v1/auth/dev-token", {"userId": "smoke-user"})
    auth = {"Authorization": "Bearer " + tok["token"]}
    status, merged = call("POST", "/v1/carts/me/merge",
                          {"guestCartId": cart_id, "guestToken": token}, auth)
    check("fusión invitado -> usuario",
          status == 200 and len(merged["items"]) == 2, merged)

    status, gone = call("GET", f"/v1/carts/{cart_id}", None, guest)
    check("el carrito invitado desaparece tras la fusión", status == 404, gone)

    status, checkout = call("POST", f"/v1/carts/{merged['id']}/checkout", None, auth)
    check("checkout listo", status == 200 and checkout["ready"] is True, checkout)

    print(f"\nTodo correcto contra {BASE}")


if __name__ == "__main__":
    main()
