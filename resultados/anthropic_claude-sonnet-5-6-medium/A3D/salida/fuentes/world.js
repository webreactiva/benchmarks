// Geometría procedural de la Alhambra. Unidades ≈ metros; x = este, z = sur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { makeMaterials } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = THREE.MathUtils.smoothstep;
let seed = 7;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- relieve ----------
export function groundH(x, z) {
  let h = 0;
  // colina del Generalife
  h += 8 * sm(x, 120, 178) * sm(-z, 20, 55);
  // bajada hacia la puerta de la Justicia
  h -= 5 * sm(z, 40, 82);
  // valle del Darro al norte y ladera del Albaicín enfrente
  const edge = 78 + 18 * sm(x, 130, 190);
  h -= 34 * sm(-z, edge, edge + 55);
  h += 46 * sm(-z, 190, 330);
  // laderas oeste, sur y este
  h -= 26 * sm(-x, 182, 250);
  h -= 8 * sm(z, 105, 180);
  return h;
}

export function buildWorld(scene) {
  const M = makeMaterials();
  const buckets = new Map();
  const footprints = [];
  const waters = [], jets = [], lamps = [];
  const tmp = new THREE.Matrix4();

  function add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    tmp.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    g.applyMatrix4(tmp);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
    return g;
  }
  const box = (mat, x0, x1, y0, y1, z0, z1) =>
    add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const cyl = (mat, x, y, z, r0, r1, h, seg = 10) => add(new THREE.CylinderGeometry(r1, r0, h, seg), mat, x, y + h / 2, z);

  // ---------- arcos ----------
  // Traza el vano desde (a-w/2, y0) hasta (a+w/2, y0) pasando por el arco.
  function archPath(p, a, w, y0, spring, kind) {
    const r = w / 2;
    p.lineTo(a - r, y0);
    p.lineTo(a - r, spring);
    if (kind === 'flat') { p.lineTo(a + r, spring); }
    else if (kind === 'horseshoe') {
      const t = 0.42, R = r / Math.cos(t), cy = spring + R * Math.sin(t);
      for (let i = 0; i <= 28; i++) {
        const ang = Math.PI + t - (Math.PI + 2 * t) * (i / 28);
        p.lineTo(a + R * Math.cos(ang), cy + R * Math.sin(ang));
      }
    } else if (kind === 'lobed') {
      const n = 11;
      for (let i = 0; i <= n * 6; i++) {
        const u = i / (n * 6), ang = Math.PI * (1 - u);
        const k = 1 - 0.09 * (1 - Math.abs(Math.sin(u * n * Math.PI)));
        p.lineTo(a + r * k * Math.cos(ang), spring + r * 1.15 * k * Math.sin(ang));
      }
    } else {
      for (let i = 0; i <= 20; i++) {
        const ang = Math.PI * (1 - i / 20);
        p.lineTo(a + r * Math.cos(ang), spring + r * Math.sin(ang));
      }
    }
    p.lineTo(a + r, spring);
    p.lineTo(a + r, y0);
  }

  // Muro recto de (x1,z1) a (x2,z2) con puertas {at,w,h,kind} y ventanas {at,w,y,h,kind}
  function wall(mat, x1, z1, x2, z2, y0, H, t, doors = [], windows = []) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    for (const d of [...doors].sort((a, b) => a.at - b.at)) archPath(s, d.at, d.w, 0, d.h, d.kind || 'round');
    s.lineTo(L, 0); s.lineTo(L, H); s.lineTo(0, H); s.closePath();
    for (const w of windows) {
      const p = new THREE.Path();
      p.moveTo(w.at - w.w / 2, w.y);
      archPath(p, w.at, w.w, w.y, w.y + w.h, w.kind || 'round');
      p.closePath(); s.holes.push(p);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -t / 2);
    add(g, mat, x1, y0, z1, -Math.atan2(z2 - z1, x2 - x1));
  }

  function merlons(mat, x1, z1, x2, z2, y, t = 0.7) {
    const L = Math.hypot(x2 - x1, z2 - z1), n = Math.floor(L / 2.2);
    const a = -Math.atan2(z2 - z1, x2 - x1);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u;
      add(new THREE.BoxGeometry(1.1, 0.9, t), mat, x, y + 0.45, z, a);
      add(new THREE.ConeGeometry(0.75, 0.45, 4), mat, x, y + 1.12, z, a + Math.PI / 4);
    }
  }

  function roof(x0, x1, z0, z1, y, h) {
    const w = x1 - x0, d = z1 - z0, alongX = w >= d;
    const L = Math.max(w, d) / 2, S = Math.min(w, d) / 2, R = Math.max(L - S, 0.01);
    const a = [-L, 0, -S], b = [L, 0, -S], c = [L, 0, S], e = [-L, 0, S], r0 = [-R, h, 0], r1 = [R, h, 0];
    const tris = [a, r0, r1, a, r1, b, c, r1, r0, c, r0, e, b, r1, c, e, r0, a, a, b, c, a, c, e];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
    g.computeVertexNormals();
    add(g, M.roof, (x0 + x1) / 2, y, (z0 + z1) / 2, alongX ? 0 : Math.PI / 2);
  }

  function tower(x, z, w, d, y0, H, opt = {}) {
    const mat = opt.mat || M.tapial;
    box(mat, x - w / 2, x + w / 2, y0, y0 + H, z - d / 2, z + d / 2);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * (w / 2 - 0.35), z + j * (d / 2 - 0.35)]);
    if (opt.roof) roof(x - w / 2 - 0.5, x + w / 2 + 0.5, z - d / 2 - 0.5, z + d / 2 + 0.5, y0 + H, opt.roof);
    else for (let i = 0; i < 4; i++) merlons(mat, ...c[i], ...c[(i + 1) % 4], y0 + H);
    // ventanas
    for (let k = 0; k < (opt.windows ?? 2); k++) {
      const wy = y0 + H - 3 - k * 4.5;
      for (const [px, pz, ry] of [[x, z - d / 2 - 0.03, Math.PI], [x, z + d / 2 + 0.03, 0], [x - w / 2 - 0.03, z, -Math.PI / 2], [x + w / 2 + 0.03, z, Math.PI / 2]])
        add(archPanel(1.1, 1.3), M.dark, px, wy, pz, ry);
    }
    footprints.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, '#a5603c']);
  }
  function archPanel(w, h, kind = 'horseshoe') {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); archPath(s, 0, w, 0, h, kind); s.closePath();
    return new THREE.ShapeGeometry(s);
  }

  // Columna nazarí de mármol
  const capGeo = new THREE.CylinderGeometry(0.3, 0.14, 0.45, 4).rotateY(Math.PI / 4);
  function column(x, y, z, h) {
    cyl(M.marble, x, y, z, 0.2, 0.2, 0.14, 8);
    cyl(M.marble, x, y + 0.14, z, 0.11, 0.095, h - 0.6, 8);
    cyl(M.marble, x, y + h - 0.6, z, 0.14, 0.14, 0.1, 8);
    add(capGeo, M.stucco, x, y + h - 0.28, z);
  }

  // Arcada: columnas + paño de yesería calada. n vanos entre (x1,z1) y (x2,z2)
  function arcade(x1, z1, x2, z2, y0, n, colH, topH, opt = {}) {
    const L = Math.hypot(x2 - x1, z2 - z1), bay = L / n;
    const doors = [];
    for (let i = 0; i < n; i++) {
      const big = opt.center && i === Math.floor(n / 2);
      doors.push({ at: (i + 0.5) * bay, w: bay - 0.32, h: big ? 0.55 : 0.05, kind: 'lobed' });
    }
    wall(M.stucco, x1, z1, x2, z2, y0 + colH, topH, 0.32, doors);
    for (let i = 0; i <= n; i++) column(x1 + (x2 - x1) * i / n, y0, z1 + (z2 - z1) * i / n, colH);
  }

  function floor(mat, x0, x1, z0, z1, y = 0.04) {
    add(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), mat, (x0 + x1) / 2, y, (z0 + z1) / 2);
  }
  function ceiling(mat, x0, x1, z0, z1, y) { box(mat, x0, x1, y, y + 0.3, z0, z1); }

  function water(x0, x1, z0, z1, y) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    const shader = {
      name: 'water',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color; uniform float time; varying vec4 vUv; varying vec3 vW;
        void main(){ vec4 uv=vUv;
          uv.x += (sin(vW.z*2.7+time*1.3)+sin(vW.x*4.1-time))*0.0016*uv.w;
          uv.y += sin(vW.x*2.3+vW.z*1.7+time*.9)*0.0022*uv.w;
          vec3 r = texture2DProj(tDiffuse, uv).rgb;
          vec3 V = normalize(cameraPosition-vW);
          float f = 0.3+0.65*pow(1.-clamp(V.y,0.,1.),3.);
          gl_FragColor = vec4(mix(color, r, f),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    };
    const r = new Reflector(g, { textureWidth: 768, textureHeight: 768, color: 0x17433c, shader, clipBias: 0.003 });
    r.rotation.x = -Math.PI / 2;
    r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    r.userData.water = true;
    scene.add(r); waters.push(r);
    // bordillo
    const b = 0.3;
    box(M.marble, x0 - b, x1 + b, y - 0.1, y + 0.08, z0 - b, z0);
    box(M.marble, x0 - b, x1 + b, y - 0.1, y + 0.08, z1, z1 + b);
    box(M.marble, x0 - b, x0, y - 0.1, y + 0.08, z0, z1);
    box(M.marble, x1, x1 + b, y - 0.1, y + 0.08, z0, z1);
    footprints.push([x0, x1, z0, z1, '#3f8f8a']);
  }

  // Cúpula estrellada de mocárabes (8 puntas) con linterna
  const mocGeo = new THREE.ConeGeometry(0.34, 0.6, 4).rotateX(Math.PI);
  function muqarnas(cx, y, cz, R) {
    const star = (a, r) => r * (1 - 0.24 * Math.abs(Math.sin(a * 4)));
    for (let ring = 0; ring < 8; ring++) {
      const rr = R * (1 - ring / 9), n = Math.max(8, Math.round(rr * 2 * Math.PI / 0.46));
      for (let i = 0; i < n; i++) {
        const a = (i + (ring % 2) * 0.5) / n * Math.PI * 2, r = star(a, rr);
        add(mocGeo, ring % 3 === 1 ? M.stuccoBlue : ring % 3 === 2 ? M.stuccoRed : M.stucco,
          cx + Math.cos(a) * r, y + ring * 0.42 + (i % 2) * 0.12, cz + Math.sin(a) * r, a);
      }
    }
    add(new THREE.ConeGeometry(R * 1.02, 4, 16, 1, true), M.stuccoIn, cx, y + 2.2, cz);
    add(new THREE.CircleGeometry(0.9, 8).rotateX(Math.PI / 2), M.glow, cx, y + 3.3, cz);
  }
  function lamp(x, y, z, i = 40) {
    const l = new THREE.PointLight(0xffc27a, i, 26, 1.6); l.position.set(x, y, z); scene.add(l); lamps.push(l);
  }
  // zócalo de alicatado adosado a una cara interior
  function dado(x1, z1, x2, z2, doors = [], h = 1.3) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
    let s = 0;
    for (const d of [...doors, { at: L, w: 0 }].sort((a, b) => a.at - b.at)) {
      const e = d.at - d.w / 2;
      if (e - s > 0.1) {
        const m = (s + e) / 2;
        add(new THREE.BoxGeometry(e - s, h, 0.08), M.zellige, x1 + ux * m, h / 2, z1 + uz * m, -Math.atan2(uz, ux));
      }
      s = d.at + d.w / 2;
    }
  }
  // Sala cerrada: muros, zócalo interior, techo, suelo
  function room(x0, x1, z0, z1, H, sides, o = {}) {
    const t = o.t ?? 0.8;
    const def = { n: [x0, z0, x1, z0], s: [x0, z1, x1, z1], w: [x0, z0, x0, z1], e: [x1, z0, x1, z1] };
    for (const k of 'nswe') {
      const sd = sides[k]; if (sd === null) continue;
      const [a, b, c, d] = def[k], doors = sd?.doors || [], wins = sd?.windows || [];
      wall(M.plaster, a, b, c, d, 0, H, t, doors, wins);
      const ox = k === 'w' ? t / 2 : k === 'e' ? -t / 2 : 0, oz = k === 'n' ? t / 2 : k === 's' ? -t / 2 : 0;
      dado(a + ox, b + oz, c + ox, d + oz, [...doors, ...wins.filter(w => w.y < 1.3)]);
      // friso de yesería
      const base = o.full ? 1.3 : H * 0.56;
      wall(M.stucco, a + ox, b + oz, c + ox, d + oz, base, H * 0.92 - base, 0.06,
        o.full ? doors.map(q => ({ ...q, h: q.h - base })) : [],
        wins.filter(q => q.y + q.h + q.w / 2 > base).map(q => ({ ...q, y: Math.max(q.y - base, 0.02), h: q.y < base ? q.h - (base - q.y) : q.h })));
      if (o.full) for (const y of [3.9, H * 0.56]) wall(M.stuccoRed, a + ox * 1.12, b + oz * 1.12, c + ox * 1.12, d + oz * 1.12, y, 0.45, 0.05,
        [], wins.filter(q => q.y < y + 0.45 && q.y + q.h + q.w / 2 > y).map(q => ({ at: q.at, w: q.w, y: 0.01, h: 0.01, kind: 'flat' })));
    }
    floor(M.floor, x0, x1, z0, z1, 0.05);
    if (o.ceil !== false) ceiling(M.wood, x0, x1, z0, z1, H - 0.3);
    if (o.roof !== 0) roof(x0 - 0.8, x1 + 0.8, z0 - 0.8, z1 + 0.8, H + 0.05, o.roof ?? 2.2);
    footprints.push([x0, x1, z0, z1, '#d9b98c']);
  }

  // =========================================================
  //  MURALLAS Y PUERTA DE LA JUSTICIA
  // =========================================================
  const ramparts = [
    [-172, -32, -90, -38], [-90, -38, -52, -52], [-52, -52, -22, -72], [-22, -72, -16, -71], [6, -71.5, 40, -74], [40, -74, 95, -66],
    [95, -66, 128, -58], [128, -58, 128, 40], [128, 40, 70, 66], [70, 66, -47, 66], [-63, 66, -100, 40],
    [-100, 40, -172, 32], [-172, 32, -172, -32],
  ];
  for (const [a, b, c, d] of ramparts) {
    const doors = (a === 128 && c === 128) ? [{ at: 16, w: 5, h: 3.5, kind: 'horseshoe' }] : [];
    wall(M.tapial, a, b, c, d, -14, 20.5, 1.6, doors.map(o => ({ ...o, h: o.h + 14 })));
    merlons(M.tapial, a, b, c, d, 6.5);
  }
  for (const [x, z, w, h] of [[-90, -38, 9, 11], [-52, -52, 8, 10], [40, -74, 9, 12], [95, -66, 8, 10], [128, -58, 10, 11], [128, 40, 9, 10], [70, 66, 10, 11], [20, 67, 7, 9], [-100, 40, 9, 10]])
    tower(x, z, w, w, -16, 16 + h, { windows: 1 });

  // Puerta de la Justicia: torre con paso abierto
  {
    const y0 = -6, H = 25;
    wall(M.tapial, -63, 74, -47, 74, y0, H, 1, [{ at: 8, w: 6, h: 6.2 - y0 - 5, kind: 'horseshoe' }]);
    wall(M.tapial, -63, 58, -47, 58, y0, H, 1, [{ at: 8, w: 4, h: 9.4 - 5, kind: 'horseshoe' }]);
    wall(M.brick, -61, 74.55, -49, 74.55, -5, 12, 0.25, [{ at: 6, w: 6, h: 5.2, kind: 'horseshoe' }]);
    wall(M.brick, -58.5, 68, -51.5, 68, -5, 8, 0.5, [{ at: 3.5, w: 3.6, h: 3.4, kind: 'horseshoe' }]);
    box(M.tapial, -63, -57, y0, y0 + H, 59, 73.4); box(M.tapial, -53, -47, y0, y0 + H, 59, 73.4);
    box(M.tapial, -63, -47, 7.5, y0 + H, 58.5, 73.5);
    for (const [a, b, c, d] of [[-63, 58, -47, 58], [-47, 58, -47, 74], [-47, 74, -63, 74], [-63, 74, -63, 58]]) merlons(M.tapial, a, b, c, d, y0 + H);
    // mano y llave simbólicas
    add(new THREE.CircleGeometry(0.55, 5), M.dark, -55, 4.9, 74.72);
    box(M.marble, -55.9, -54.1, 3.05, 3.3, 74.6, 74.75);
    footprints.push([-63, -47, 58, 74, '#a5603c']);
  }
  // Puerta del Vino
  wall(M.tapial, -50, 12, -50, 24, -1, 10, 3, [{ at: 6, w: 3.6, h: 4.2, kind: 'horseshoe' }]);
  roof(-52.2, -47.8, 11.5, 24.5, 9, 1.8);
  footprints.push([-51.5, -48.5, 12, 24, '#a5603c']);

  // =========================================================
  //  ALCAZABA
  // =========================================================
  floor(M.gravel, -170, -90, -31, 31, 0.03);
  wall(M.tapial, -90, -38, -90, 40, -2, 11, 2.4, [{ at: 46, w: 4.4, h: 5, kind: 'horseshoe' }]);
  merlons(M.tapial, -90, -38, -90, 40, 9, 1.8);
  tower(-92, -22, 12, 12, -2, 24, {});              // Homenaje
  tower(-92, 27, 12, 12, -2, 22, {});               // Quebrada
  tower(-165, 0, 15, 16, -14, 40, { windows: 3 });  // Vela
  tower(-138, -30, 9, 9, -10, 22); tower(-118, 34, 9, 9, -10, 21); tower(-150, 30, 8, 8, -10, 20);
  // espadaña con campana
  for (const z of [-4.6, -2.4]) box(M.plaster, -171.4, -170.6, 26, 30, z - 0.3, z + 0.3);
  box(M.plaster, -171.4, -170.6, 30, 30.6, -5.2, -1.8);
  cyl(M.bronze, -171, 27.6, -3.5, 0.75, 0.3, 1.3, 12);
  // bandera
  cyl(M.dark, -160, 26, 5, 0.08, 0.06, 7, 6);
  box(M.flag, -160, -157, 31, 33, 4.98, 5.02);
  // barrio castrense: cimientos
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const x = -148 + i * 11, z = j ? 14 : -10;
    const zz = j ? [8, 22] : [-24, -6];
    wall(M.brick, x, zz[0], x + 8, zz[0], 0, 0.9, 0.5); wall(M.brick, x, zz[1], x + 8, zz[1], 0, 0.9, 0.5, [{ at: 4, w: 1.6, h: 0.9, kind: 'flat' }]);
    wall(M.brick, x, zz[0], x, zz[1], 0, 0.9, 0.5); wall(M.brick, x + 8, zz[0], x + 8, zz[1], 0, 0.9, 0.5);
    footprints.push([x, x + 8, zz[0], zz[1], '#8d6b50']);
  }
  footprints.push([-90.8, -89.2, -38, 40, '#a5603c']);

  // Aljibes
  floor(M.gravel, -88, -44, -30, 55, 0.035);
  cyl(M.marble, -70, 0, -8, 1.4, 1.4, 1, 8); cyl(M.dark, -70, 1, -8, 1.05, 1.05, 0.03, 8);

  // =========================================================
  //  PALACIO DE CARLOS V
  // =========================================================
  {
    const x0 = -41.5, x1 = 21.5, z0 = -3.5, z1 = 59.5, cx = -10, cz = 28, H = 17.4;
    const sides = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];
    for (const [a, b, c, d] of sides) {
      const wins = [];
      for (let i = 0; i < 9; i++) {
        const at = 4 + i * 6.875;
        if (i !== 4) wins.push({ at, w: 1.8, y: 2, h: 2, kind: 'flat' });
        wins.push({ at, w: 2, y: 10, h: 3, kind: 'flat' });
      }
      wall(M.stone, a, b, c, d, 0, H, 1.2, [{ at: 31.5, w: 4.2, h: 5, kind: 'round' }], wins);
      const nx = b === d ? 0 : Math.sign(a - cx) * 0.7, nz = b === d ? Math.sign(b - cz) * 0.7 : 0;
      for (const y of [8.3, H]) wall(M.stoneL, a + nx, b + nz, c + nx, d + nz, y, 0.6, 0.5);
      for (const w of wins) { // fondo oscuro de ventanas
        const L = 63, u = w.at / L;
        add(new THREE.PlaneGeometry(w.w, w.h), M.glass, a + (c - a) * u - nx * 0.45, w.y + w.h / 2, b + (d - b) * u - nz * 0.45, Math.atan2(nx, nz));
      }
      // pilastras
      for (let i = 0; i <= 9; i++) {
        const u = Math.min(0.995, Math.max(0.005, (0.56 + i * 6.875) / 63));
        add(new THREE.BoxGeometry(0.8, 8, 0.4), M.stoneL, a + (c - a) * u + nx, 12.9, b + (d - b) * u + nz, Math.atan2(nx, nz));
      }
    }
    // patio circular: 32 columnas en dos plantas
    const N = 32, R = 16, RO = 21;
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N * Math.PI * 2, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
      cyl(M.pudding, x, 0, z, 0.38, 0.32, 5.6, 10); box(M.stoneL, x - 0.45, x + 0.45, 5.6, 6, z - 0.45, z + 0.45);
      cyl(M.stoneL, x, 7.6, z, 0.3, 0.25, 4.6, 10); box(M.stoneL, x - 0.35, x + 0.35, 12.2, 12.5, z - 0.35, z + 0.35);
    }
    const ring = (mat, r0, r1, y0, y1) => {
      const s = new THREE.Shape().absarc(0, 0, r1, 0, Math.PI * 2);
      s.holes.push(new THREE.Path().absarc(0, 0, r0, 0, Math.PI * 2, true));
      add(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 64 }).rotateX(-Math.PI / 2), mat, cx, y0, cz);
    };
    ring(M.stoneL, R - 0.5, RO, 6, 7.6);
    ring(M.stoneL, R - 0.4, RO, 12.5, 13.8);
    ring(M.roof, R - 0.6, RO + 0.6, 13.8, 14.1);
    // muro interior de la galería, con vanos hacia las puertas
    for (let i = 0; i < 32; i++) {
      const a0 = i / 32 * Math.PI * 2, a1 = (i + 1) / 32 * Math.PI * 2;
      const open = i % 8 === 0 || i % 8 === 7;
      const p = a => [cx + Math.cos(a) * RO, cz + Math.sin(a) * RO];
      wall(M.stoneL, ...p(a0), ...p(a1), open ? 6 : 0, open ? 7.8 : 13.8, 0.4);
    }
    // cubierta entre galería circular y fachada
    const s = new THREE.Shape([[-31.5, -31.5], [31.5, -31.5], [31.5, 31.5], [-31.5, 31.5]].map(p => new THREE.Vector2(...p)));
    s.holes.push(new THREE.Path().absarc(0, 0, RO, 0, Math.PI * 2, true));
    add(new THREE.ShapeGeometry(s, 48).rotateX(-Math.PI / 2), M.roof, cx, H - 0.2, cz);
    floor(M.floor, x0, x1, z0, z1, 0.06);
    footprints.push([x0, x1, z0, z1, '#cdb894'], ['ring', cx, cz, R]);
  }

  // =========================================================
  //  MEXUAR Y CUARTO DORADO
  // =========================================================
  floor(M.floor, -50, -20, -34, -4, 0.045);
  wall(M.plaster, -40, -32, -40, -12, 0, 8, 0.8, [{ at: 10, w: 2.6, h: 3, kind: 'horseshoe' }]);
  wall(M.plaster, -40, -32, -20, -32, 0, 9, 0.8, [], [{ at: 5, w: 1.2, y: 5, h: 1.2 }, { at: 10, w: 1.2, y: 5, h: 1.2 }, { at: 15, w: 1.2, y: 5, h: 1.2 }]);
  // fachada de Comares
  wall(M.stucco, -40, -12, -20, -12, 0, 10, 0.8, [], [{ at: 7, w: 1.2, y: 5.4, h: 1.4, kind: 'lobed' }, { at: 13, w: 1.2, y: 5.4, h: 1.4, kind: 'lobed' }]);
  for (const x of [-34, -26]) { add(new THREE.PlaneGeometry(2.4, 3.8), M.woodDoor, x, 1.9, -12.42, Math.PI); }
  dado(-40, -12.44, -20, -12.44, [{ at: 6, w: 2.4 }, { at: 14, w: 2.4 }]);
  for (const x of [-34, -26]) {
    wall(M.stuccoBlue, x - 1.9, -12.47, x + 1.9, -12.47, 0, 4.9, 0.06, [{ at: 1.9, w: 2.4, h: 3.8, kind: 'flat' }]);
    box(M.marble, x - 2.1, x + 2.1, 4.9, 5.15, -12.6, -12.4);
  }
  for (const [y, h, m] of [[5.0, 0.4, M.stuccoRed], [7.9, 0.45, M.stuccoBlue], [9.2, 0.5, M.stuccoRed]]) box(m, -39.6, -20.4, y, y + h, -12.48, -12.4);
  for (const x of [-37, -30, -23]) add(archPanel(1, 1, 'lobed'), M.wood, x, 6.1, -12.45, Math.PI);
  for (let x = -40.6; x < -19; x += 0.9) box(M.wood, x, x + 0.3, 9.35, 9.7, -14.1, -12.4);
  box(M.wood, -41, -19, 9.7, 10.2, -14.2, -11.4); roof(-41, -19, -14.4, -11.2, 10.2, 1.2);
  arcade(-36, -30, -24, -30, 0, 3, 3.6, 2.6);
  box(M.wood, -36.4, -23.6, 6.2, 6.5, -32, -29.8);
  cyl(M.marble, -30, 0, -20, 0.9, 1.1, 0.3, 16);
  room(-52, -41, -32, -6, 6, { e: null, s: {}, n: {}, w: {} }, { roof: 2 });
  footprints.push([-40, -20, -32, -12, '#efd9b0']);

  // =========================================================
  //  PATIO DE LOS ARRAYANES + TORRE DE COMARES
  // =========================================================
  floor(M.floor, -20, 7, -52, -12, 0.05);
  // pabellones laterales (oeste y este) con puerta a los patios vecinos
  wall(M.plaster, -19, -52, -19, -12, 0, 7.5, 1, [{ at: 30, w: 3, h: 3.2 }],
    [8, 16, 23, 36].map(at => ({ at, w: 1.3, y: 4.4, h: 1 })));
  wall(M.plaster, 8, -52, 8, -32, 0, 7.5, 1, [], [6, 14].map(at => ({ at, w: 1.3, y: 4.4, h: 1 })));
  wall(M.plaster, 8, -32, 8, -12, 0, 7.5, 1, [{ at: 10, w: 3, h: 3.2 }]);
  dado(-18.45, -52, -18.45, -12, [{ at: 30, w: 3 }]); dado(7.45, -52, 7.45, -12, [{ at: 30, w: 3 }]);
  for (const x of [-20.6, 9.6]) roof(x - 2, x + 2, -52, -12, 7.5, 1.3);
  // pórticos norte y sur
  arcade(-18.5, -47, 7.5, -47, 0, 7, 3.8, 2.8, { center: true });
  arcade(-18.5, -15.8, 7.5, -15.8, 0, 7, 3.8, 2.8, { center: true });
  box(M.wood, -18.5, 7.5, 6.6, 6.9, -51.5, -46.8); roof(-19.5, 8.5, -52, -46.2, 6.9, 1.4);
  box(M.wood, -18.5, 7.5, 6.6, 6.9, -16, -12); roof(-19.5, 8.5, -16.8, -11, 6.9, 1.4);
  // galería alta del lado sur (contra Carlos V)
  wall(M.plaster, -19, -11.6, 7.5, -11.6, 0, 12, 0.6, [], [3, 7, 11, 15, 19, 23].map(at => ({ at, w: 1.6, y: 8.4, h: 1.6 })));
  water(-9, -2, -43, -20, 0.14);
  for (const z of [-44.3, -18.7]) { cyl(M.marble, -5.5, 0.05, z, 0.9, 0.9, 0.18, 16); jets.push([-5.5, 0.25, z, 0.5]); }
  // setos de arrayán
  for (const x of [-11.4, 0.4]) { box(M.hedge, x - 0.9, x + 0.9, 0, 0.95, -43, -20); footprints.push([x - 0.9, x + 0.9, -43, -20, '#4a6a35']); }

  // Salón de Embajadores dentro de la torre de Comares
  {
    const x0 = -15, x1 = 5, z0 = -70, z1 = -52, H = 17;
    const hi = [3, 6.5, 10, 13.5, 17].map(at => ({ at, w: 1.3, y: 11, h: 1.6, kind: 'lobed' }));
    room(x0, x1, z0, z1, H, {
      n: { windows: [{ at: 4.5, w: 2.4, y: 0.9, h: 2.2, kind: 'lobed' }, { at: 10, w: 3, y: 0.9, h: 2.8, kind: 'lobed' }, { at: 15.5, w: 2.4, y: 0.9, h: 2.2, kind: 'lobed' }, ...hi] },
      s: { doors: [{ at: 10, w: 3.4, h: 3.6, kind: 'lobed' }] },
      w: { windows: [{ at: 9, w: 2.4, y: 0.9, h: 2.4, kind: 'lobed' }, ...hi.slice(0, 4)] },
      e: { windows: [{ at: 9, w: 2.4, y: 0.9, h: 2.4, kind: 'lobed' }, ...hi.slice(0, 4)] },
    }, { t: 1.6, roof: 0, full: true });
    // artesonado en siete cielos
    for (let i = 1; i < 7; i++) {
      const k = i * 1.15, y = H - 2.6 + i * 0.32;
      for (const [a, b, c, d] of [[x0 + k, z0 + k, x1 - k, z0 + k], [x1 - k, z0 + k, x1 - k, z1 - k], [x1 - k, z1 - k, x0 + k, z1 - k], [x0 + k, z1 - k, x0 + k, z0 + k]])
        wall(i % 2 ? M.wood : M.woodDoor, a, b, c, d, y, 0.35, 0.3);
    }
    tower(-5, -61, 22, 20, H, 8, { windows: 0 });
    for (const x of [-16.6, 6.6]) box(M.tapial, x - 0.7, x + 0.7, -34, H, -71.6, -50.6);
    wall(M.tapial, -16, -71.5, 6, -71.5, -34, 34, 1);
    lamp(-5, 6, -59, 60);
  }

  // =========================================================
  //  PATIO DE LOS LEONES
  // =========================================================
  floor(M.marbleFloor, 16, 46, -32, -12, 0.06);
  floor(M.floor, 9, 16, -32, -12, 0.05);
  // muros perimetrales
  wall(M.plaster, 16, -32, 16, -12, 0, 8, 0.6, [{ at: 10, w: 3, h: 3.2, kind: 'lobed' }]);
  wall(M.plaster, 46, -32, 46, -12, 0, 8, 0.6);
  wall(M.plaster, 16, -12, 46, -12, 0, 8, 0.6, [{ at: 15, w: 3, h: 3.2, kind: 'lobed' }]);
  wall(M.plaster, 16, -32, 46, -32, 0, 8, 0.6, [{ at: 15, w: 3, h: 3.2, kind: 'lobed' }]);
  dado(16.35, -32, 16.35, -12, [{ at: 10, w: 3 }]); dado(45.65, -32, 45.65, -12);
  dado(16, -12.35, 46, -12.35, [{ at: 15, w: 3 }]); dado(16, -31.65, 46, -31.65, [{ at: 15, w: 3 }]);
  // galería de columnas
  arcade(19, -29, 43, -29, 0, 11, 3.3, 2.3, { center: true });
  arcade(19, -15, 43, -15, 0, 11, 3.3, 2.3, { center: true });
  arcade(19, -29, 19, -15, 0, 7, 3.3, 2.3, { center: true });
  arcade(43, -29, 43, -15, 0, 7, 3.3, 2.3, { center: true });
  for (const [a, b, c, d] of [[16, 46, -32, -28.8], [16, 46, -15.2, -12], [16, 19.2, -28.8, -15.2], [42.8, 46, -28.8, -15.2]]) {
    box(M.wood, a, b, 5.6, 5.85, c, d); roof(a - 0.4, b + 0.4, c - 0.4, d + 0.4, 5.9, 1.3);
  }
  // templetes salientes
  for (const [px, dir] of [[19, 1], [43, -1]]) {
    const a = px, b = px + dir * 4.2;
    arcade(a, -24.6, b, -24.6, 0, 3, 3.3, 2.3); arcade(a, -19.4, b, -19.4, 0, 3, 3.3, 2.3);
    arcade(b, -24.6, b, -19.4, 0, 3, 3.3, 2.3, { center: true });
    roof(Math.min(a, b) - 0.5, Math.max(a, b) + 0.5, -25.3, -18.7, 5.6, 2);
  }
  // Fuente de los Leones
  {
    const cx = 31, cz = -22;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), ry = -a;
      const part = (geo, r, y, side = 0) => add(geo, M.lion, cx + c * r - s * side, y, cz + s * r + c * side, ry);
      part(new THREE.SphereGeometry(0.3, 10, 8).scale(1.5, 0.95, 0.9), 1.85, 0.72);
      part(new THREE.SphereGeometry(0.29, 10, 8), 2.25, 1.02);
      part(new THREE.BoxGeometry(0.22, 0.17, 0.24), 2.51, 0.95);
      for (const sd of [-0.14, 0.14]) {
        part(new THREE.CylinderGeometry(0.075, 0.09, 0.6, 6), 2.18, 0.3, sd);
        part(new THREE.CylinderGeometry(0.11, 0.1, 0.6, 6), 1.55, 0.3, sd);
        part(new THREE.ConeGeometry(0.07, 0.14, 5), 2.2, 1.3, sd);
      }
      jets.push([cx + c * 2.62, 0.95, cz + s * 2.62, 0.25, c, s]);
    }
    cyl(M.marble, cx, 0.95, cz, 1.55, 1.9, 0.5, 12);
    cyl(M.marble, cx, 0.06, cz, 0.55, 0.45, 0.9, 12);
    cyl(M.water, cx, 1.45, cz, 1.75, 1.75, 0.04, 24);
    cyl(M.marble, cx, 1.45, cz, 0.22, 0.18, 0.55, 10);
    cyl(M.marble, cx, 2, cz, 0.35, 0.6, 0.18, 12);
    jets.push([cx, 2.2, cz, 0.9]);
    // canales en cruz
    for (const [a, b, c, d] of [[19.5, 28.4, -22.12, -21.88], [33.6, 42.5, -22.12, -21.88], [30.88, 31.12, -28.5, -24.6], [30.88, 31.12, -19.4, -15.5]])
      box(M.water, a, b, 0.05, 0.075, c, d);
  }
  footprints.push([19, 43, -29, -15, '#f3e2bd'], [29.5, 32.5, -23.5, -20.5, '#888888']);

  // Sala de los Abencerrajes
  room(24, 38, -12, -1, 9, { n: null, s: { windows: [{ at: 7, w: 1.6, y: 4.5, h: 1, kind: 'lobed' }] }, w: {}, e: {} }, { ceil: false, roof: 0, full: true });
  muqarnas(31, 7.4, -6.5, 4.6);
  cyl(M.marble, 31, 0.05, -8.2, 1.1, 1.1, 0.14, 12); cyl(M.water, 31, 0.19, -8.2, 0.9, 0.9, 0.01, 12);
  lamp(31, 5.5, -6.5);
  for (const [a, b, c, d] of [[23.6, 26, -12, -.6], [36, 38.4, -12, -.6], [26, 36, -12, -10.8], [26, 36, -2.2, -.6]]) box(M.plaster, a, b, 9, 11.6, c, d);
  roof(23, 39, -12.8, 0, 11.6, 2.4);

  // Sala de las Dos Hermanas
  room(24, 38, -44, -32, 9.5, {
    s: null, w: {}, e: { doors: [{ at: 8, w: 3, h: 3.2, kind: 'lobed' }] },
    n: { windows: [{ at: 7, w: 3, y: 0.9, h: 2.4, kind: 'lobed' }, { at: 3, w: 1.3, y: 5, h: 1.2 }, { at: 11, w: 1.3, y: 5, h: 1.2 }] },
  }, { ceil: false, roof: 0, full: true });
  muqarnas(31, 7.9, -38, 5);
  for (const x of [28, 34]) box(M.marble, x - 1.6, x + 1.6, 0.05, 0.08, -41, -35.5);
  lamp(31, 6, -37.5);
  for (const [a, b, c, d] of [[23.6, 25.6, -44.4, -32], [36.4, 38.4, -44.4, -32], [25.6, 36.4, -44.4, -43], [25.6, 36.4, -33, -32]]) box(M.plaster, a, b, 9.5, 12, c, d);
  roof(23, 39, -45, -31.4, 12, 2.6);

  // =========================================================
  //  PARTAL
  // =========================================================
  floor(M.gravel, 50, 96, -58, -14, 0.035);
  water(63, 81, -46.5, -34, 0.16);
  arcade(64, -50, 80, -50, 0.02, 5, 3.6, 2.6, { center: true });
  wall(M.stucco, 64, -56, 80, -56, 0, 6.2, 0.6, [], [3, 8, 13].map(at => ({ at, w: 1.8, y: 1.2, h: 2.2, kind: 'lobed' })));
  for (const x of [64, 80]) wall(M.plaster, x, -56, x, -50, 0, 6.2, 0.4, [{ at: 3, w: 2, h: 2.8, kind: 'horseshoe' }]);
  floor(M.floor, 64, 80, -56, -50, 0.06);
  box(M.wood, 63.8, 80.2, 6.2, 6.45, -56.4, -49.6); roof(63, 81, -57, -49, 6.45, 1.8);
  tower(59.5, -54, 9, 9, -16, 27, { roof: 2.2, mat: M.plaster });
  for (const [a, b, c, d] of [[50, 56, -48, -40], [50, 56, -28, -18], [84, 93, -48, -36]]) for (let i = 0; i < 4; i++)
    box(M.hedge, a, b, 0, 0.8, c + (d - c) * i / 4, c + (d - c) * i / 4 + 1.2);
  footprints.push([64, 80, -56, -50, '#e8d3a8']);

  // =========================================================
  //  GENERALIFE
  // =========================================================
  {
    const y = 8, X0 = 190, X1 = 242, Z0 = -68, Z1 = -54;
    floor(M.floor, X0, X1, Z0, Z1, y + 0.05);
    floor(M.gravel, 178, 252, -92, -34, y + 0.02);
    wall(M.plaster, X0, Z0 - 0.5, X1, Z0 - 0.5, y - 3, 8, 0.8, [], Array.from({ length: 10 }, (_, i) => ({ at: 6 + i * 4.4, w: 1.4, y: 4.4, h: 1.2 })));
    wall(M.plaster, X0, Z1 + 0.5, X1, Z1 + 0.5, y - 3, 6.2, 0.8, [], Array.from({ length: 12 }, (_, i) => ({ at: 4 + i * 4, w: 2.2, y: 3.8, h: 1.2 })));
    roof(X0, X1, Z0 - 3, Z0, y + 5, 1.4);
    for (const x of [X0, X1]) {
      const d = x === X0 ? -1 : 1;
      wall(M.plaster, x, Z0, x, Z1, y, 9, 0.7, [{ at: 7, w: 2.8, h: 3, kind: 'lobed' }], [3, 7, 11].map(at => ({ at, w: 1.2, y: 6, h: 1.2 })));
      arcade(x - d * 3, Z0, x - d * 3, Z1, y, 5, 3.4, 2.4, { center: true });
      box(M.wood, Math.min(x, x - d * 3.2), Math.max(x, x - d * 3.2), y + 5.8, y + 6.1, Z0, Z1);
      roof(Math.min(x - d * 4, x + d), Math.max(x - d * 4, x + d), Z0 - 1, Z1 + 1, y + 9, 2);
      box(M.plaster, Math.min(x, x - d * 3.2), Math.max(x, x - d * 3.2), y + 6, y + 9, Z0, Z0 + 0.3);
    }
    water(196, 236, -62, -60, y + 0.14);
    for (let x = 198; x <= 234; x += 3) for (const [z, s] of [[-62.3, 1], [-59.7, -1]]) jets.push([x, y + 0.2, z, 0.8, 0, s]);
    for (let x = 197; x < 236; x += 2.6) for (const z of [-65.6, -56.6]) {
      box(M.hedge, x - 0.9, x + 0.9, y, y + 0.6, z - 0.7, z + 0.7);
      for (let k = 0; k < 4; k++) add(new THREE.IcosahedronGeometry(0.17, 0), [M.flower1, M.flower2, M.flower3][k % 3], x + (rnd() - 0.5) * 1.4, y + 0.7, z + (rnd() - 0.5));
    }
    footprints.push([X0, X1, Z0 - 3, Z0, '#e8d3a8'], [X0, X1, Z1, Z1 + 1, '#e8d3a8'], [X1 - 1, X1 + 1, Z0, Z1, '#e8d3a8']);
  }

  // Iglesia de Santa María y parador (volúmenes de contexto)
  for (const [a, b, c, d, h] of [[34, 56, 14, 30, 9], [66, 100, 20, 46, 7], [84, 112, -8, 8, 6]]) {
    box(M.plaster, a, b, 0, h, c, d); roof(a - 0.6, b + 0.6, c - 0.6, d + 0.6, h, 2.6);
    for (let x = a + 3; x < b - 2; x += 4) for (const [z, ry] of [[c - 0.03, Math.PI], [d + 0.03, 0]]) add(archPanel(1, 1.2), M.dark, x, 2.5, z, ry);
    footprints.push([a, b, c, d, '#bfa583']);
  }
  tower(58, 22, 6, 6, 0, 17, { roof: 2.5, mat: M.brick });

  // ---------- fusión de geometría con UV proyectadas ----------
  const solids = [];
  for (const [mat, list] of buckets) {
    for (const g of list) {
      g.computeBoundingBox();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
    }
    const g = mergeGeometries(list, false);
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), s = mat.userData.tile || 2;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay > 0.85) { u = p.getX(i); v = p.getZ(i); }
      else { u = ax > az ? p.getZ(i) : p.getX(i); v = p.getY(i); }
      uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = !mat.userData.noCast; mesh.receiveShadow = true;
    scene.add(mesh);
    if (!mat.userData.soft) solids.push(mesh);
  }

  buildLandscape(scene, M);
  return { materials: M, footprints, waters, jets, lamps, solids };
}

function buildLandscape(scene, M) {
  // terreno
  const g = new THREE.PlaneGeometry(1100, 900, 275, 225).rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, groundH(x, z) - 0.03);
    const inside = x > -172 && x < 128 && z > -72 && z < 66;
    c.set(inside ? '#8d8456' : '#66693c');
    if (z < -185) c.set('#8f8560');
    c.offsetHSL(0, 0, (rnd() - 0.5) * 0.07);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  function scatter(geo, mat, list, colors) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => {
      q.setFromEuler(e.set(0, o.ry || 0, 0));
      m.compose(V(o.x, o.y, o.z), q, V(o.sx, o.sy, o.sz)); im.setMatrixAt(i, m);
      if (colors) im.setColorAt(i, c.set(colors[Math.floor(rnd() * colors.length)]));
    });
    im.castShadow = im.receiveShadow = true; scene.add(im);
  }
  // cipreses
  const cyp = [];
  const tree = (x, z, s = 1) => { const h = (7 + rnd() * 4) * s; cyp.push({ x, y: groundH(x, z) + h / 2, z, sx: 1 + rnd() * 0.3, sy: h / 2, sz: 1 + rnd() * 0.3 }); };
  for (let x = 92; x <= 172; x += 5) { tree(x, -22 - (x - 92) * 0.34, 0.9); tree(x, -38 - (x - 92) * 0.38, 0.9); }
  for (let x = 190; x <= 244; x += 4.5) { tree(x, -76); tree(x + 2, -47, 0.8); }
  for (let z = -24; z <= 24; z += 8) tree(-86, z - 4 > -2 && z - 4 < 16 ? -26 : z, 0.8);
  for (const [x, z] of [[-78, 44], [-72, 50], [-46, -40], [-40, -46], [48, -8], [52, 4], [44, -56], [-68, 92], [-44, 88], [-42, 80]]) tree(x, z);
  scatter(new THREE.SphereGeometry(0.85, 8, 10), new THREE.MeshLambertMaterial({ color: '#27431f' }), cyp);
  // bosque de la Alhambra y laderas
  const leaves = [];
  for (let i = 0; i < 5200; i++) {
    const x = -330 + rnd() * 720, z = -170 + rnd() * 350;
    const fortress = x > -182 && x < 136 && z > -82 && z < 76;
    const gen = x > 170 && x < 258 && z > -96 && z < -30;
    const path = (x > -72 && x < -40 && z > 60 && z < 115) || (x > 100 && x < 200 && z > -82 && z < -16);
    if (fortress || gen || path) continue;
    const s = 1.6 + rnd() * 2.2;
    leaves.push({ x, y: groundH(x, z) + s * 0.6, z, sx: s, sy: s * (0.8 + rnd() * 0.5), sz: s, ry: rnd() * 6 });
  }
  for (let i = 0; i < 90; i++) {
    const x = 20 + rnd() * 100, z = 2 + rnd() * 58;
    if ((x > 30 && x < 115 && z > -12 && z < 50 && rnd() < 0.75) || x < 26) continue;
    const s = 1 + rnd(); leaves.push({ x, y: s * 1.1, z, sx: s, sy: s, sz: s });
  }
  scatter(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), leaves,
    ['#3f5a2a', '#52692c', '#6b6a2d', '#8a6a2a', '#35502a', '#7a4f26']);
  // Albaicín
  const houses = [], roofs = [];
  for (let i = 0; i < 620; i++) {
    const x = -340 + rnd() * 560, z = -165 - rnd() * 190, w = 4 + rnd() * 6, h = 3 + rnd() * 5, d = 4 + rnd() * 5, ry = (rnd() - 0.5) * 0.7;
    const y = groundH(x, z);
    houses.push({ x, y: y + h / 2, z, sx: w, sy: h, sz: d, ry });
    roofs.push({ x, y: y + h + 0.6, z, sx: w * 0.74, sy: 1.6, sz: d * 0.74, ry });
  }
  scatter(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), houses, ['#f1ece0', '#e9e2d2', '#f6f2ea', '#dccbb0']);
  scatter(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), new THREE.MeshLambertMaterial(), roofs, ['#a65a38', '#96503a']);

  // Sierra Nevada (sureste)
  const mg = new THREE.CylinderGeometry(1750, 1750, 1, 200, 24, true);
  const mp = mg.attributes.position, mc = new Float32Array(mp.count * 3);
  for (let i = 0; i < mp.count; i++) {
    const a = Math.atan2(mp.getZ(i), mp.getX(i)), t = mp.getY(i) + 0.5;
    const se = Math.exp(-((a - 0.55) ** 2) / 0.35);
    const H = 70 + 26 * Math.sin(a * 7) + 17 * Math.sin(a * 17 + 2) + 8 * Math.sin(a * 41) + se * (190 + 30 * Math.sin(a * 23));
    const y = -40 + t * (H + 40);
    mp.setY(i, y);
    const snow = y > 150 + 14 * Math.sin(a * 60) + 10 * Math.sin(a * 131 + y * 0.05);
    c.set(snow ? '#e8eef7' : '#66728c'); if (!snow) c.lerp(new THREE.Color('#8a8f9a'), 1 - t);
    mc.set([c.r, c.g, c.b], i * 3);
  }
  mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  const mount = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  mount.name = 'sierra'; scene.add(mount);
}
