import * as THREE from 'three';
import { buildWorld, groundH } from './world.js';
import { STOPS, ROUTE } from './route.js';

const $ = s => document.querySelector(s);
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfd4ea, 220, 1500);
const camera = new THREE.PerspectiveCamera(68, 1, 0.15, 4000);
camera.rotation.order = 'YXZ';

// ---------- cielo y luz ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top,hor,sunDir,sunCol; varying vec3 d;
    void main(){ vec3 n=normalize(d); float h=clamp(n.y,0.,1.);
      vec3 c=mix(hor,top,pow(h,.55)); float s=max(dot(n,sunDir),0.);
      c+=sunCol*(pow(s,900.)*3.+pow(s,8.)*.22);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x9a7b58, 1.3);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(hemi, sun, sun.target);

const world = buildWorld(scene);
const sunDir = new THREE.Vector3();
function setHour(h) {
  const t = (h - 7) / 12; // 7 h → 19 h
  const el = Math.sin(t * Math.PI) * 0.95 + 0.06, az = Math.PI * t; // este → sur → oeste
  sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) * 0.9 + 0.1).normalize();
  const low = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.08, 0.6);
  const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), low);
  sun.color.copy(mix(0xfff1da, 0xff8a3d)); sun.intensity = 2.7 - low * 0.7;
  hemi.color.copy(mix(0xcfe0ff, 0xb9a0c8)); hemi.intensity = 1.35 - low * 0.45;
  skyU.top.value.copy(mix(0x2f6fc4, 0x32407a));
  skyU.hor.value.copy(mix(0xc4daf0, 0xf2a66b));
  skyU.sunCol.value.copy(sun.color); skyU.sunDir.value.copy(sunDir);
  scene.fog.color.copy(skyU.hor.value);
  const sierra = scene.getObjectByName('sierra');
  sierra.material.color.copy(mix(0xffffff, 0xffc0a0));
  world.lamps.forEach(l => l.userData.base ??= l.intensity);
  world.lamps.forEach(l => l.intensity = l.userData.base * (0.7 + low));
  $('#hourLbl').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
}

// ---------- surtidores ----------
const DROPS = 26;
const jetGeo = new THREE.BufferGeometry();
const jetPos = new Float32Array(world.jets.length * DROPS * 3);
jetGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
const jetPts = new THREE.Points(jetGeo, new THREE.PointsMaterial({ color: 0xe4f6ff, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false }));
jetPts.frustumCulled = false; scene.add(jetPts);
function updateJets(t) {
  let k = 0;
  for (const [x, y, z, h, dx, dz] of world.jets) for (let i = 0; i < DROPS; i++) {
    const u = (i / DROPS + t * 0.9) % 1;
    if (dz !== undefined) { // chorro en arco
      const reach = dx === 0 ? 1.5 : 0.55, hh = dx === 0 ? h : 0.05;
      jetPos[k++] = x + dx * u * reach; jetPos[k++] = y + 4 * hh * u * (1 - u) - (dx === 0 ? 0 : 0.75 * u * u); jetPos[k++] = z + dz * u * reach;
    } else {
      const a = i * 2.4;
      jetPos[k++] = x + Math.cos(a) * u * 0.25; jetPos[k++] = y + 4 * h * u * (1 - u); jetPos[k++] = z + Math.sin(a) * u * 0.25;
    }
  }
  jetGeo.attributes.position.needsUpdate = true;
}

// ---------- ruta ----------
const EYE = 1.7;
function walkY(x, z) { return groundH(x, z); }
// polilínea con esquinas redondeadas
const path = [], stopS = [];
{
  const P = ROUTE.map(p => new THREE.Vector2(p[0], p[1]));
  const raw = [{ p: P[0], stop: ROUTE[0][2] }];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const d = Math.min(1.2, a.distanceTo(b) / 2, b.distanceTo(c) / 2);
    const p0 = b.clone().lerp(a, d / a.distanceTo(b)), p1 = b.clone().lerp(c, d / b.distanceTo(c));
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const q = p0.clone().multiplyScalar((1 - u) ** 2).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(p1, u * u);
      raw.push({ p: q, stop: k === 4 ? ROUTE[i][2] : undefined });
    }
  }
  raw.push({ p: P.at(-1), stop: ROUTE.at(-1)[2] });
  let s = 0, prev = raw[0].p;
  for (const r of raw) {
    const n = Math.max(1, Math.ceil(r.p.distanceTo(prev) / 1.5));
    const from = prev;
    for (let k = 1; k <= n; k++) {
      const q = from.clone().lerp(r.p, k / n);
      s += q.distanceTo(prev); prev = q;
      path.push({ x: q.x, z: q.y, s });
    }
    if (r.stop !== undefined) stopS[r.stop] = s;
  }
}
const total = path.at(-1).s;
function at(s, out = new THREE.Vector3()) {
  s = THREE.MathUtils.clamp(s, 0, total);
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; path[m].s > s ? hi = m : lo = m; }
  const a = path[lo], b = path[hi], u = b.s === a.s ? 0 : (s - a.s) / (b.s - a.s);
  const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
  return out.set(x, walkY(x, z) + EYE, z);
}

// línea y marcadores del recorrido
const routeGroup = new THREE.Group(); scene.add(routeGroup);
{
  const dots = [];
  for (let s = 0; s < total; s += 1.4) dots.push(at(s).clone().add(new THREE.Vector3(0, -EYE + 0.13, 0)));
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc94a }), dots.length);
  const m = new THREE.Matrix4();
  dots.forEach((d, i) => im.setMatrixAt(i, m.makeTranslation(d.x, d.y, d.z)));
  routeGroup.add(im);
}
const markers = STOPS.map((st, i) => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8f2d1b'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill();
  g.strokeStyle = '#ffd477'; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 62px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  at(stopS[i], sp.position);
  sp.userData = { i, baseY: sp.position.y };
  routeGroup.add(sp);
  return sp;
});

// ---------- estado ----------
const state = { mode: 'tour', s: 0, stop: 0, target: null, playing: false, wait: 0, speed: 1, yawOff: 0, pitchOff: 0 };
const cur = { pos: at(0).clone(), yaw: 0, pitch: 0 };
const walk = { x: 0, z: 0, yaw: 0, pitch: 0 };
const orbit = { yaw: 0.35, pitch: 0.75, dist: 300, c: new THREE.Vector3(20, 0, -10) };

const lookAngles = (from, to) => {
  const d = new THREE.Vector3().subVectors(to, from);
  return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))];
};
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function stopView(i) {
  const st = STOPS[i];
  const pos = st.eye ? new THREE.Vector3(...st.eye) : at(stopS[i]).clone();
  const [yaw, pitch] = lookAngles(pos, new THREE.Vector3(...st.look));
  return { pos, yaw, pitch };
}

function showStop(i) {
  const st = STOPS[i];
  state.stop = i;
  $('#num').textContent = `Parada ${i + 1} de ${STOPS.length}`;
  $('#title').textContent = st.name;
  $('#text').textContent = st.text;
  [...$('#list').children].forEach((b, k) => b.classList.toggle('on', k === i));
}
function goTo(i, instant) {
  i = (i + STOPS.length) % STOPS.length;
  if (state.mode !== 'tour') setMode('tour');
  state.yawOff = state.pitchOff = 0; state.wait = 0;
  // saltos largos: fundido a negro en vez de atravesar el monumento corriendo
  if (instant || Math.abs(stopS[i] - state.s) > 110) {
    const jump = () => { state.s = stopS[i]; state.target = null; Object.assign(cur, stopView(i)); cur.pos = stopView(i).pos; };
    if (instant) jump();
    else { $('#fade').style.opacity = 1; setTimeout(() => { jump(); $('#fade').style.opacity = 0; }, 350); state.target = null; }
  } else state.target = stopS[i];
  showStop(i);
}
function setPlaying(p) {
  state.playing = p;
  $('#play').textContent = p ? '❚❚ Pausa' : '▶ Iniciar';
  $('#play').setAttribute('aria-pressed', p);
}

function setMode(m) {
  if (m === state.mode) return;
  if (m === 'walk') {
    if (state.mode === 'tour') { const p = at(state.s); walk.x = p.x; walk.z = p.z; walk.yaw = cur.yaw; walk.pitch = 0; }
    camera.position.y = walkY(walk.x, walk.z) + EYE;
  }
  state.mode = m; setPlaying(false); state.target = null;
  document.body.dataset.mode = m;
  document.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
}

// ---------- entrada ----------
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); $('#play').click(); }
  if (state.mode === 'tour' && e.code === 'ArrowRight') goTo(state.stop + 1);
  if (state.mode === 'tour' && e.code === 'ArrowLeft') goTo(state.stop - 1);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const pointers = new Map();
let moved = 0;
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; });
const up = e => {
  if (e.type === 'pointerup' && moved < 6) pick(e);
  pointers.delete(e.pointerId);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  if (pointers.size === 2 && state.mode === 'air') {
    const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
    const d0 = Math.hypot(p[0] - other[0], p[1] - other[1]), d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
    orbit.dist = THREE.MathUtils.clamp(orbit.dist * d0 / Math.max(d1, 1), 60, 600);
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.abs(dx) + Math.abs(dy);
  if (state.mode === 'air') { orbit.yaw -= dx * 0.005; orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.004, 0.12, 1.5); }
  else {
    const o = state.mode === 'walk' ? walk : null;
    if (o) { o.yaw += dx * 0.004; o.pitch = THREE.MathUtils.clamp(o.pitch + dy * 0.003, -1.3, 1.45); }
    else { state.yawOff += dx * 0.004; state.pitchOff = THREE.MathUtils.clamp(state.pitchOff + dy * 0.003, -1.2, 1.4); }
  }
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (state.mode === 'air') orbit.dist = THREE.MathUtils.clamp(orbit.dist * Math.exp(e.deltaY * 0.001), 60, 600);
}, { passive: false });
const ray = new THREE.Raycaster();
function pick(e) {
  if (!routeGroup.visible || state.mode !== 'air') return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1), camera);
  const hit = ray.intersectObjects(markers)[0];
  if (hit) goTo(hit.object.userData.i, true);
}
document.querySelectorAll('[data-k]').forEach(b => {
  b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => keys.delete(b.dataset.k));
});

// colisiones: rayos horizontales a la altura de la rodilla y del pecho
function blocked(x, z, dx, dz) {
  const len = Math.hypot(dx, dz); if (!len) return false;
  for (const h of [0.55, 1.4]) {
    ray.set(new THREE.Vector3(x, walkY(x, z) + h, z), new THREE.Vector3(dx / len, 0, dz / len));
    ray.far = len + 0.45;
    const hit = ray.intersectObjects(world.solids, false).length;
    ray.far = Infinity;
    if (hit) return true;
  }
  return false;
}
function stepWalk(dt) {
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
  walk.yaw += turn * dt * 1.8;
  const v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 12 : 4.5) * dt;
  let dx = (-Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * r) * v;
  let dz = (-Math.cos(walk.yaw) * f - Math.sin(walk.yaw) * r) * v;
  if (dx && !blocked(walk.x, walk.z, dx, 0)) walk.x = THREE.MathUtils.clamp(walk.x + dx, -200, 270);
  if (dz && !blocked(walk.x, walk.z, 0, dz)) walk.z = THREE.MathUtils.clamp(walk.z + dz, -105, 120);
}

// ---------- minimapa ----------
const mm = $('#map'), mg = mm.getContext('2d');
const MX = x => (x + 185) / 445 * mm.width, MZ = z => (z + 105) / 220 * mm.height;
const mapBg = document.createElement('canvas'); mapBg.width = mm.width; mapBg.height = mm.height;
{
  const g = mapBg.getContext('2d'), k = mm.width / 445;
  g.fillStyle = '#2f3b26'; g.fillRect(0, 0, mm.width, mm.height);
  g.fillStyle = '#6d6448'; g.beginPath();
  [[-172, -32], [-90, -38], [-52, -52], [-22, -72], [40, -74], [95, -66], [128, -58], [128, 40], [70, 66], [-63, 66], [-100, 40], [-172, 32]]
    .forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](MX(x), MZ(z)));
  g.closePath(); g.fill(); g.strokeStyle = '#c4845a'; g.lineWidth = 2; g.stroke();
  for (const f of world.footprints) {
    if (f[0] === 'ring') { g.strokeStyle = '#6d5a3e'; g.beginPath(); g.arc(MX(f[1]), MZ(f[2]), f[3] * k, 0, 7); g.stroke(); continue; }
    g.fillStyle = f[4]; g.fillRect(MX(f[0]), MZ(f[2]), (f[1] - f[0]) * k, (f[3] - f[2]) * k);
  }
  g.strokeStyle = '#ffc94a'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath();
  path.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](MX(p.x), MZ(p.z))); g.stroke();
}
function drawMap() {
  mg.drawImage(mapBg, 0, 0);
  STOPS.forEach((_, i) => {
    const p = at(stopS[i]);
    mg.fillStyle = i === state.stop ? '#fff' : '#d9542f';
    mg.beginPath(); mg.arc(MX(p.x), MZ(p.z), i === state.stop ? 4.5 : 3, 0, 7); mg.fill();
  });
  const x = state.mode === 'air' ? null : camera.position.x;
  if (x !== null) {
    mg.save(); mg.translate(MX(x), MZ(camera.position.z)); mg.rotate(-camera.rotation.y);
    mg.fillStyle = '#4fe0ff'; mg.beginPath(); mg.moveTo(0, -9); mg.lineTo(5.5, 6); mg.lineTo(-5.5, 6); mg.closePath(); mg.fill();
    mg.restore();
  }
}
mm.addEventListener('click', e => {
  const b = mm.getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width * 445 - 185, z = (e.clientY - b.top) / b.height * 220 - 105;
  let best = 0, bd = 1e9;
  STOPS.forEach((_, i) => { const p = at(stopS[i]); const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = i; } });
  goTo(best, true);
});

// ---------- interfaz ----------
STOPS.forEach((st, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<b>${i + 1}</b>${st.name}`;
  b.onclick = () => { goTo(i); $('#list').classList.remove('open'); };
  $('#list').appendChild(b);
});
$('#menu').onclick = () => $('#list').classList.toggle('open');
$('#prev').onclick = () => goTo(state.stop - 1);
$('#next').onclick = () => goTo(state.stop + 1);
$('#play').onclick = () => {
  if (state.mode !== 'tour') { setMode('tour'); goTo(state.stop, true); }
  if (!state.playing && state.stop === STOPS.length - 1 && state.target === null) goTo(0, true);
  setPlaying(!state.playing); state.wait = 2;
};
$('#speed').onclick = () => { state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 0.5 : 1; $('#speed').textContent = `${state.speed}×`; };
document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
  const was = state.mode; setMode(b.dataset.m);
  if (b.dataset.m === 'tour' && was !== 'tour') goTo(state.stop, true);
});
$('#hour').oninput = e => setHour(+e.target.value);
$('#showRoute').onchange = e => routeGroup.visible = e.target.checked;
$('#hide').onclick = () => $('#card').classList.toggle('min');

// ---------- bucle ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 82 : 68;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

function update(dt, time) {
  const k = 1 - Math.exp(-dt * 4);
  if (state.mode === 'tour') {
    if (state.playing && state.target === null) {
      state.wait += dt * state.speed;
      if (state.wait > 8) {
        if (state.stop < STOPS.length - 1) { state.wait = 0; state.yawOff = state.pitchOff = 0; state.target = stopS[state.stop + 1]; showStop(state.stop + 1); }
        else setPlaying(false);
      }
    }
    let goal;
    if (state.target !== null) {
      const rest = state.target - state.s;
      const far = Math.abs(rest);
      const v = Math.min(5 + far * 0.12, 16, 1.5 + far * 1.4) * state.speed;
      state.s += Math.sign(rest) * Math.min(v * dt, far);
      const dir = Math.sign(rest) || 1;
      const pos = at(state.s);
      const ahead = at(state.s + dir * 4);
      const [yaw, pitch] = lookAngles(pos, ahead.distanceTo(pos) > 0.5 ? ahead : new THREE.Vector3(...STOPS[state.stop].look));
      goal = { pos, yaw, pitch };
      if (Math.abs(state.target - state.s) < 0.05) { state.s = state.target; state.target = null; state.wait = 0; }
    } else goal = stopView(state.stop);
    cur.pos.lerp(goal.pos, state.target !== null && cur.pos.distanceTo(goal.pos) < 1.5 ? 1 : k);
    cur.yaw = angLerp(cur.yaw, goal.yaw, k * 0.8);
    cur.pitch += (goal.pitch - cur.pitch) * k * 0.8;
    camera.position.copy(cur.pos);
    camera.rotation.set(THREE.MathUtils.clamp(cur.pitch + state.pitchOff, -1.45, 1.5), cur.yaw + state.yawOff, 0);
  } else if (state.mode === 'walk') {
    stepWalk(dt);
    const y = walkY(walk.x, walk.z) + EYE;
    camera.position.set(walk.x, THREE.MathUtils.lerp(camera.position.y, y, Math.min(1, dt * 10)), walk.z);
    camera.rotation.set(walk.pitch, walk.yaw, 0);
  } else {
    const d = orbit.dist * Math.max(1, 1.2 / camera.aspect);
    camera.position.set(
      orbit.c.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * d,
      orbit.c.y + Math.sin(orbit.pitch) * d,
      orbit.c.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * d);
    camera.lookAt(orbit.c);
  }

  // sombras centradas donde se mira
  const air = state.mode === 'air' || camera.position.y > 20;
  const half = air ? 260 : 60;
  const c = state.mode === 'air' ? orbit.c : camera.position;
  if (sun.shadow.camera.right !== half) {
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 900 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  const texel = half * 2 / 2048;
  sun.target.position.set(Math.round(c.x / texel) * texel, 0, Math.round(c.z / texel) * texel);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 400);
  sky.position.copy(camera.position);

  // marcadores: visibles de lejos, discretos de cerca
  for (const m of markers) {
    const d = m.position.distanceTo(camera.position);
    const s = state.mode === 'air' ? d * 0.028 : 0.7;
    m.scale.setScalar(s);
    m.position.y = m.userData.baseY + (state.mode === 'air' ? 14 : 1.6);
    m.visible = state.mode === 'air' || (d > 9 && d < 60);
  }
  // los reflejos solo se calculan cerca (cuestan un render extra)
  for (const w of world.waters) {
    w.visible = w.position.distanceTo(camera.position) < (state.mode === 'air' ? 1e4 : 90);
    w.material.uniforms.time.value = time;
  }
  updateJets(time);
}

setHour(+$('#hour').value);
goTo(0, true);
document.body.dataset.mode = 'tour';
let last = performance.now(), frames = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt, now / 1000);
  renderer.render(scene, camera);
  if (frames++ % 3 === 0) drawMap();
  if (frames === 2) $('#loading').remove();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// acceso para pruebas automáticas
window.__alhambra = { state, walk, orbit, goTo, setMode, setHour, path, stopS, world, camera, blocked, walkY, STOPS, renderer };
