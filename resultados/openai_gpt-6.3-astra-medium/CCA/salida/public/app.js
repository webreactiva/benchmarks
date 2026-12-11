import { illustration } from "./art.js";
const $ = (s) => document.querySelector(s);
const icons = {
  search: '<circle cx="10.8" cy="10.8" r="7.5"/><path d="m16.5 16.5 5 5"/>',
  heart:
    '<path d="M20.5 5.7a5.4 5.4 0 0 0-7.7 0l-.8.9-.9-.9a5.4 5.4 0 1 0-7.6 7.7L12 21l8.5-7.6a5.5 5.5 0 0 0 0-7.7Z"/>',
  bag: '<path d="M4 7h16l1 13q0 2-2 2H5q-2 0-2-2L4 7Z M8 9V6a4 4 0 0 1 8 0v3"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  truck:
    '<path d="M2 17V5h12v12H9m5-9h4l4 5v4h-2M2 17h2m10 0h2"/><circle cx="6.5" cy="17.5" r="2.3"/><circle cx="18" cy="17.5" r="2.3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  arrow: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</svg>`;
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
$("#logo").innerHTML =
  `<svg viewBox="0 0 50 50">${Array.from({ length: 10 }, (_, i) => `<circle transform="rotate(${i * 36} 25 25)" cx="25" cy="10" r="9" fill="#ff703b"/>`).join("")}<circle cx="25" cy="25" r="16" fill="#ff703b"/><path d="M20 19v4m10-4v4M16 28q9 13 18 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
const money = (n) => (n / 100).toFixed(2).replace(".", ",") + " €";
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const favorites = new Set(
  JSON.parse(localStorage.getItem("favorites") || "[]"),
);
let data,
  category = "Todo",
  saved = false,
  timer,
  queue = Promise.resolve();
const photo = (p) =>
  `<div class="photo" style="background:${p.color}"><img src="${illustration(p.id)}" alt=""></div>`;
const button = (act, id, name, svg, disabled = false) =>
  `<button data-act="${act}" data-id="${id}" aria-label="${name}" ${disabled ? "disabled" : ""}>${icon(svg)}</button>`;
function catalog() {
  if (!data) return;
  const categories = ["Todo", ...new Set(data.products.map((p) => p.category))];
  $("nav").innerHTML = categories
    .map((c) => `<button aria-pressed="${c === category}">${c}</button>`)
    .join("");
  const query = normalize($("input").value.trim());
  const quantities = new Map(data.lines.map((l) => [l.product, l.qty]));
  const products = data.products.filter(
    (p) =>
      (category === "Todo" || p.category === category) &&
      (!saved || favorites.has(p.id)) &&
      normalize(p.name).includes(query),
  );
  $("#grid").innerHTML =
    products
      .map((p) => {
        const full = (quantities.get(p.id) || 0) >= Math.min(p.stock, 99);
        return `<article>${photo(p)}<button class="heart" data-act="favorite" data-id="${p.id}" aria-pressed="${favorites.has(p.id)}" aria-label="Favorito, ${p.name}">${icon("heart")}</button>
 <h3>${p.name}</h3><small>${p.size}</small><div class="row"><strong>${money(p.price)}</strong>${!p.stock ? "Agotado" : button("add", p.id, "Añadir " + p.name, "plus", full)}</div></article>`;
      })
      .join("") ||
    '<div class="empty">No hay productos que coincidan.<button data-act="reset">Ver todos</button></div>';
}
function render() {
  const focus = document.activeElement;
  const count = data.lines.reduce((a, l) => a + l.qty, 0);
  $("#count").textContent = count;
  catalog();
  const remaining = data.threshold - data.subtotal;
  const shipping =
    remaining > 0
      ? "Te faltan <b>" + money(remaining) + "</b> para el envío gratis"
      : "¡Ya tienes envío gratis!";
  const byId = new Map(data.products.map((p) => [p.id, p]));
  const items = data.lines
    .map((l) => {
      const p = byId.get(l.product);
      return `<div class="line">${photo(p)}<div class="details"><h3>${p.name}</h3><small>${p.size}</small>
 <div class="step">${button("less", p.id, "Restar " + p.name, "minus")}${l.qty}${button("add", p.id, "Sumar " + p.name, "plus", l.qty >= Math.min(99, p.stock))}</div>
 ${l.qty > p.stock ? "<small>Disponibles " + p.stock + "</small>" : ""}</div>
 <div class="end">${button("remove", p.id, "Eliminar " + p.name, "trash")}<strong>${money(l.amount)}</strong></div></div>`;
    })
    .join("");
  $("#cart").innerHTML =
    `<div class="row title"><h2>Tu carrito <span>${count}</span></h2>${count ? '<button data-act="clear">Vaciar</button>' : ""}<button data-act="close" aria-label="Cerrar carrito">${icon("close")}</button></div>` +
    (count
      ? `
 <div class="shipping"><div>${icon("truck")}<span>${shipping}</span></div><div class="track"><div style="width:${Math.min(100, (data.subtotal / data.threshold) * 100)}%"></div></div></div>
 <div class="items">${items}</div><div class="summary">
 <div class="row">Subtotal<span>${money(data.subtotal)}</span></div><div class="row">Envío<span>${data.shipping ? money(data.shipping) : "Gratis"}</span></div>
 <div class="row total">Total<strong>${money(data.total)}</strong></div>
 <button class="primary" data-act="checkout">Finalizar compra ${icon("arrow")}</button></div>`
      : `<div class="empty">${icon("bag")}Tu carrito está vacío<button data-act="browse">Explorar productos</button></div>`);
  if (focus.dataset.act)
    document
      .querySelector(
        `[data-act="${focus.dataset.act}"][aria-label="${focus.ariaLabel}"]`,
      )
      ?.focus({ preventScroll: true });
}
function notify(text) {
  clearTimeout(timer);
  $("#notice").textContent = text;
  timer = setTimeout(() => ($("#notice").textContent = ""), 3200);
}
async function request(body) {
  const res = await fetch(
    "/api/cart",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  if (!result.products) {
    result.products = data.products;
    const byId = new Map(result.products.map((p) => [p.id, p]));
    for (const line of result.lines)
      Object.assign(byId.get(line.product), {
        stock: line.stock,
        price: line.price,
      });
  }
  data = result;
  render();
}
function run(fn) {
  queue = queue.then(fn).catch(async (e) => {
    notify(e.message);
    try {
      await request();
    } catch {
      $("#grid").innerHTML =
        '<button data-act="retry">Volver a conectar</button>';
    }
  });
}
const mobile = matchMedia("(max-width: 930px)");
function drawer(open) {
  document.body.classList.toggle("open", open && mobile.matches);
  $(".catalog").inert = $("header").inert = open && mobile.matches;
  $("aside").inert = !open && mobile.matches;
  if (open) $("aside").focus();
  else $("#bag").focus({ preventScroll: true });
}
mobile.onchange = () => drawer(false);
$("aside").inert = mobile.matches;
$("#bag").onclick = () => drawer(true);
$("#shade").onclick = () => drawer(false);
document.onkeydown = (e) => {
  if (
    e.key === "Escape" &&
    !$("dialog").open &&
    document.body.classList.contains("open")
  )
    drawer(false);
};
$("input").oninput = catalog;
$("nav").onclick = (e) => {
  if (e.target.matches("button")) {
    category = e.target.textContent;
    catalog();
    $("nav [aria-pressed=true]").focus();
  }
};
$("#favorites").onclick = () => {
  saved = !saved;
  $("#favorites").setAttribute("aria-pressed", saved);
  category = "Todo";
  $("input").value = "";
  catalog();
};
function confirmAction(checkout) {
  const dialog = $("dialog");
  const { version, total } = data;
  $("dialog h2").textContent = checkout
    ? "Confirmar pedido"
    : "¿Vaciar el carrito?";
  $("dialog p").textContent = checkout
    ? "Pedido de prueba por " +
      money(total) +
      ". Se descontarán las unidades del inventario sin realizar ningún cobro."
    : "Se eliminarán todos los artículos del carrito.";
  $("dialog .primary").textContent = checkout ? "Confirmar pedido" : "Vaciar";
  dialog.returnValue = "";
  dialog.onclose = () => {
    if (dialog.returnValue !== "yes") return;
    run(async () => {
      await request({
        action: checkout ? "checkout" : "clear",
        version,
        total,
      });
      if (checkout) {
        drawer(false);
        notify(
          "Pedido de prueba confirmado · " +
            data.order.slice(0, 8).toUpperCase(),
        );
      }
    });
  };
  dialog.showModal();
}
document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-act]");
  if (!target) return;
  const { act, id } = target.dataset;
  if (act === "retry") return run(() => request());
  if (act === "favorite") {
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    localStorage.setItem("favorites", JSON.stringify([...favorites]));
    return render();
  }
  if (act === "reset") {
    if (saved) $("#favorites").click();
    $("input").value = "";
    category = "Todo";
    return catalog();
  }
  if (act === "close" || act === "browse") {
    drawer(false);
    if (act === "browse") $("input").focus();
    return;
  }
  if (act === "clear" || act === "checkout")
    return run(() => confirmAction(act === "checkout"));
  const added = !!target.closest("article");
  run(async () => {
    const current = data.lines.find((l) => l.product === id)?.qty || 0;
    const qty = act === "remove" ? 0 : current + (act === "add" ? 1 : -1);
    if (qty < 0 || qty > 99) return;
    await request({ action: "set", product: id, qty, version: data.version });
    if (added) notify("Añadido al carrito");
  });
});
window.addEventListener("focus", () => run(() => request()));
run(() => request());
