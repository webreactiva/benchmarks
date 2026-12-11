const ink = "#202a20",
  cream = "#fff5d8";
const rect = (x, y, w, h, c, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const dot = (x, y, r, c) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path = (d, c) => `<path d="${d}" fill="${c}"/>`;
const label = (s, y, size, c = ink, font = "Georgia") =>
  `<text x="100" y="${y}" font-family="${font}" font-weight="bold" font-size="${size}" fill="${c}" text-anchor="middle">${s}</text>`;
const micro = (s, y, c = ink) => label(s, y, 5, c, "Arial");
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const flower = (x, y, c, center) =>
  repeat(10, (i) =>
    dot(x + 15 * Math.cos(i * 0.628), y + 15 * Math.sin(i * 0.628), 8, c),
  ) + dot(x, y, 11, center);
const shine = "url(#shine)";
function pouch(color, body) {
  const shape =
    "M48 22 H152 L151 39 Q147 105 156 164 L153 180 Q100 185 47 180 L44 164 Q53 100 48 22";
  return (
    path(shape, color) +
    body +
    path(shape, shine) +
    repeat(
      4,
      (i) =>
        rect(49, 25 + i * 2, 102, 0.6, "#0002") +
        rect(48, 174 + i * 2, 104, 0.5, "#0002"),
    ) +
    path(
      "M48 36L64 42L50 40 M151 37L138 55L150 45 M45 167L64 151L52 167 M155 170L145 142L150 165",
      "#0002",
    )
  );
}
function jar(honey) {
  const c = honey ? "#b46a08" : "#781326";
  return (
    rect(43, 61, 114, 111, c, 17) +
    rect(49, 50, 102, 20, c, 7) +
    rect(43, 66, 114, 106, shine, 16) +
    rect(46, 45, 108, 19, honey ? "#232820" : "#be2225", 5) +
    rect(46, 45, 108, 19, shine, 5) +
    rect(43, 78, 114, 77, honey ? "#ffcd42" : "#fff2dc") +
    label(honey ? "Miel" : "Fresa", 106, 27, honey ? ink : "#ba2428") +
    (honey
      ? flower(100, 130, cream, "#e48a12")
      : path(
          "M100 117 C73 103 77 135 100 144 C123 132 126 102 100 117",
          "#e02c31",
        ) +
        path("M100 121L86 112L97 114L101 107L104 115L116 112", "#386631") +
        repeat(8, (i) =>
          dot(91 + (i % 4) * 6, 124 + Math.floor(i / 4) * 6, 1, cream),
        )) +
    micro(honey ? "DE FLORES" : "HECHA A MANO", 151) +
    rect(43, 78, 114, 77, shine)
  );
}
const art = {
  coffee: pouch(
    "#ee5326",
    micro("SPECIALTY COFFEE", 48, cream) +
      label("Rayo", 82, 38, cream) +
      dot(100, 118, 20, cream) +
      repeat(
        24,
        (i) =>
          `<path transform="rotate(${i * 15} 100 118)" d="M98 96L100 87L102 96" fill="${cream}"/>`,
      ) +
      dot(94, 115, 2, ink) +
      dot(106, 115, 2, ink) +
      '<path d="M92 121Q100 132 108 121" fill="none" stroke="#26211b" stroke-width="2"/>' +
      micro("COLOMBIA   •   250 g", 161, cream),
  ),
  oil:
    path(
      "M87 30H113V59Q113 68 128 75Q138 80 138 94V176Q138 184 130 184H70Q62 184 62 176V94Q62 80 72 75Q87 68 87 59",
      "#283212",
    ) +
    rect(85, 12, 30, 27, "#181c12", 3) +
    rect(85, 12, 30, 27, shine, 3) +
    rect(85, 34, 30, 2, "#b9934a") +
    rect(62, 90, 76, 78, "#e4e563") +
    label("Oliva", 117, 27) +
    path(
      "M88 149Q74 130 106 124Q106 144 88 149M101 147Q104 129 125 130Q121 146 101 147",
      "#59682a",
    ) +
    dot(103, 143, 8, ink) +
    micro("VIRGEN EXTRA", 161) +
    rect(62, 76, 76, 108, shine, 11) +
    rect(87, 39, 26, 32, shine) +
    rect(69, 83, 4, 91, "#fff2", 2),
  pasta: pouch(
    "#2154a0",
    label("Pasta", 68, 35, "#ffd678") +
      micro("R I G A T O N I", 82, cream) +
      rect(57, 92, 86, 57, "#ac6320", 22) +
      repeat(
        15,
        (i) =>
          `<g transform="translate(${69 + (i % 5) * 15} ${103 + Math.floor(i / 5) * 17}) rotate(${((i * 67) % 110) - 55})">${rect(-6, -10, 12, 21, "#efb643", 2) + repeat(4, (j) => rect(-5 + j * 3, -9, 1, 18, "#ffdb78")) + rect(-5, -11, 10, 4, "#a85e21", 2)}</g>`,
      ) +
      micro("ITALIA    •    500 g", 164, cream),
  ),
  jam: jar(false),
  honey: jar(true),
  oat:
    rect(105, 12, 27, 17, "#fff", 3) +
    path("M57 48L78 21H135L147 48V180H57Z", "#fdf7e6") +
    path("M57 48H130V180H57Z", "#84bce4") +
    path("M130 48L135 21L147 48V180H130Z", "#488ac2") +
    '<g transform="translate(-6 0)">' +
    label("Oat", 88, 32, "#183967") +
    label("milk", 110, 23, "#183967") +
    flower(100, 139, cream, "#ffbb35") +
    micro("ORIGINAL", 173) +
    "</g>" +
    rect(57, 48, 90, 132, shine),
  bar:
    rect(52, 19, 96, 162, "#56262b", 2) +
    rect(52, 26, 96, 148, "#b498db") +
    label("Cacao", 64, 29, "#492134") +
    micro("CHOCOLATE NEGRO", 77) +
    repeat(5, (i) =>
      path(
        `M52 ${104 + i * 12}Q79 ${75 + i * 12} 100 ${104 + i * 12}T148 ${104 + i * 12}v12Q122 ${145 + i * 12} 100 ${116 + i * 12}T52 ${116 + i * 12}`,
        i % 2 ? "#ff8650" : "#59273b",
      ),
    ) +
    dot(100, 129, 23, "#fff0dc") +
    label("70%", 135, 17) +
    rect(52, 19, 96, 162, shine),
  nuts: pouch(
    "#edac4b",
    label("Nuts", 76, 34) +
      flower(100, 116, "#a1391e", cream) +
      micro("ALMENDRAS", 158),
  ),
  chips: pouch(
    "#138374",
    label("Chips", 79, 33, cream) +
      dot(94, 116, 25, "#ffc635") +
      dot(109, 120, 21, "#ffdc62") +
      micro("SAL MARINA", 159, cream),
  ),
};
export function illustration(id) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs>
 <linearGradient id="shine"><stop stop-opacity=".26"/><stop offset=".07" stop-color="white" stop-opacity=".12"/><stop offset=".15" stop-color="white" stop-opacity=".25"/><stop offset=".31" stop-color="white" stop-opacity="0"/><stop offset=".75" stop-opacity=".04"/><stop offset=".95" stop-opacity=".25"/><stop offset="1" stop-opacity=".12"/></linearGradient>
 <filter id="shadow" x="-60%" y="-50%" width="240%" height="230%"><feDropShadow dx="5" dy="9" stdDeviation="5" flood-color="#3d2516" flood-opacity=".23"/></filter></defs>
 <g filter="url(#shadow)" transform="rotate(${{ coffee: -7, oil: 7, pasta: -5, jam: -7, oat: 5, bar: 9 }[id] || -4} 100 100)">${art[id]}</g></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}
