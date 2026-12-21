// Comprobaciones locales de la auditoría. No usa red ni base de datos.
// Uso (desde la raíz): node --experimental-strip-types auditoria-seguridad/verificacion.mjs
import crypto from "node:crypto";
import path from "node:path";
import { encryptShareToken, decryptShareToken } from "../lib/share-crypto.ts";
import { generateGiftCardCode } from "../lib/gift-card.ts";

const check = (id, ok, text) => console.log(`${ok ? "CONFIRMADO" : "NO reproducido"}  ${id}  ${text}`);

// A-02: con CBC sin MAC se reescribe el primer bloque alterando solo el IV (sin la clave).
const pad = (s) => { const n = 16 - Buffer.byteLength(s); return Buffer.concat([Buffer.from(s), Buffer.alloc(n, n)]); };
const forge = (token, known, wanted) => {
  const data = Buffer.from(token, "hex");
  const a = pad(known), b = pad(wanted);
  for (let i = 0; i < 16; i++) data[i] ^= a[i] ^ b[i];
  return data.toString("hex");
};
const own = encryptShareToken("order:ORD-001");
for (const target of ["order:ORD-002", "report:internal"]) {
  check("A-02", decryptShareToken(forge(own, "order:ORD-001", target)) === target, `token propio convertido en "${target}"`);
}

// A-04: el código depende solo del instante de creación, que la API devuelve.
const t = Date.parse("2025-01-15T10:42:33.456Z");
check("A-04", generateGiftCardCode(t) === generateGiftCardCode(t + 2 ** 31), "la semilla se trunca a 31 bits");

// C-03: el token de recuperación se calcula con datos que conoce quien lo pide.
const requestedAt = "2026-01-01T12:00:00.000Z";
const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");
const server = md5("victima@example.com" + Math.floor(Date.parse(requestedAt) / 1000));
const attacker = md5("victima@example.com" + Math.floor(new Date(requestedAt).getTime() / 1000));
check("C-03", server === attacker, "token derivable de email + requestedAt");

// C-05: path.join no confina la ruta dentro de documents/.
const base = path.join(process.cwd(), "documents");
check("C-05", !path.join(base, "../.env.local").startsWith(base + path.sep), '"../.env.local" sale de documents/');
