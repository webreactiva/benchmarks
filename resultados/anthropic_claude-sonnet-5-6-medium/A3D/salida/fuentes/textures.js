// Texturas dibujadas en canvas: no hace falta ninguna imagen externa.
import * as THREE from 'three';

let s = 99;
const r = () => ((s = (s * 48271) % 2147483647) / 2147483647);

function tex(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function speckle(g, S, n, a = 0.12) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,240,220,${a * r()})`;
    const d = 1 + r() * 5; g.fillRect(r() * S, r() * S, d, d);
  }
}
const fill = (g, S, c) => { g.fillStyle = c; g.fillRect(0, 0, S, S); };
function star(g, x, y, R, rr, n = 8, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = i / (n * 2) * Math.PI * 2 + rot, k = i % 2 ? rr : R;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
}
function blocks(g, S, rows, cols, base, joint, v = 10) {
  fill(g, S, joint);
  const h = S / rows, w = S / cols;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
    const [hh, ss, l] = base;
    g.fillStyle = `hsl(${hh},${ss}%,${l + (r() - 0.5) * v}%)`;
    g.fillRect(i * w + (j % 2) * w / 2 + 1, j * h + 1, w - 2, h - 2);
  }
}

export function makeMaterials() {
  const tapial = tex((g, S) => {
    fill(g, S, '#b97a50'); speckle(g, S, 2600, 0.2);
    g.fillStyle = 'rgba(70,35,20,.18)';
    for (let y = 0; y < S; y += 64) g.fillRect(0, y, S, 2);
  });
  const brick = tex((g, S) => { blocks(g, S, 16, 6, [17, 48, 47], '#c9ad8c', 14); speckle(g, S, 700); });
  const plaster = tex((g, S) => { fill(g, S, '#e6cfa8'); speckle(g, S, 1300, 0.08); });
  const stone = tex((g, S) => { blocks(g, S, 4, 2, [36, 34, 66], '#8d7a5c', 7); speckle(g, S, 1800); });
  const stoneL = tex((g, S) => { fill(g, S, '#d6c19a'); speckle(g, S, 1500); });
  const pudding = tex((g, S) => {
    fill(g, S, '#a89a86');
    for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(${r() * 40},${10 + r() * 30}%,${30 + r() * 50}%)`; g.beginPath(); g.arc(r() * S, r() * S, 2 + r() * 7, 0, 7); g.fill(); }
  });
  // yesería: retícula de rombos, estrellas y ataurique, con cenefas
  const yeso = (bg, ink, light) => tex((g, S) => {
    fill(g, S, bg);
    const draw = (col, off, lw) => {
      g.strokeStyle = col; g.lineWidth = lw; g.save(); g.translate(off, off);
      for (let y = 0; y <= S; y += 64) for (let x = 0; x <= S; x += 64) {
        star(g, x, y, 17, 10); g.stroke();
        g.beginPath(); g.arc(x + 32, y + 32, 13, 0, 7); g.stroke();
        star(g, x + 32, y + 32, 9, 4, 6); g.stroke();
      }
      for (let k = -S; k <= 2 * S; k += 64) {
        g.beginPath();
        for (let x = 0; x <= S; x += 8) { const y = k + x + Math.sin(x / 64 * Math.PI * 4) * 6; g[x ? 'lineTo' : 'moveTo'](x, y); }
        g.stroke();
        g.beginPath();
        for (let x = 0; x <= S; x += 8) { const y = k + S - x + Math.sin(x / 64 * Math.PI * 4) * 6; g[x ? 'lineTo' : 'moveTo'](x, y); }
        g.stroke();
      }
      g.restore();
    };
    draw(ink, 2, 4); draw(light, 0, 3);
    g.fillStyle = light; g.fillRect(0, 0, S, 10); g.fillStyle = ink; g.fillRect(0, 10, S, 3);
  });
  const stuccoT = yeso('#d7b98d', '#8f6a46', '#f5e6c6');
  // alicatado: estrellas de ocho puntas de colores
  const zellige = tex((g, S) => {
    fill(g, S, '#e9e1cd');
    const cols = ['#1f5f8b', '#2e7d4f', '#1c1c22', '#b5812b'];
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
      g.fillStyle = cols[(i + j * 2) % 4]; star(g, i * 64, j * 64, 30, 19); g.fill();
      g.fillStyle = '#e9e1cd'; star(g, i * 64, j * 64, 11, 7); g.fill();
      g.fillStyle = cols[(i + 1) % 4 === 2 ? 3 : (i + 1) % 4]; star(g, i * 64 + 32, j * 64 + 32, 19, 8, 4); g.fill();
    }
  });
  const roof = tex((g, S) => {
    fill(g, S, '#6d3526');
    for (let x = 0; x < 8; x++) for (let y = 0; y < 6; y++) {
      g.fillStyle = `hsl(${14 + r() * 12},${45 + r() * 15}%,${36 + r() * 16}%)`;
      g.beginPath(); g.roundRect(x * 32 + 5, y * 42.6, 22, 40, 9); g.fill();
    }
  });
  const floorT = tex((g, S) => { blocks(g, S, 4, 4, [28, 34, 60], '#8a7056', 9); speckle(g, S, 800); });
  const marbleT = tex((g, S) => {
    fill(g, S, '#e8e4da'); speckle(g, S, 500, 0.06);
    g.strokeStyle = 'rgba(100,100,110,.2)';
    for (let i = 0; i < 14; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += r() * 40 - 12, y += r() * 30 - 15); g.stroke(); }
  });
  const marbleF = tex((g, S) => { blocks(g, S, 4, 4, [40, 14, 80], '#a9a294', 5); speckle(g, S, 500, 0.07); });
  const gravel = tex((g, S) => {
    fill(g, S, '#b09a76');
    for (let i = 0; i < 2600; i++) { g.fillStyle = `hsl(${28 + r() * 14},${14 + r() * 18}%,${38 + r() * 38}%)`; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 2.6, 0, 7); g.fill(); }
  });
  const wood = tex((g, S) => {
    fill(g, S, '#4a2a17'); g.lineWidth = 3;
    for (let y = 0; y <= S; y += 64) for (let x = 0; x <= S; x += 64) {
      g.strokeStyle = '#c08a45'; star(g, x, y, 26, 14); g.stroke();
      g.strokeStyle = '#8a5a2c'; star(g, x + 32, y + 32, 22, 9, 6); g.stroke();
    }
  });
  const hedge = tex((g, S) => {
    fill(g, S, '#2f4d22');
    for (let i = 0; i < 2400; i++) { g.fillStyle = `hsl(${85 + r() * 40},${35 + r() * 20}%,${15 + r() * 25}%)`; g.beginPath(); g.ellipse(r() * S, r() * S, 2 + r() * 4, 1 + r() * 3, r() * 7, 0, 7); g.fill(); }
  });

  const mk = (map, tile, extra = {}) => {
    const m = new THREE.MeshLambertMaterial({ map, ...extra }); m.userData.tile = tile; return m;
  };
  const flat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const DS = { side: THREE.DoubleSide };
  const M = {
    tapial: mk(tapial, 5), brick: mk(brick, 2), plaster: mk(plaster, 4), stone: mk(stone, 4), stoneL: mk(stoneL, 3),
    pudding: mk(pudding, 2),
    stucco: mk(stuccoT, 1.7, { emissive: 0x3a2a18, ...DS }),
    stuccoRed: mk(yeso('#a4533a', '#5e2a1c', '#e8c795'), 1, { emissive: 0x2a1408 }),
    stuccoBlue: mk(yeso('#47688c', '#223a57', '#e8d8b0'), 1, { emissive: 0x101c30 }),
    stuccoIn: mk(stuccoT, 1.7, { emissive: 0x4a3418, side: THREE.BackSide }),
    zellige: mk(zellige, 1.1), roof: mk(roof, 2.4, DS), floor: mk(floorT, 2.4), marble: mk(marbleT, 3),
    marbleFloor: mk(marbleF, 4), gravel: mk(gravel, 4), wood: mk(wood, 1.8, { emissive: 0x1a0d05 }),
    woodDoor: mk(wood, 0.9, { color: 0xc99a6a }), hedge: mk(hedge, 2),
    lion: mk(marbleT, 1.5, { color: 0xbdb8ad }),
    dark: flat('#2a1a12', DS), glass: flat('#3b3a3e', DS), bronze: flat('#6b5a2f'), flag: flat('#a3122a'),
    water: flat('#4d8f95', { emissive: 0x0c2b30 }),
    flower1: flat('#c9304a'), flower2: flat('#e7d9e8'), flower3: flat('#e8952c'),
    glow: new THREE.MeshBasicMaterial({ color: '#ffe9b8' }),
  };
  for (const k of ['gravel', 'floor', 'marbleFloor']) M[k].userData.noCast = true;
  for (const k of ['hedge', 'flower1', 'flower2', 'flower3']) M[k].userData.soft = false;
  return M;
}
