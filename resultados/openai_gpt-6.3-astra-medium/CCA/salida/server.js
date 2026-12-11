import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { openStore, CartError } from "./store.js";

const store = openStore(
  process.env.DB_FILE || "miga.sqlite",
  process.env.DEMO !== "0",
);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/api/cart") {
      const token = req.headers.cookie?.match(
        /(?:^|; *)cart=([a-f0-9-]{36})(?:;|$)/,
      )?.[1];
      if (req.method === "GET") {
        const { id, data } = store.load(token);
        if (token !== id)
          res.setHeader(
            "Set-Cookie",
            "cart=" +
              id +
              "; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000" +
              (process.env.SECURE_COOKIE === "1" ? "; Secure" : ""),
          );
        return res.end(JSON.stringify(data));
      }
      if (req.method !== "POST")
        throw new CartError("Método no permitido.", 405);
      if (req.headers["content-type"] !== "application/json")
        throw new CartError("Se requiere JSON.", 415);
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096)
          throw new CartError("Petición demasiado grande.", 413);
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new CartError("JSON incorrecto.");
      }
      return res.end(JSON.stringify(store.change(token, body)));
    }
    const file = path === "/" ? "index.html" : path.slice(1);
    if (!/^[\w-]+\.(html|css|js|woff2)$/.test(file))
      throw new CartError("No encontrado.", 404);
    const content = await readFile(
      new URL("./public/" + file, import.meta.url),
    );
    res.setHeader("Content-Type", mime[extname(file)]);
    res.end(content);
  } catch (error) {
    res.statusCode = error.status || (error.code === "ENOENT" ? 404 : 500);
    if (res.statusCode === 500) console.error(error);
    res.end(
      JSON.stringify({
        error: error.status
          ? error.message
          : "No se pudo completar la petición.",
      }),
    );
  }
});
server.listen(Number(process.env.PORT || 3000), "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + server.address().port),
);
