// Animações próprias das cartas aprovadas pelo autor (26/11/2026; cartas novas em 13/12/2026, ver docs/CARTAS_NOVAS.md): palma do Bruno, cruz do Paulo, celular do Lucas,
// bocarra da Tênia, carimbo da Thays, nuvem do Chat GPT, pilha morrendo e café com gosto de cigarro.
// O Ar Condicionado no Talo não é objeto: congela e trinca a tela (frost.js).
// São objetos 3D low poly, feitos de caixas, cilindros e esferas como o resto da sala, iluminados pela luminária
// e passando pelo mesmo filtro pixelado. Textos (visor, tela do celular, etiqueta, carimbo) são texturas de canvas.
// Quem chama é a linha do tempo de eventos do duelo (duel.js → play), que espera cada animação terminar.
import * as THREE from 'three';
import { tween, wait, ease, LAYER } from './gfx.js';
import { mkCanvas, SERIF, UI as MONO, LAYOUT } from './textures.js';
import { sfx } from './audio.js';
import { settings } from './settings.js';
import { model } from './assets.js';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import ORO_FONT from './oro-font.json'; // só as letras O e R da Poppins Bold (SIL OFL), geradas de assets-originais/fonts/Poppins-Bold.ttf

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const INK = '#14110c', RED = '#b3261e';
const D = (ms) => ms / (Number(settings.get().speed) || 1);
const lerp = (a, b, k) => a + (b - a) * k;
const K = 2.1; // tamanho geral dos objetos na mesa

// ───────── texturas (só onde há texto ou tela) ─────────
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function inked(g, fill, lw = 6) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); }
/** manchas e sujeira por cima do desenho (só onde já tem tinta) */
function grime(g, W, H, n = 40, seed = 1) {
  g.save(); g.globalCompositeOperation = 'source-atop';
  let s = seed * 9301; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${40 + r() * 40},${30 + r() * 20},${10},${0.06 + r() * 0.14})`; g.beginPath(); g.arc(r() * W, r() * H, 2 + r() * 14, 0, 7); g.fill(); }
  g.restore();
}
/** carimbo de borracha gasto: apaga pontinhos da tinta */
function wornOut(g, W, H, n = 260, seed = 3) {
  g.save(); g.globalCompositeOperation = 'destination-out';
  let s = seed * 7919; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 3); }
  g.restore();
}

// celular (Lucas e Filipe); mode: 'rec' | 'recOff' | 'post'
function drawPhone(g, W, H, mode) {
  rr(g, 8, 8, W - 16, H - 16, 22); inked(g, '#151515', 6);
  const sx = 20, sy = 34, sw = W - 40, sh = H - 66;
  const grd = g.createLinearGradient(0, sy, 0, sy + sh); grd.addColorStop(0, '#3a3f38'); grd.addColorStop(1, '#151a16'); g.fillStyle = grd; g.fillRect(sx, sy, sw, sh);
  if (mode === 'post') {
    g.fillStyle = '#e9e4d2'; g.fillRect(sx, sy, sw, sh);
    g.fillStyle = '#8a5a3a'; g.beginPath(); g.arc(sx + 18, sy + 18, 11, 0, 7); g.fill();
    g.fillStyle = INK; g.font = `700 12px ${MONO}`; g.textAlign = 'left'; g.fillText('@filipe.thebear', sx + 34, sy + 22);
    g.fillStyle = '#2c2a22'; g.fillRect(sx, sy + 36, sw, sw);
    g.fillStyle = '#c9b27a'; g.beginPath(); g.ellipse(sx + sw / 2, sy + 36 + sw * 0.45, 34, 12, 0, 0, 7); g.fill(); // "disco voador"
    g.fillStyle = '#9fe8ff'; g.beginPath(); g.arc(sx + sw / 2, sy + 36 + sw * 0.4, 12, Math.PI, 0); g.fill();
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.fillRect(sx + Math.random() * sw, sy + 36 + Math.random() * sw, 2, 2); }
    g.fillStyle = RED; g.font = `700 22px ${MONO}`; g.fillText('♥ 18 mil', sx + 6, sy + sw + 64);
    g.fillStyle = INK; g.font = `400 12px ${MONO}`; g.fillText('gente, eu vi isso', sx + 6, sy + sw + 84); g.fillText('num insta…', sx + 6, sy + sw + 100);
  } else {
    // vulto da vítima filmada
    g.fillStyle = '#0b0e0c'; g.beginPath(); g.arc(W / 2, sy + sh * 0.42, 30, 0, 7); g.fill(); rr(g, W / 2 - 46, sy + sh * 0.42 + 34, 92, 90, 30); g.fill();
    g.fillStyle = mode === 'rec' ? '#ff2a1a' : '#4a1410'; g.beginPath(); g.arc(sx + 18, sy + 20, 8, 0, 7); g.fill();
    g.fillStyle = '#f3ead2'; g.font = `700 16px ${MONO}`; g.textAlign = 'left'; g.fillText('REC 00:15', sx + 32, sy + 26);
    g.fillStyle = '#f3ead2'; g.font = `700 22px ${MONO}`; g.textAlign = 'right'; ['♥', '✎', '↗'].forEach((c, i) => g.fillText(c, sx + sw - 8, sy + sh * 0.55 + i * 32));
    g.fillStyle = 'rgba(243,234,210,0.3)'; g.fillRect(sx + 10, sy + sh - 18, sw - 20, 4); g.fillStyle = '#ff2a1a'; g.fillRect(sx + 10, sy + sh - 18, (sw - 20) * 0.62, 4);
  }
  g.fillStyle = '#2a2a2a'; rr(g, W / 2 - 22, 18, 44, 7, 3); g.fill();
  // tela trincada
  g.strokeStyle = 'rgba(240,240,230,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx + sw * 0.8, sy + 4); g.lineTo(sx + sw * 0.62, sy + sh * 0.3); g.lineTo(sx + sw * 0.9, sy + sh * 0.5); g.moveTo(sx + sw * 0.62, sy + sh * 0.3); g.lineTo(sx + sw * 0.3, sy + sh * 0.36); g.stroke();
}
// carimbo de borracha (Thays, Filipe, Ralph)
function drawStamp(g, W, H, l1, l2, col = RED) {
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 9; rr(g, 12, 12, W - 24, H - 24, 10); g.stroke(); g.lineWidth = 3; rr(g, 26, 26, W - 52, H - 52, 6); g.stroke();
  g.textAlign = 'center';
  const big = l2 ? 0.42 : 0.6;
  if (l2) { g.font = `700 ${Math.round(H * 0.2)}px ${MONO}`; g.fillText(l1, W / 2, H * 0.42); g.font = `700 ${Math.round(H * big)}px ${MONO}`; fitText(g, l2, W / 2, H * 0.8, W - 70); }
  else { g.font = `700 ${Math.round(H * big)}px ${MONO}`; fitText(g, l1, W / 2, H * 0.7, W - 70); }
  wornOut(g, W, H, 320, l1.length);
}
function fitText(g, t, x, y, max) { const m = g.measureText(t).width; if (m > max) { g.save(); g.translate(x, y); g.scale(max / m, 1); g.fillText(t, 0, 0); g.restore(); } else g.fillText(t, x, y); }

// visor verde do ar-condicionado
function drawLCD(g, W, H) {
  g.fillStyle = '#0c1a10'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#86ff9a'; g.shadowColor = '#86ff9a'; g.shadowBlur = 10; g.font = `700 ${Math.round(H * 0.78)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('16°', W / 2, H / 2 + 3);
}
// embalagem do chocolate (Kit Kat) e o ingresso (Sorteio)
function drawWrapper(g, W, H) {
  g.fillStyle = '#8f1a14'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#efe6d2'; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.32, H * 0.34, -0.15, 0, 7); g.fill();
  g.fillStyle = '#8f1a14'; g.font = `700 ${Math.round(H * 0.34)}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kat Kit', W / 2, H / 2 + 2);
  grime(g, W, H, 50, 11);
}
function drawTicket(g, W, H) {
  g.fillStyle = '#e9e1c8'; g.fillRect(0, 0, W, H);
  g.strokeStyle = INK; g.setLineDash([6, 5]); g.lineWidth = 3; g.beginPath(); g.moveTo(W * 0.72, 6); g.lineTo(W * 0.72, H - 6); g.stroke(); g.setLineDash([]);
  g.fillStyle = INK; g.font = `700 ${Math.round(H * 0.2)}px ${MONO}`; g.textAlign = 'center'; g.fillText('INGRESSO', W * 0.36, H * 0.42); g.font = `400 ${Math.round(H * 0.13)}px ${MONO}`; g.fillText('sessão das 18h', W * 0.36, H * 0.7);
  g.save(); g.translate(W * 0.86, H / 2); g.rotate(-Math.PI / 2); g.font = `700 ${Math.round(H * 0.14)}px ${MONO}`; g.fillText('Nº 0016', 0, 6); g.restore();
  grime(g, W, H, 40, 5);
}
// visor verde do micro-ondas
function drawMicroLCD(g, W, H, text) {
  g.fillStyle = '#071208'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#7dff8c'; g.shadowColor = '#7dff8c'; g.shadowBlur = 8; g.font = `700 ${Math.round(H * 0.7)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 2);
}
// mostrador do relógio de cabeceira: creme envelhecido, algarismos romanos, manchas e uma trinca
function drawClockFace(g, W, H) {
  const cx = W / 2, cy = H / 2, R = W / 2;
  const gr = g.createRadialGradient(cx, cy, R * 0.1, cx, cy, R); gr.addColorStop(0, '#efe3c4'); gr.addColorStop(1, '#b9a679');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(${90 + i * 6},${70 + i * 4},30,0.13)`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 8 + Math.random() * 26, 0, 7); g.fill(); }
  g.strokeStyle = '#2a2116'; g.fillStyle = '#2a2116';
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r0 = i % 5 ? R * 0.86 : R * 0.8; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); g.lineTo(cx + Math.sin(a) * R * 0.92, cy - Math.cos(a) * R * 0.92); g.stroke(); }
  g.font = `700 ${Math.round(R * 0.2)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['XII', 'III', 'VI', 'IX'].forEach((t, i) => { const a = (i / 4) * Math.PI * 2; g.fillText(t, cx + Math.sin(a) * R * 0.62, cy - Math.cos(a) * R * 0.62); });
  g.strokeStyle = 'rgba(40,30,20,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + R * 0.2, cy - R * 0.9); g.lineTo(cx + R * 0.05, cy - R * 0.45); g.lineTo(cx + R * 0.22, cy - R * 0.1); g.stroke();
}
// capa do passaporte
function drawPassport(g, W, H) {
  g.fillStyle = '#1d2a3c'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#b89a52'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, H * 0.45, W * 0.2, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(W / 2, H * 0.45); g.lineTo(W / 2 + Math.cos(i * 0.785) * W * 0.2, H * 0.45 + Math.sin(i * 0.785) * W * 0.2); g.stroke(); }
  g.fillStyle = '#b89a52'; g.font = `700 ${Math.round(H * 0.08)}px ${MONO}`; g.textAlign = 'center'; g.fillText('PASSAPORTE', W / 2, H * 0.16); g.fillText('FÉRIAS', W / 2, H * 0.82);
  grime(g, W, H, 50, 13);
}

function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function makeTex(W, H, draw, ...args) { const { c, g } = mkCanvas(W, H); draw(g, W, H, ...args); return canvasTex(c); }

// ───────── peças low poly ─────────
const mat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.05, flatShading: true, ...o });
const glow = (color, k = 1) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k, flatShading: true });
function part(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; }
const B = (w, h, d, m, x, y, z) => part(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const C = (rt, rb, h, seg, m, x, y, z) => part(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const S = (r, m, x, y, z, ws = 7, hs = 5) => part(new THREE.SphereGeometry(r, ws, hs), m, x, y, z);
const screen = (w, h, map, x, y, z) => part(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }), x, y, z);

// mão com punho de camisa e manga de terno; palma fina no eixo x, dedos para cima, polegar para a câmera
function hand() {
  const g = new THREE.Group(), skin = mat(0xd6ad86), suit = mat(0x26282b), shirt = mat(0xd9d3b8);
  g.add(B(0.05, 0.2, 0.17, skin, 0, 0, 0));
  [[-0.062, 0.1], [-0.021, 0.125], [0.021, 0.12], [0.062, 0.095]].forEach(([z, h]) => g.add(B(0.045, h, 0.036, skin, 0, 0.1 + h / 2, z)));
  const th = B(0.045, 0.1, 0.04, skin, 0.005, 0.0, 0.1); th.rotation.x = 0.7; g.add(th);
  g.add(C(0.07, 0.07, 0.05, 7, shirt, 0, -0.12, 0), C(0.085, 0.085, 0.16, 7, suit, 0, -0.22, 0));
  return g;
}
// MATTE · mão sozinha, do tamanho da mão dos personagens (pulso para cima), palma para a câmera:
// indicador em pé, os outros dedos fechados e o polegar cruzado por cima deles. userData.index gira o indicador.
function nopeHand() {
  const g = new THREE.Group(), skin = mat(0x8f6a4e, { emissiveIntensity: 0 }), crease = mat(0x5e4330, { emissiveIntensity: 0 });
  g.add(C(0.074, 0.066, 0.1, 7, skin, 0, -0.05, 0));                       // pulso
  g.add(B(0.2, 0.21, 0.08, skin, 0, 0.105, 0));                            // palma
  g.add(B(0.15, 0.012, 0.004, crease, -0.01, 0.12, 0.041));                // linha da palma
  [[0.022, 0.047, 1], [-0.026, 0.045, 0.96], [-0.071, 0.04, 0.85]].forEach(([x, w, l]) => { // médio, anelar e mindinho dobrados
    g.add(B(w, 0.056, 0.085 * l, skin, x, 0.226, 0.034));
    g.add(B(w * 0.95, 0.075 * l, 0.046, skin, x, 0.182, 0.074));
  });
  const th0 = B(0.072, 0.105, 0.05, skin, 0.072, 0.075, 0.042); th0.rotation.z = -0.3; g.add(th0); // base do polegar
  const th1 = B(0.046, 0.115, 0.046, skin, 0.028, 0.152, 0.108); th1.rotation.z = 1.25; g.add(th1); // polegar por cima dos dedos
  const idx = new THREE.Group(); idx.position.set(0.07, 0.21, 0); g.add(idx); // indicador em pé
  idx.add(B(0.05, 0.1, 0.05, skin, 0, 0.05, 0), B(0.046, 0.076, 0.046, skin, 0, 0.137, 0), B(0.042, 0.062, 0.042, skin, 0, 0.205, 0));
  idx.add(B(0.032, 0.04, 0.006, mat(0xd8c0a8), 0, 0.212, -0.022));         // unha (aparece quando a mão gira)
  g.userData.index = idx;
  return g;
}
const CLOCK_S = K * 1.7; // o relógio fica maior que a carta para se ler de longe
// 18 HORAS · relógio de cabeceira antigo, dourado e gasto, com dois sinos em cima, martelinho e pezinhos
function bedClock(faceMap) {
  const g = new THREE.Group(), gold = mat(0xc89a3c, { emissiveIntensity: 0.32 }), old = mat(0x7a5e28, { emissiveIntensity: 0.18 }), ink = mat(0x18120c, { emissiveIntensity: 0 });
  const body = C(0.085, 0.085, 0.05, 12, gold, 0, 0.13, -0.002); body.rotation.x = Math.PI / 2; g.add(body);
  const bezel = part(new THREE.TorusGeometry(0.082, 0.011, 4, 16), gold, 0, 0.13, 0.025); g.add(bezel);
  const faceM = new THREE.MeshLambertMaterial({ map: faceMap, emissive: 0xffffff, emissiveMap: faceMap, emissiveIntensity: 0.65 });
  g.add(part(new THREE.CircleGeometry(0.074, 20), faceM, 0, 0.13, 0.024));
  const hand = (len, w, m, z) => { const pv = new THREE.Group(); pv.position.set(0, 0.13, z); pv.add(B(w, len, 0.003, m, 0, len / 2 - 0.008, 0)); g.add(pv); return pv; };
  const hour = hand(0.045, 0.009, ink, 0.027), minute = hand(0.062, 0.006, ink, 0.029), second = hand(0.066, 0.0028, mat(0x8a1d14, { emissiveIntensity: 0.2 }), 0.031);
  g.add(S(0.007, gold, 0, 0.13, 0.033, 6, 4));
  const bell = (sx) => { const b = part(new THREE.SphereGeometry(0.042, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), gold, sx * 0.056, 0.212, -0.006); b.rotation.z = -sx * 0.55; return b; };
  g.add(bell(-1), bell(1), C(0.004, 0.004, 0.06, 5, old, 0, 0.225, -0.006));
  const hammer = new THREE.Group(); hammer.position.set(0, 0.214, 0.012); hammer.add(C(0.003, 0.003, 0.05, 4, old, 0, 0.025, 0), S(0.009, old, 0, 0.05, 0, 6, 4)); g.add(hammer);
  const handle = part(new THREE.TorusGeometry(0.03, 0.006, 4, 10, Math.PI), old, 0, 0.245, -0.03); g.add(handle);
  [-1, 1].forEach((sx) => { const l = C(0.007, 0.012, 0.05, 5, old, sx * 0.05, 0.035, 0); l.rotation.z = sx * 0.45; g.add(l); });
  g.userData = { hour, minute, second, hammer };
  return g;
}
// carimbo de borracha: pegador de madeira e base com borracha vermelha
function stampTool() {
  const g = new THREE.Group(), wood = mat(0x6a4a2a), dark = mat(0x3a2a1a);
  g.add(S(0.065, wood, 0, 0.3, 0), C(0.03, 0.045, 0.2, 7, dark, 0, 0.17, 0), B(0.36, 0.07, 0.24, wood, 0, 0.04, 0), B(0.34, 0.02, 0.22, mat(0x8a1d14), 0, -0.005, 0));
  return g;
}
// celular deitado em pé; tela com textura
function phone(map) {
  const g = new THREE.Group();
  g.add(B(0.2, 0.38, 0.025, mat(0x151515)));
  const sc = screen(0.17, 0.33, map, 0, 0, 0.0135); g.add(sc); g.userData.screen = sc;
  g.add(C(0.018, 0.018, 0.01, 8, mat(0x050505), 0.06, 0.15, -0.015).rotateX(Math.PI / 2));
  return g;
}

// nuvem 3D low poly: um cacho de poliedros translúcidos (fumaça de verdade, nada de quadradinhos)
function cloud(m, size = 0.2, n = 6) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const r = size * (0.5 + Math.random() * 0.55), a = (i / n) * Math.PI * 2;
    const o = part(new THREE.IcosahedronGeometry(r, 1), m, Math.cos(a) * size * 0.75, (Math.random() - 0.3) * size * 0.5, Math.sin(a) * size * 0.45);
    o.castShadow = false; o.scale.y = 0.75; g.add(o);
  }
  const core = part(new THREE.IcosahedronGeometry(size * 0.85, 1), m, 0, size * 0.15, 0); core.castShadow = false; g.add(core);
  return g;
}
const smokeMat = (color, opacity) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.12, flatShading: true, transparent: true, opacity, depthWrite: false });
// mosca: corpo escuro, olhos vermelhos e duas asas que batem
function fly() {
  const g = new THREE.Group(), body = mat(0x0c0d0a, { emissiveIntensity: 0 });
  const b = S(0.022, body, 0, 0, 0, 6, 4); b.scale.set(1.5, 1, 1); g.add(b);
  g.add(S(0.014, body, 0.03, 0.004, 0, 5, 4), S(0.007, glow(0x8a1a10, 0.6), 0.04, 0.01, 0.008, 4, 3), S(0.007, glow(0x8a1a10, 0.6), 0.04, 0.01, -0.008, 4, 3));
  const wm = new THREE.MeshBasicMaterial({ color: 0xc9d2c0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wing = (sg) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.024), wm); w.geometry.translate(0, 0.012, 0); w.rotation.x = -Math.PI / 2; const pv = new THREE.Group(); pv.position.set(-0.004, 0.018, 0); pv.add(w); pv.scale.z = sg; return pv; };
  const L = wing(1), R = wing(-1); g.add(L, R); g.userData.wings = [L, R];
  g.traverse((c) => { c.castShadow = false; });
  return g;
}

export class CardFX {
  constructor(duel) {
    this.d = duel; this.group = new THREE.Group(); duel.R.scene.add(this.group);
    this.cache = new Map(); this.live = new Set();
  }
  tex(key, W, H, draw, ...args) { if (!this.cache.has(key)) this.cache.set(key, makeTex(W, H, draw, ...args)); return this.cache.get(key); }
  add(o, pos) { if (pos) o.position.copy(pos); o.scale.setScalar(0.001); this.group.add(o); this.live.add(o); return o; }
  kill(o) {
    this.group.remove(o); this.live.delete(o);
    o.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose()); } if (c.isLight) c.dispose?.(); });
  }
  /** limpa tudo (fim de partida, sair do duelo) */
  clear() { for (const o of [...this.live]) this.kill(o); this.fogs?.clear(); this.clocks?.clear(); this.cakeObj = null; }
  pop(o, ms = 280, to = K) { return tween(D(ms), (k) => o.scale.setScalar(Math.max(0.001, to * k)), ease.back); }
  vanish(o, ms = 240) { const s0 = o.scale.x; return tween(D(ms), (k) => o.scale.setScalar(Math.max(0.001, s0 * (1 - k))), ease.in).then(() => this.kill(o)); }
  /** onda de choque: um anel deitado que abre e some */
  ring(p, color = 0xffecbe) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
    const r = this.add(part(new THREE.TorusGeometry(0.2, 0.025, 4, 14), m), p); r.castShadow = false;
    tween(D(460), (k) => { r.scale.setScalar(0.3 + k * 3.2); m.opacity = 1 - k; }, ease.out).then(() => this.kill(r));
  }
  /** marca de tinta que fica na carta (ou na mesa) depois do carimbo; vai na camada das cartas para sair nítida */
  ink(p, key, l1, l2, w = 0.5, hold = 700) {
    const m = new THREE.MeshBasicMaterial({ map: this.tex(key, 360, 224, drawStamp, l1, l2), transparent: true, depthWrite: false, toneMapped: false });
    const o = part(new THREE.PlaneGeometry(w * K, w * K * 0.62), m, p.x, 0.045, p.z); o.castShadow = false;
    o.rotation.set(-Math.PI / 2, 0, -0.18); o.renderOrder = 30; o.layers.set(LAYER.CARD);
    this.group.add(o); this.live.add(o);
    return wait(D(hold)).then(() => tween(D(320), (k) => { m.opacity = 1 - k; })).then(() => this.kill(o));
  }

  // BRUNO · Palma Oca: duas mãos sobem da carta e batem palma antes da moeda
  async clap(p) {
    const L = this.add(hand()), R = this.add(hand());
    const base = p.clone(), set = (gap, y, k) => {
      gap *= K; L.position.set(base.x - gap, base.y + y, base.z); R.position.set(base.x + gap, base.y + y, base.z);
      L.scale.set(K * k, K * k, K * k); R.scale.set(-K * k, K * k, K * k); // a direita é a esquerda espelhada
      L.rotation.z = -0.15; R.rotation.z = 0.15;
    };
    set(0.3, 0.1, 0.01);
    await tween(D(340), (k) => set(0.3, lerp(0.1, 0.55, k), Math.max(0.01, k)), ease.back);
    await tween(D(150), (k) => set(lerp(0.3, 0.035, k), 0.55, 1), ease.in);
    sfx('clap'); this.d.bump(0.2); this.d.pulse('uAberr', 0.009, 320); this.d.lampKick(0.7);
    const hit = base.clone().add(V(0, 0.55 + 0.12 * K, 0));
    this.ring(hit); this.d.sparkle(hit, [1, 0.9, 0.6], 18);
    await tween(D(170), (k) => set(lerp(0.035, 0.12, k), 0.55, 1), ease.out);
    await wait(D(320));
    await tween(D(240), (k) => set(0.12 + 0.1 * k, 0.55 - 0.4 * k, Math.max(0.001, 1 - k)), ease.in);
    this.kill(L); this.kill(R);
  }

  // PAULO · Espírito de oração: uma cruz dourada e brilhante sobe sobre ele quando fica em defesa
  async cross(p) {
    const gold = glow(0xf6d27a, 0.45), g = new THREE.Group();
    g.add(B(0.075, 0.5, 0.075, gold, 0, 0, 0), B(0.32, 0.075, 0.075, gold, 0, 0.1, 0));
    const light = new THREE.PointLight(0xffd98a, 0, 3, 1.6); light.position.set(0, 0.1, 0.25); g.add(light);
    this.add(g, p.clone().add(V(0, 0.2, 0)));
    sfx('choir'); this.d.pulse('uTintWarm', 0.45, 1300);
    await tween(D(760), (k) => { g.position.y = p.y + lerp(0.2, 0.95, k); g.scale.setScalar(Math.max(0.001, K * k)); g.rotation.y = (1 - k) * 2.4; light.intensity = 2 * k; }, ease.out);
    for (let i = 0; i < 3; i++) this.d.sparkle(g.position, [1, 0.88, 0.5], 10);
    await tween(D(700), (k) => { g.rotation.y = Math.sin(k * Math.PI * 2) * 0.25; g.position.y = p.y + 0.95 + Math.sin(k * Math.PI) * 0.05; }, ease.lin);
    await tween(D(420), (k) => { g.position.y = p.y + 0.95 + 0.3 * k; g.scale.setScalar(Math.max(0.001, K * (1 - k))); light.intensity = 2 * (1 - k); }, ease.in);
    this.kill(g);
  }

  // CHAT GPT · Estou na nuvem, otário: uma nuvem de poliedros baixa e a carta sobe para dentro dela
  async cloud(card) {
    const p = card.group.position.clone(), m = mat(0xcfd3cc, { emissiveIntensity: 0.12 }), g = new THREE.Group();
    [[-0.2, 0, 0, 0.16], [0, 0.07, 0, 0.2], [0.21, 0.01, 0, 0.15], [-0.09, -0.05, 0.09, 0.13], [0.1, -0.05, 0.08, 0.13], [0.02, 0.0, -0.1, 0.15]].forEach(([x, y, z, r]) => g.add(part(new THREE.IcosahedronGeometry(r, 0), m, x, y, z)));
    this.add(g, p.clone().add(V(0, 1.0, 0)));
    await this.pop(g, 300);
    sfx('whoosh');
    await tween(D(420), (k) => { card.offset.set(0, 0.85 * k, 0); g.rotation.y = k * 0.8; }, ease.inOut);
    this.d.sparkle(g.position, [0.8, 0.95, 1], 20);
    card.offset.set(0, 0, 0);
    tween(D(420), (k) => { g.position.y = p.y + 1.0 + 0.4 * k; }, ease.in);
    this.vanish(g, 420);
  }

  // LUCAS · Máquina de reels: um celular filma a vítima, o REC pisca e o flash trava a carta
  async phoneRec(p) {
    const on = this.tex('recOn', 176, 300, drawPhone, 'rec'), off = this.tex('recOff', 176, 300, drawPhone, 'recOff');
    const g = this.add(phone(on), p.clone().add(V(0, 0.62, 0.15))); g.rotation.x = -0.35;
    const flash = new THREE.PointLight(0xffffff, 0, 3, 1.5); flash.position.set(0, 0, -0.2); g.add(flash);
    await this.pop(g);
    for (let i = 0; i < 4; i++) { g.userData.screen.material.map = i % 2 ? on : off; await wait(D(130)); }
    g.userData.screen.material.map = on; sfx('shutter'); this.d.pulse('uFlash', 0.5, 320, [1, 1, 0.95]); this.d.bump(0.08);
    await tween(D(260), (k) => { flash.intensity = 30 * (1 - k); }, ease.out);
    await this.vanish(g, 220);
  }

  // TÊNIA · COMER! COMER!: uma bocarra sai de trás do seu deck e morde o topo 3 vezes (as compras acontecem junto)
  async jaws(deckPos) {
    const g = new THREE.Group(), gum = mat(0x7a2a26), tooth = mat(0xe8e0c4), lipM = mat(0xa86a60);
    const jaw = (up) => {
      const j = new THREE.Group(), sg = up ? 1 : -1;
      j.add(B(0.46, 0.07, 0.3, lipM, 0, 0.035 * sg, 0), B(0.42, 0.03, 0.26, gum, 0, 0.005 * sg, 0.01));
      for (let i = 0; i < 7; i++) { const t = part(new THREE.ConeGeometry(0.026, 0.07 + (i % 2) * 0.03, 4), tooth, -0.18 + i * 0.06, -0.035 * sg, 0.11); if (up) t.rotation.z = Math.PI; j.add(t); }
      for (let i = 0; i < 4; i++) { const t = part(new THREE.ConeGeometry(0.022, 0.06, 4), tooth, i < 2 ? -0.2 : 0.2, -0.03 * sg, -0.05 + (i % 2) * 0.1); if (up) t.rotation.z = Math.PI; j.add(t); }
      return j;
    };
    const top = jaw(true), bot = jaw(false), pivot = new THREE.Group();
    bot.position.y = -0.01; pivot.add(top); g.add(pivot, bot);
    g.add(part(new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x1a0606, { side: THREE.DoubleSide }), 0, 0.02, -0.04)); // goela
    const base = deckPos.clone().lerp(V(0, 0, 0), 0.38).add(V(0, 0.3, 0)); // entre o deck e o centro, acima da mão de cartas
    const open = (k) => { pivot.rotation.x = -0.9 * k; top.position.set(0, 0, 0.12 * k); };
    this.add(g, base); g.rotation.x = 0.35; open(1);
    sfx('chomp');
    await tween(D(320), (k) => { g.scale.setScalar(Math.max(0.001, K * k)); g.position.y = base.y + 0.25 * k; }, ease.back);
    // as mordidas seguem sem segurar a linha do tempo: as cartas compradas passam pela boca
    (async () => {
      for (let i = 0; i < 3; i++) {
        await tween(D(150), (k) => open(1 - k), ease.in);
        sfx('chomp'); this.d.bump(0.08); this.d.puff(base.clone().add(V(0, 0.25, 0.1)), 8, [0.75, 0.6, 0.55]);
        await tween(D(190), (k) => open(k), ease.out);
      }
      open(0); await wait(D(120));
      await this.vanish(g, 260);
    })();
  }

  // ONDE TEM PILHA?: uma pilha AA sobre quem atacou descarrega e dá curto
  async battery(p) {
    const g = new THREE.Group();
    g.add(C(0.07, 0.07, 0.3, 10, mat(0x2b2b28), 0, 0, 0), C(0.072, 0.072, 0.09, 10, mat(0xb8732e), 0, 0.105, 0), C(0.028, 0.028, 0.03, 8, mat(0x9a958a), 0, 0.165, 0));
    const bar = glow(0x7fcf86, 1.1), fill = B(0.05, 0.24, 0.012, bar, 0, 0, 0.068); fill.geometry.translate(0, 0.12, 0); fill.position.y = -0.12; g.add(fill);
    this.add(g, p.clone().add(V(0, 0.6, 0))); g.rotation.z = 0.25;
    await this.pop(g, 220);
    sfx('powerDown');
    const col = new THREE.Color(), G = new THREE.Color(0x7fcf86), A = new THREE.Color(0xf2b94c), Rr = new THREE.Color(0xee3a30);
    await tween(D(760), (k) => { const lv = 1 - k; fill.scale.y = Math.max(0.02, lv); col.copy(lv > 0.5 ? G : lv > 0.2 ? A : Rr); bar.color.copy(col); bar.emissive.copy(col); g.rotation.y = k * 3; }, ease.in);
    sfx('zap'); this.d.sparks(g.position.clone(), 30); this.d.lampFlicker(0.8); this.d.bump(0.15);
    await tween(D(300), (k) => { g.position.x = p.x + Math.sin(k * 50) * 0.03 * (1 - k); }, ease.lin);
    await this.vanish(g, 240);
  }

  // CAFÉ COM 8 COLHERES DE PÓ · Gosto de cigarro: a caneca solta fumaça cinza sobre o alvo
  async mug(p) {
    const g = new THREE.Group(), por = mat(0xd9d3c4);
    g.add(C(0.11, 0.1, 0.22, 10, por, 0, 0, 0), C(0.1, 0.1, 0.01, 10, mat(0x2a170c), 0, 0.106, 0), C(0.112, 0.112, 0.05, 10, mat(0x6a2420), 0, 0.02, 0));
    const handle = part(new THREE.TorusGeometry(0.065, 0.02, 4, 8, Math.PI), por, 0.11, 0, 0); handle.rotation.z = -Math.PI / 2; g.add(handle);
    this.add(g, p.clone().add(V(0, 0.55, 0))); g.rotation.x = 0.25;
    await this.pop(g, 260);
    sfx('sip');
    const P = this.d.particles, top = g.position.clone().add(V(0, 0.18, 0));
    for (let i = 0; i < 46; i++) setTimeout(() => P.emit({ x: top.x + (Math.random() - 0.5) * 0.14, y: top.y, z: top.z, vx: (Math.random() - 0.5) * 0.12, vy: 0.35 + Math.random() * 0.3, vz: 0, r: 0.62, g: 0.6, b: 0.55, a: 0.55, size: 0.05 + Math.random() * 0.05, life: 1.1 + Math.random() * 0.6, drag: 0.4, grav: -0.05 }), D(i * 20));
    await tween(D(900), (k) => { g.rotation.y = k * 1.4; }, ease.inOut);
    await this.vanish(g, 260);
  }

  /** carimbo de borracha batendo de verdade em cima de uma carta (Thays) */
  async stamp(p, l1, l2, { hold = 700 } = {}) {
    const g = this.add(stampTool(), p.clone().add(V(0, 1.2, 0))); g.scale.setScalar(K); g.rotation.y = -0.18;
    await tween(D(260), (k) => { g.position.y = p.y + lerp(1.2, 0.7, k); g.rotation.z = Math.sin(k * Math.PI) * 0.15; }, ease.out);
    await tween(D(110), (k) => { g.position.y = p.y + lerp(0.7, 0.04, k); }, ease.in);
    sfx('stamp'); this.d.bump(0.24); this.d.puff(p.clone().add(V(0, 0.08, 0)), 16, [0.75, 0.7, 0.6]);
    const mark = this.ink(p, `stamp:${l1}|${l2}`, l1, l2, 0.5, hold);
    await wait(D(120));
    await tween(D(260), (k) => { g.position.y = p.y + lerp(0.04, 1.0, k); }, ease.out);
    this.vanish(g, 200);
    await wait(D(Math.max(0, hold - 300)));
    return mark;
  }

  // ───────── cartas novas (13/12/2026) ─────────

  /** MATTE · Tá feio isso aí, faz de novo: um dedo aponta do alto e um raio varre a fileira do rival */
  /** MATTE · "Tá feio isso aí": uma mão do tamanho da dos personagens flutua no centro da mesa e balança o indicador dizendo não (2 vezes) */
  async nope() {
    const h = nopeHand(), idx = h.userData.index;
    h.rotation.x = -0.32; // a câmera vê a mesa de cima: a palma inclina um pouco para ela
    this.add(h, V(0, 0.25, 0.25));
    const light = { intensity: 0 };
    await Promise.all([this.pop(h, 420), tween(D(420), (k) => { h.position.y = lerp(0.25, 0.5, k); light.intensity = 1.6 * k; }, ease.out)]);
    await wait(D(260));
    for (let i = 0; i < 2; i++) { // dedo para a esquerda e para a direita; a mão acompanha de leve
      sfx('tsk'); setTimeout(() => sfx('tsk'), D(270));
      await tween(D(540), (k) => { const a = Math.sin(k * Math.PI * 2); idx.rotation.z = 0.42 * a; h.rotation.z = -0.07 * a; h.position.y = 0.5 + Math.sin(k * Math.PI) * 0.02; }, ease.lin);
    }
    idx.rotation.z = 0; h.rotation.z = 0;
    await wait(D(380));
    this.d.bump(0.25); this.d.lampKick(0.8);
    await Promise.all([this.vanish(h, 300), tween(D(300), (k) => { h.position.y = 0.5 + 0.3 * k; }, ease.in)]);
  }

  /** 18 HORAS · a sala escurece (duel.update, enquanto a carta dura); o relógio dourado pousa na carta pelo tick */
  async timecard() { this.d.pulse('uFlash', 0.25, 700, [0.25, 0.15, 0.05]); await wait(D(500)); }
  /** o relógio de cabeceira chacoalha (cada turno, junto com o badalo) */
  chime() { sfx('clockChime'); for (const c of this.clocks?.values() ?? []) c.ring = 1; }

  /** KIT KAT · a barra se parte sobre a pasta de CAIXA e solta farelos */
  async chocolate(side) {
    const at = side === 0 ? V(0, 0.55, 1.6) : V(0, 0.7, -1.6);
    const wrap = this.tex('kitkat', 256, 128, drawWrapper), choc = mat(0x4a2814), wm = new THREE.MeshLambertMaterial({ map: wrap, flatShading: true });
    const half = (sg) => { const g = new THREE.Group(); g.add(B(0.2, 0.05, 0.14, choc, 0.1 * sg, 0, 0)); for (let i = 0; i < 2; i++) g.add(B(0.08, 0.03, 0.12, choc, (0.05 + i * 0.1) * sg, 0.035, 0)); g.add(part(new THREE.BoxGeometry(0.1, 0.06, 0.15), wm, 0.15 * sg, 0, 0)); return g; };
    const L = half(-1), R = half(1), g = new THREE.Group(); g.add(L, R); g.rotation.x = 0.5;
    this.add(g, at); await this.pop(g, 280);
    await wait(D(250));
    sfx('crack'); this.d.bump(0.1);
    const P = this.d.particles;
    for (let i = 0; i < 26; i++) P.emit({ x: at.x + (Math.random() - 0.5) * 0.1, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.6, r: 0.35, g: 0.2, b: 0.1, size: 0.025, life: 0.8 + Math.random() * 0.5, grav: 6, drag: 0.6, floor: 0.02 });
    await tween(D(380), (k) => { L.position.x = -0.08 * k; R.position.x = 0.08 * k; L.rotation.z = 0.5 * k; R.rotation.z = -0.5 * k; }, ease.out);
    await wait(D(300));
    await this.vanish(g, 240);
  }

  /** FREELA · Uai, você de novo?: uma porta se abre em pé sobre o Morto e sai luz pela fresta */
  async door(side) {
    const d0 = side === 0 ? LAYOUT.myDead : LAYOUT.oppDead, base = V(d0.x, 0.02, d0.z);
    const frameM = mat(0x3b3228), doorM = mat(0x6d5a43), g = new THREE.Group();
    g.add(B(0.04, 0.62, 0.05, frameM, -0.18, 0.31, 0), B(0.04, 0.62, 0.05, frameM, 0.18, 0.31, 0), B(0.4, 0.04, 0.05, frameM, 0, 0.62, 0));
    const lightM = glow(0xfff6dc, 2.4), slab = B(0.32, 0.58, 0.01, lightM, 0, 0.3, -0.005); slab.castShadow = false; g.add(slab);
    const pivot = new THREE.Group(); pivot.position.set(-0.16, 0, 0.012); g.add(pivot);
    const leaf = B(0.32, 0.58, 0.025, doorM, 0.16, 0.3, 0); pivot.add(leaf); pivot.add(S(0.014, mat(0xb89a52), 0.28, 0.3, 0.02));
    const light = new THREE.PointLight(0xfff0cc, 0, 3, 1.4); light.position.set(0, 0.3, 0.3); g.add(light);
    g.rotation.y = side === 0 ? 0 : Math.PI;
    this.add(g, base); await this.pop(g, 320, 1.6);
    sfx('door');
    await tween(D(620), (k) => { pivot.rotation.y = -1.9 * k; light.intensity = 5 * k; }, ease.out);
    this.d.sparkle(base.clone().add(V(0, 0.5, 0)), [1, 0.95, 0.8], 24);
    // fecha e some sem segurar a linha do tempo (a carta já sai andando para a mesa)
    (async () => { await wait(D(900)); await tween(D(300), (k) => { pivot.rotation.y = -1.9 * (1 - k); light.intensity = 5 * (1 - k); }, ease.in); await this.vanish(g, 220); })();
  }

  /** FÉRIAS · Passaporte carimbado: o passaporte cai sobre a carta e leva o carimbo SAÍDA */
  async passport(p) {
    const m = new THREE.MeshLambertMaterial({ map: this.tex('passport', 200, 280, drawPassport), flatShading: true });
    const g = this.add(part(new THREE.BoxGeometry(0.2, 0.03, 0.28), m), p.clone().add(V(0, 0.9, 0)));
    await tween(D(360), (k) => { g.scale.setScalar(K * Math.max(0.001, k)); g.position.y = p.y + lerp(0.9, 0.08, k); g.rotation.y = (1 - k) * 2; }, ease.in);
    sfx('place'); this.d.bump(0.08);
    await this.stamp(p.clone().add(V(0, 0.06, 0)), 'FÉRIAS', 'SAÍDA', { hold: 600 });
    sfx('plane'); // decola: corre pela mesa e sobe como um avião
    await tween(D(1300), (k) => { const run = Math.min(1, k / 0.35), up = Math.max(0, (k - 0.35) / 0.65); g.position.x = p.x + 0.5 * run + 2.2 * up; g.position.y = p.y + 0.08 + 1.6 * up * up; g.position.z = p.z - 0.8 * up; g.rotation.z = 0.35 * up; g.rotation.y = -0.4 * up; }, ease.in);
    this.kill(g);
  }

  /** FILA DAS MARMITAS · micro-ondas ocupado no lado do rival, girando com a contagem no visor */
  async microwave(side) {
    const at = side === 0 ? V(-0.4, 0.02, 0.95) : V(0.4, 0.02, -0.95);
    const g = new THREE.Group(), body = mat(0x6e6a5c, { emissiveIntensity: 0 }), dark = mat(0x0e100d, { emissiveIntensity: 0 });
    g.add(B(0.5, 0.3, 0.34, body, 0, 0.15, 0), B(0.32, 0.22, 0.01, dark, -0.06, 0.15, 0.171), B(0.1, 0.22, 0.012, mat(0x4a473d, { emissiveIntensity: 0 }), 0.19, 0.15, 0.172), B(0.15, 0.08, 0.2, mat(0x3a2a18, { emissiveIntensity: 0 }), -0.12, 0.31, 0.02));
    const lcd = screen(0.08, 0.035, this.tex('mwave2', 128, 56, drawMicroLCD, '2:00'), 0.19, 0.22, 0.18); g.add(lcd);
    const inside = new THREE.PointLight(0xffe2a0, 0, 1.2, 1.6); inside.position.set(-0.06, 0.15, 0.1); g.add(inside);
    const plate = C(0.1, 0.1, 0.01, 8, glow(0xf5d68a, 0.6), -0.06, 0.06, 0.02); g.add(plate);
    const box = B(0.08, 0.06, 0.06, mat(0x8a6a3a), -0.06, 0.1, 0.02); g.add(box); // a marmita girando lá dentro
    g.rotation.y = side === 0 ? Math.PI : 0;
    this.add(g, at); await this.pop(g, 300, 1.8);
    sfx('microStart');
    const t2 = this.tex('mwave2', 128, 56, drawMicroLCD, '2:00'), t1 = this.tex('mwave1', 128, 56, drawMicroLCD, '1:00'), t0 = this.tex('mwave0', 128, 56, drawMicroLCD, 'ESPERA');
    await tween(D(1500), (k) => { box.rotation.y = k * 9; plate.rotation.y = k * 9; inside.intensity = 1.5 + Math.sin(k * 40) * 0.3; lcd.material.map = k < 0.4 ? t2 : k < 0.8 ? t1 : t0; }, ease.lin);
    sfx('microDone'); await wait(1900);
    await this.vanish(g, 260);
  }

  /** HAPPY ORO · bolo amaldiçoado no centro: serpentinas giram, as mágicas e armadilhas viram confete sujo; o bolo fica na mesa nas rodadas de paz */
  async cake() {
    if (this.cakeObj) { this.kill(this.cakeObj); this.cakeObj = null; }
    const g = new THREE.Group(), cream = mat(0x8e8068, { emissiveIntensity: 0 }), sponge = mat(0x5a3a22, { emissiveIntensity: 0 }), dark = mat(0x1a100c, { emissiveIntensity: 0 }), mold = mat(0x4f6a2a, { emissiveIntensity: 0.1 }), plate = mat(0x8e8a80, { emissiveIntensity: 0 });
    g.add(C(0.36, 0.34, 0.025, 12, plate, 0, 0.012, 0));                                        // prato lascado
    g.add(C(0.26, 0.28, 0.13, 10, sponge, 0, 0.09, 0), C(0.27, 0.27, 0.035, 10, cream, 0, 0.17, 0)); // andar de baixo
    g.add(C(0.18, 0.19, 0.11, 10, sponge, 0, 0.24, 0), C(0.19, 0.19, 0.03, 10, cream, 0, 0.31, 0));  // andar de cima
    for (let i = 0; i < 10; i++) { const a = i * 0.628; g.add(B(0.035, 0.05 + (i % 3) * 0.02, 0.02, cream, Math.cos(a) * 0.268, 0.14, Math.sin(a) * 0.268).rotateY(-a)); } // cobertura escorrendo
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4; g.add(S(0.028, mold, Math.cos(a) * 0.2, 0.19, Math.sin(a) * 0.2, 5, 3)); } // mofo
    for (let i = 0; i < 7; i++) { const a = i * 0.9; g.add(part(new THREE.ConeGeometry(0.03, 0.08, 4), dark, Math.cos(a) * 0.13, 0.35, Math.sin(a) * 0.13)); } // espinhos de chocolate
    g.add(C(0.016, 0.016, 0.16, 6, mat(0xd8d0c0), 0, 0.41, 0));                                 // vela
    const flame = S(0.03, glow(0xffb040, 1.6), 0, 0.51, 0, 5, 4); flame.scale.y = 1.5; g.add(flame);
    const light = new THREE.PointLight(0xffb060, 0, 1.4, 2); light.position.set(0, 0.6, 0.1); g.add(light);
    const rings = [0.45, 0.58].map((r, i) => { const t = part(new THREE.TorusGeometry(r, 0.01, 3, 24), glow(i ? 0xb3261e : 0xb9a978, 0.4), 0, 0.3 + i * 0.1, 0); t.rotation.x = Math.PI / 2 - 0.3; t.castShadow = false; g.add(t); return t; });
    g.userData = { flame, light, rings };
    this.add(g, V(0, 0.02, 0)); await this.pop(g, 420, 2.4);
    sfx('choir'); this.d.pulse('uTintWarm', 0.5, 1400);
    await tween(D(1300), (k) => { rings.forEach((t, i) => { t.rotation.z = k * (i ? -6 : 6); }); light.intensity = 0.7 + Math.sin(k * 30) * 0.2; flame.scale.x = 1 + Math.sin(k * 40) * 0.2; }, ease.lin);
    const P = this.d.particles;
    for (let i = 0; i < 70; i++) { const c = [[0.7, 0.62, 0.45], [0.55, 0.18, 0.14], [0.4, 0.42, 0.36]][i % 3]; P.emit({ x: 0, y: 0.9, z: 0, vx: (Math.random() - 0.5) * 4, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, r: c[0], g: c[1], b: c[2], size: 0.03, life: 1.2 + Math.random() * 0.6, grav: 5, drag: 0.8, floor: 0.02 }); }
    sfx('clap'); this.d.bump(0.15);
    await wait(D(500));
    // fica num canto da mesa enquanto durar a paz (some sozinho em tick quando acabar)
    rings.forEach((t) => { t.visible = false; });
    const from = g.position.clone(), to = V(-2.45, 0.02, 0.1), s0 = g.scale.x;
    await tween(D(600), (k) => { g.position.lerpVectors(from, to, k); g.position.y += Math.sin(k * Math.PI) * 0.3; g.scale.setScalar(lerp(s0, 1.45, k)); }, ease.inOut);
    this.cakeObj = g;
  }

  /** PSD. BAGUNÇADO · o cursor com a ampulheta girando trava quem atacou */
  async hourglass(p) {
    const g = new THREE.Group(), white = mat(0xf0ece0), ink = mat(0x14110c);
    const arrow = new THREE.Group(); arrow.add(part(new THREE.ConeGeometry(0.07, 0.16, 3), white, 0, 0, 0), B(0.03, 0.1, 0.02, white, 0.02, -0.1, 0)); arrow.rotation.z = 0.5; arrow.position.set(-0.14, 0.06, 0); g.add(arrow);
    const sand = mat(0xd9b46a), glass = new THREE.Group();
    glass.add(part(new THREE.ConeGeometry(0.07, 0.1, 6), sand, 0, 0.05, 0), part(new THREE.ConeGeometry(0.07, 0.1, 6), sand, 0, -0.05, 0), B(0.16, 0.015, 0.16, ink, 0, 0.105, 0), B(0.16, 0.015, 0.16, ink, 0, -0.105, 0));
    glass.children[1].rotation.z = Math.PI; g.add(glass);
    this.add(g, p.clone().add(V(0, 0.6, 0))); await this.pop(g, 240);
    sfx('glitch'); this.d.pulse('uGlitch', 0.5, 600);
    await tween(D(1000), (k) => { glass.rotation.z = Math.floor(k * 4) * Math.PI + Math.min(1, (k * 4) % 1 * 2) * Math.PI; }, ease.lin);
    await this.vanish(g, 220);
  }

  /** DANI · Rindo de nervoso: um gráfico de barras com seta para cima cresce sobre a carta */
  async chart(p) {
    const g = new THREE.Group(), barM = glow(0x5fc26a, 1.3), base = B(0.5, 0.02, 0.16, mat(0x2a2a26), 0, 0, 0);
    g.add(base);
    const bars = [0.12, 0.2, 0.3, 0.46].map((h, i) => { const b = B(0.08, 1, 0.08, barM, -0.18 + i * 0.12, 0, 0); b.geometry.translate(0, 0.5, 0); b.scale.y = 0.001; g.add(b); return [b, h]; });
    const arrow = new THREE.Group(); arrow.add(B(0.03, 0.3, 0.03, glow(0x9dffa0, 1.2), 0, 0.15, 0), part(new THREE.ConeGeometry(0.06, 0.1, 4), glow(0x9dffa0, 1.2), 0, 0.33, 0)); arrow.rotation.z = -0.75; arrow.position.set(-0.16, 0.16, 0.08); arrow.scale.setScalar(0.001); g.add(arrow);
    this.add(g, p.clone().add(V(0, 0.4, 0.1))); g.rotation.x = 0.3; await this.pop(g, 260);
    sfx('register');
    await tween(D(800), (k) => bars.forEach(([b, h], i) => { b.scale.y = Math.max(0.001, h * Math.min(1, Math.max(0, k * 1.6 - i * 0.2))); }), ease.out);
    await tween(D(260), (k) => arrow.scale.setScalar(Math.max(0.001, 1.5 * k)), ease.back);
    this.d.sparkle(g.position.clone().add(V(0, 0.4, 0)), [0.6, 1, 0.6], 22);
    await wait(D(700));
    await this.vanish(g, 260);
  }

  /** KEMP · E aí, pessoal?: um drone desce, prende a carta num laser vermelho e a leva até o Morto */
  async drone(card, side) {
    const g = new THREE.Group(), m = model('drone');
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(V(0, 0, 0)), ctr = box.getCenter(V(0, 0, 0));
    m.position.sub(ctr); const sc = 0.95 / Math.max(size.x, size.z, 0.001); g.add(m); g.scale.setScalar(sc);
    const rotors = []; m.traverse((o) => { if (/^Rotor/.test(o.name)) rotors.push(o); });
    // laser: feixe vermelho vivo do drone até a carta, com uma luz vermelha que tinge a carta
    const beamM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.09, 1, 8, 1, true), beamM); beam.geometry.translate(0, -0.5, 0); beam.castShadow = false;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 1, 6, 1, true), beamM); core.geometry.translate(0, -0.5, 0);
    const beamG = new THREE.Group(); beamG.add(beam, core); this.group.add(beamG); this.live.add(beamG);
    const red = new THREE.PointLight(0xff2a1a, 0, 1.6, 1.6); this.group.add(red); this.live.add(red);
    const p = card.group.position.clone(), d0 = side === 0 ? LAYOUT.myDead : LAYOUT.oppDead;
    this.group.add(g); this.live.add(g);
    const spin = () => rotors.forEach((r, i) => { r.rotation.y += 0.9 + i * 0.07; });
    const aim = () => { // feixe do fundo do drone até o centro da carta
      const top = g.position.clone().add(V(0, -0.12, 0)), bot = card.group.position.clone().add(V(0, 0.02, 0));
      beamG.position.copy(top); beamG.scale.set(1, Math.max(0.01, top.y - bot.y), 1);
      beamG.position.x = top.x; beamG.position.z = top.z; red.position.copy(bot).add(V(0, 0.12, 0));
    };
    const col = card.glow?.material?.uniforms?.uColor?.value, col0 = col?.clone();
    sfx('whoosh');
    await tween(D(700), (k) => { g.position.set(p.x + (1 - k) * 0.8, p.y + lerp(2.2, 1.05, k), p.z + 0.15); g.rotation.z = (1 - k) * 0.3; spin(); }, ease.out);
    // trava a carta no laser
    sfx('zap'); if (col) col.setHex(0xff2a1a); card.glowT = 1;
    await tween(D(260), (k) => { beamM.opacity = 0.75 * k; red.intensity = 4 * k; aim(); spin(); }, ease.out);
    this.d.sparks(card.group.position.clone(), 12);
    // a carta sobe presa no feixe, tremendo
    await tween(D(600), (k) => { card.offset.set(Math.sin(k * 40) * 0.01, 0.45 * k, 0); aim(); spin(); }, ease.inOut);
    // voa até o Morto com a carta pendurada no laser
    const g0 = g.position.clone();
    await tween(D(900), (k) => {
      const x = lerp(p.x, d0.x, k), z = lerp(p.z, d0.z, k), hop = Math.sin(k * Math.PI) * 0.3;
      g.position.set(lerp(g0.x, d0.x, k), g0.y + hop, lerp(g0.z, d0.z, k)); g.rotation.z = -Math.sin(k * Math.PI) * 0.25 * Math.sign(d0.x - p.x);
      card.offset.set(x - p.x, 0.45 + hop, z - p.z); aim(); spin();
    }, ease.inOut);
    // solta a carta no Morto
    await tween(D(320), (k) => { card.offset.y = 0.45 * (1 - k); aim(); spin(); }, ease.in);
    sfx('place'); this.d.puff(card.group.position.clone(), 10, [0.8, 0.3, 0.25]);
    card.pos?.add(card.offset); card.offset.set(0, 0, 0); card.glowT = 0; if (col && col0) setTimeout(() => col.copy(col0), D(300));
    await tween(D(200), (k) => { beamM.opacity = 0.75 * (1 - k); red.intensity = 4 * (1 - k); spin(); });
    this.kill(beamG); this.kill(red);
    (async () => { const a = g.position.clone(); await tween(D(500), (k) => { g.position.set(a.x + 0.8 * k, a.y + 1.4 * k, a.z - 0.5 * k); spin(); }, ease.in); this.kill(g); })();
  }

  /** BOLSONARO JIMIN · Bolsa de cocô: uma onda de nuvens verdes sai da carta e atinge as duas pastas de CAIXA */
  async burp(p) {
    const m = new THREE.MeshBasicMaterial({ color: 0x4f7a16, transparent: true, depthWrite: false, toneMapped: false });
    const r = this.add(part(new THREE.TorusGeometry(0.25, 0.08, 4, 12), m), p.clone().add(V(0, 0.12, 0))); r.rotation.x = Math.PI / 2; r.castShadow = false;
    sfx('burp'); this.d.bump(0.45); this.d.lampKick(1.4); this.d.pulse('uAberr', 0.012, 700);
    tween(D(700), (k) => { r.scale.setScalar(0.3 + k * 6); m.opacity = 0.85 * (1 - k); }, ease.out).then(() => this.kill(r));
    const sm = smokeMat(0x5a8a1c, 0.7), clouds = [];
    for (const c of [LAYOUT.myCaixa, LAYOUT.oppCaixa]) for (let i = 0; i < 5; i++) {
      const o = cloud(sm, 0.1 + Math.random() * 0.06, 5); this.group.add(o); this.live.add(o);
      clouds.push({ o, from: p.clone().add(V((Math.random() - 0.5) * 0.3, 0.2, 0)), to: V(c.x + (Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.2, c.z + (Math.random() - 0.5) * 0.3), delay: i * 0.08, spin: (Math.random() - 0.5) * 3 });
    }
    await tween(D(1100), (k) => clouds.forEach((c) => {
      const t = Math.min(1, Math.max(0, (k - c.delay) / (1 - c.delay))), e = 1 - (1 - t) ** 2;
      c.o.position.lerpVectors(c.from, c.to, e); c.o.position.y += Math.sin(t * Math.PI) * 0.25; c.o.scale.setScalar(0.4 + t * 1.6); c.o.rotation.y = t * c.spin;
    }), ease.lin);
    sfx('impact'); this.d.bump(0.3);
    await tween(D(700), (k) => { sm.opacity = 0.7 * (1 - k); clouds.forEach((c) => { c.o.scale.setScalar(2 + k * 0.8); c.o.position.y += 0.002; }); }, ease.out);
    clouds.forEach((c) => this.kill(c.o));
  }

  /** CARNIÇA (quando entra): um estouro de nuvens verdes sobre a carta */
  async cloudBurst(p) {
    sfx('fart');
    const sm = smokeMat(0x5a7a2a, 0.65), list = [];
    for (let i = 0; i < 6; i++) { const o = cloud(sm, 0.09 + Math.random() * 0.05, 5); const a = (i / 6) * Math.PI * 2; o.position.copy(p).add(V(0, 0.15, 0)); this.group.add(o); this.live.add(o); list.push({ o, dx: Math.cos(a) * 0.5, dz: Math.sin(a) * 0.35 }); }
    await tween(D(800), (k) => list.forEach(({ o, dx, dz }) => { o.position.set(p.x + dx * k, p.y + 0.15 + k * 0.2, p.z + dz * k); o.scale.setScalar(0.3 + k * 1.3); }), ease.out);
    await tween(D(400), (k) => { sm.opacity = 0.65 * (1 - k); });
    list.forEach(({ o }) => this.kill(o));
  }

  /**
   * Efeitos que ficam na mesa enquanto a regra vale (chamado a cada quadro pelo duelo):
   * nuvem verde com moscas sobre a fileira de quem tem a Carniça, e o bolo do Happy Oro durante a paz.
   */
  tick(dt, t, { fogSides, peace, clocks = new Map() }) {
    this.fogs ??= new Map(); this.clocks ??= new Map();
    // 18 Horas: um relógio sobre cada carta na mesa; ao chegar gira os ponteiros até 18:00 e badala
    for (const [uid, pos] of clocks) {
      let c = this.clocks.get(uid);
      if (!c) { const g = bedClock(this.tex('clockface', 256, 256, drawClockFace)); g.rotation.x = -0.5; this.group.add(g); this.live.add(g); c = { g, age: 0, ring: 0, chimed: false }; this.clocks.set(uid, c); }
      c.age += dt; c.pos = pos;
    }
    for (const [uid, c] of this.clocks) {
      const { g } = c, u = g.userData, here = clocks.has(uid);
      if (!here) { c.out = (c.out ?? 0) + dt * 3; g.scale.setScalar(Math.max(0.001, CLOCK_S * (1 - c.out))); if (c.out >= 1) { this.kill(g); this.clocks.delete(uid); } continue; }
      const drop = Math.min(1, c.age / 0.55), sp = Math.min(1, Math.max(0, (c.age - 0.4) / 1.4)), e = 1 - Math.pow(1 - sp, 3);
      g.scale.setScalar(CLOCK_S * Math.max(0.001, Math.min(1, drop * 1.6)));
      g.position.set(c.pos.x, c.pos.y + 0.02 + (1 - ease.out(drop)) * 0.9 + Math.abs(Math.sin(drop * Math.PI * 2)) * 0.06 * (1 - drop), c.pos.z + 0.14);
      u.minute.rotation.z = -e * Math.PI * 6; u.hour.rotation.z = -lerp(2.09, Math.PI, e);
      u.second.rotation.z = sp < 1 ? -e * Math.PI * 20 : -Math.floor(t) * (Math.PI / 30);
      if (sp >= 1 && !c.chimed) { c.chimed = true; c.ring = 1; sfx('clockChime'); }
      if (c.ring > 0) { c.ring = Math.max(0, c.ring - dt * 0.9); g.rotation.z = Math.sin(t * 38) * 0.07 * c.ring; u.hammer.rotation.z = Math.sin(t * 70) * 0.5 * c.ring; } else g.rotation.z = 0;
    }
    for (const side of [0, 1]) {
      let f = this.fogs.get(side);
      if (fogSides.has(side) && !f) { f = this.makeFog(side); this.fogs.set(side, f); }
      if (!f) continue;
      const want = fogSides.has(side) ? 1 : 0;
      f.k += (want - f.k) * Math.min(1, dt * 1.5);
      f.m.opacity = f.op * f.k;
      f.clouds.forEach((c, i) => { c.position.y = c.userData.y + Math.sin(t * 0.6 + i) * 0.04; c.position.x += c.userData.vx * dt; if (c.position.x > 2.3) c.position.x = -2.3; if (c.position.x < -2.3) c.position.x = 2.3; c.rotation.y += dt * 0.12 * (i % 2 ? 1 : -1); c.scale.setScalar(c.userData.s * (1 + Math.sin(t * 0.8 + i * 1.7) * 0.08)); });
      f.flies.forEach((fl, i) => {
        const u = fl.userData, a = t * u.sp + u.ph;
        const x = u.cx + Math.sin(a) * u.rx + Math.sin(a * 2.3) * 0.1, z = f.z + Math.cos(a * 1.3) * u.rz, y = u.y + Math.sin(a * 3.1) * 0.08;
        const dx = x - fl.position.x, dz = z - fl.position.z;
        fl.position.set(x, y, z); if (dx || dz) fl.rotation.y = Math.atan2(-dz, dx);
        const flap = Math.sin(t * 60 + i) * 0.9; fl.userData.wings[0].rotation.x = flap; fl.userData.wings[1].rotation.x = -flap;
        fl.visible = f.k > 0.3;
      });
      if (!want && f.k < 0.02) { this.kill(f.g); this.fogs.delete(side); }
    }
    if (this.cakeObj) {
      const { flame, light } = this.cakeObj.userData;
      flame.scale.x = 1 + Math.sin(t * 25) * 0.15; light.intensity = 0.6 + Math.sin(t * 13) * 0.15;
      if (!peace) { const g = this.cakeObj; this.cakeObj = null; this.vanish(g, 400); }
    }
  }
  makeFog(side) {
    const z = side === 0 ? LAYOUT.myCr[0].z : LAYOUT.oppCr[0].z, mine = side === 0;
    const op = mine ? 0.22 : 0.34, m = smokeMat(0x4c5e2c, 0), g = new THREE.Group(), clouds = [], flies = [];
    // duas camadas de nuvens grandes e sobrepostas: uma baixa, rente às cartas, e outra mais alta
    for (let i = 0; i < 16; i++) {
      const hi = i % 2, s = 1 + Math.random() * 0.6, c = cloud(m, hi ? 0.24 : 0.2, 7);
      c.position.set(-2.1 + (i >> 1) * 0.6 + (Math.random() - 0.5) * 0.25 + hi * 0.3, 0, z + (Math.random() - 0.5) * 0.45);
      c.userData = { y: (mine ? 0.06 : 0.1) + hi * 0.16 + Math.random() * 0.06, s, vx: (Math.random() - 0.5) * 0.06 }; c.scale.setScalar(s); g.add(c); clouds.push(c);
    }
    for (let i = 0; i < 10; i++) {
      const f = fly(); f.scale.setScalar(3);
      f.userData = { ...f.userData, cx: -1.6 + Math.random() * 3.2, rx: 0.2 + Math.random() * 0.4, rz: 0.15 + Math.random() * 0.2, y: 0.3 + Math.random() * 0.2, sp: 1.2 + Math.random() * 1.6, ph: Math.random() * 7 };
      g.add(f); flies.push(f);
    }
    this.group.add(g); this.live.add(g);
    return { g, m, op, z, clouds, flies, k: 0 };
  }

  /** SORTEIO · Um par: dois ingressos voam até as cartas sorteadas e se rasgam ao meio */
  async tickets(from, targets) {
    const map = this.tex('ticket', 256, 120, drawTicket);
    await Promise.all(targets.slice(0, 2).map(async (to, i) => {
      const half = (u0) => { const geo = new THREE.PlaneGeometry(0.15, 0.14); const uv = geo.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, u0 + uv.getX(j) * 0.5); const o = part(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false }), u0 ? 0.075 : -0.075, 0, 0); o.castShadow = false; return o; };
      const g = new THREE.Group(), L = half(0), R = half(0.5); g.add(L, R);
      this.add(g, from.clone().add(V(0, 0.5, 0)));
      await wait(D(i * 180));
      sfx('whoosh');
      await tween(D(520), (k) => { g.scale.setScalar(K * Math.max(0.001, Math.min(1, k * 2))); g.position.lerpVectors(from.clone().add(V(0, 0.5, 0)), to.clone().add(V(0, 0.45, 0)), k); g.rotation.set(-0.6, k * 6, 0); }, ease.inOut);
      sfx('crack'); this.d.bump(0.12);
      await tween(D(360), (k) => { L.position.x = -0.075 - 0.25 * k; R.position.x = 0.075 + 0.25 * k; L.rotation.z = 0.8 * k; R.rotation.z = -0.8 * k; g.position.y -= 0.01; }, ease.out);
      await this.vanish(g, 200);
    }));
  }

  /** ANDERSON · Um breve anúncio: letras gigantes ORO (Poppins Bold) acendem em neon roxo velho atrás da mesa, com um joinha */
  async oroSign() {
    const purple = 0x9a4dff, m = glow(purple, 0), g = new THREE.Group();
    this.oroFont ??= new Font(ORO_FONT);
    const geo = new TextGeometry('ORO', { font: this.oroFont, size: 0.62, depth: 0.08, curveSegments: 3, bevelEnabled: false });
    geo.computeBoundingBox(); const bb = geo.boundingBox; geo.translate(-(bb.max.x + bb.min.x) / 2, -(bb.max.y + bb.min.y) / 2, 0);
    const txt = part(geo, m); g.add(txt);
    // placa velha atrás das letras
    g.add(B(2.5, 0.95, 0.04, mat(0x1c1a22, { emissiveIntensity: 0 }), -0.05, 0, -0.07));
    // joinha que brilha ao lado do letreiro
    const thumb = new THREE.Group(), tm = glow(0xd9b8ff, 0);
    thumb.add(B(0.26, 0.24, 0.16, tm, 0, 0, 0), B(0.09, 0.26, 0.1, tm, -0.07, 0.24, 0));
    thumb.position.set(1.55, -0.1, 0.02); thumb.rotation.z = -0.15; g.add(thumb);
    const light = new THREE.PointLight(purple, 0, 9, 1.2); light.position.set(0, 0, 0.8); g.add(light);
    this.add(g, V(-0.15, 1.75, -2.7)); g.scale.setScalar(0.8);
    // neon velho: liga engasgando
    for (const on of [1, 0, 1, 0, 0, 1]) { m.emissiveIntensity = on ? 3.2 : 0.15; light.intensity = on ? 12 : 0; sfx(on ? 'zap' : 'flicker'); await wait(D(90 + Math.random() * 90)); }
    this.d.pulse('uFlash', 0.35, 500, [0.6, 0.3, 1]); this.d.bump(0.3);
    await wait(D(250));
    sfx('stamp'); tm.emissiveIntensity = 2.6; await tween(D(300), (k) => { thumb.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35); }, ease.out);
    this.d.sparkle(g.position.clone().add(V(1.1, 0, 0.1)), [0.8, 0.6, 1], 20);
    await wait(D(900));
    for (const on of [0, 1, 0]) { m.emissiveIntensity = on ? 2.6 : 0.15; light.intensity = on ? 9 : 0; await wait(D(80)); }
    this.kill(g);
  }
}
