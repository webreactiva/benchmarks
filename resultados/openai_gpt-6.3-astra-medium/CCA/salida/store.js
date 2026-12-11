import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

const seed = [
  ["coffee", "Café de especialidad", "250 g", "Bebidas", 1290, "#f8dfcd"],
  [
    "oil",
    "Aceite de oliva virgen extra",
    "500 ml",
    "Despensa",
    1495,
    "#e3e9cf",
  ],
  ["pasta", "Rigatoni artesanales", "500 g", "Despensa", 450, "#f9e9bd"],
  ["jam", "Mermelada de fresa", "230 g", "Dulces", 580, "#f7d8db"],
  ["oat", "Bebida de avena", "1 L", "Bebidas", 295, "#d7e8f4"],
  ["bar", "Chocolate negro 70 %", "100 g", "Dulces", 490, "#e5daf1"],
  ["nuts", "Almendras tostadas", "180 g", "Snacks", 650, "#fae2bd"],
  ["honey", "Miel de flores", "350 g", "Dulces", 875, "#f6ecc4"],
  ["chips", "Patatas con sal marina", "150 g", "Snacks", 325, "#d8ece6"],
];
export class CartError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function openStore(path, demo = false) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS products(
      id TEXT PRIMARY KEY, name TEXT, size TEXT, category TEXT, price INTEGER CHECK(price>=0),
      color TEXT, stock INTEGER DEFAULT 100 CHECK(stock>=0));
    CREATE TABLE IF NOT EXISTS carts(id TEXT PRIMARY KEY, version INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS lines(
      cart TEXT REFERENCES carts ON DELETE CASCADE, product TEXT REFERENCES products,
      qty INTEGER CHECK(qty BETWEEN 1 AND 99), PRIMARY KEY(cart,product));
    CREATE TABLE IF NOT EXISTS orders(
      id TEXT PRIMARY KEY, cart TEXT REFERENCES carts, receipt TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
  `);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO products(id,name,size,category,price,color) VALUES(?,?,?,?,?,?)",
  );
  for (const row of seed) insert.run(...row);
  const find = db.prepare("SELECT version FROM carts WHERE id=?");
  const upsert = db.prepare(`INSERT INTO lines VALUES(?,?,?)
    ON CONFLICT(cart,product) DO UPDATE SET qty=excluded.qty`);
  function transaction(write, fn) {
    db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function snapshot(id, includeCatalog = false) {
    const products = includeCatalog
      ? db.prepare("SELECT * FROM products ORDER BY rowid").all()
      : undefined;
    const lines = db
      .prepare(
        `SELECT product,qty,name,price,stock,price*qty AS amount FROM lines
      JOIN products ON product=products.id WHERE cart=? ORDER BY lines.rowid`,
      )
      .all(id);
    const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
    const threshold = 5000;
    const shipping = subtotal && subtotal < threshold ? 390 : 0;
    return {
      products,
      lines,
      version: find.get(id).version,
      subtotal,
      shipping,
      threshold,
      total: subtotal + shipping,
    };
  }
  return {
    close: () => db.close(),
    load(token) {
      if (token && find.get(token))
        return {
          id: token,
          data: transaction(false, () => snapshot(token, true)),
        };
      return transaction(true, () => {
        const id = randomUUID();
        db.prepare("INSERT INTO carts(id) VALUES(?)").run(id);
        if (demo)
          for (const key of ["coffee", "pasta", "jam"]) {
            if (
              db.prepare("SELECT stock FROM products WHERE id=?").get(key).stock
            )
              upsert.run(id, key, 1);
          }
        return { id, data: snapshot(id, true) };
      });
    },
    change(id, body) {
      return transaction(true, () => {
        const cart = find.get(id ?? null);
        if (!cart || cart.version !== body?.version)
          throw new CartError(
            "El carrito ha cambiado. Revisa los artículos.",
            409,
          );
        const { action, product, qty } = body;
        let order;
        if (action === "set") {
          if (
            typeof product !== "string" ||
            !Number.isInteger(qty) ||
            qty < 0 ||
            qty > 99
          )
            throw new CartError("Cantidad o producto incorrecto.");
          const item = db
            .prepare("SELECT stock FROM products WHERE id=?")
            .get(product);
          if (!item) throw new CartError("Producto desconocido.", 404);
          if (qty > item.stock)
            throw new CartError("No hay suficientes unidades.", 409);
          if (qty) upsert.run(id, product, qty);
          else
            db.prepare("DELETE FROM lines WHERE cart=? AND product=?").run(
              id,
              product,
            );
        } else if (action === "clear" || action === "checkout") {
          if (action === "checkout") {
            const state = snapshot(id);
            if (!state.lines.length)
              throw new CartError("Tu carrito está vacío.");
            if (body.total !== state.total)
              throw new CartError("El importe ha cambiado.", 409);
            const deduct = db.prepare(
              "UPDATE products SET stock=stock-? WHERE id=? AND stock>=?",
            );
            for (const line of state.lines) {
              if (!deduct.run(line.qty, line.product, line.qty).changes)
                throw new CartError(
                  "Stock insuficiente. Revisa las cantidades.",
                  409,
                );
            }
            order = randomUUID();
            db.prepare("INSERT INTO orders(id,cart,receipt) VALUES(?,?,?)").run(
              order,
              id,
              JSON.stringify(state),
            );
          }
          db.prepare("DELETE FROM lines WHERE cart=?").run(id);
        } else throw new CartError("Acción desconocida.");
        db.prepare("UPDATE carts SET version=version+1 WHERE id=?").run(id);
        return { ...snapshot(id, !!order), order };
      });
    },
  };
}
