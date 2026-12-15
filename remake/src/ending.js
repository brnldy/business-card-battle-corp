// O final do jogo (15/12/2026): depois de vencer O Conselho. Roteiro do autor.
//
// Uma sala escura com uma porta aberta (sem porta) acesa de vermelho, com névoa e o chão molhado refletindo; no vão,
// a silhueta do nosso personagem, parada, respirando de leve ofegante. A câmera começa do peito para cima (só a luz
// estourada atrás) e, a cada página marcada com zoom em final-texto.js, se afasta devagar, até o personagem ficar
// pequeno no centro. Depois da última fala do investidor monstro, uma mão vermelha monstruosa entra pelo canto
// superior direito, pinça o personagem pela cabeça e o leva embora pelo mesmo canto (câmera parada). Sai de quadro,
// toca o som do monstro comendo, vem a última reticência, sobem os créditos (estatísticas da carreira e quem fez o
// jogo), a porta se fecha de cima para baixo e fica tudo escuro; um clique volta para o começo.
//
// Caixa de diálogo: ENTER ou clique esquerdo passa a página (se ainda estiver digitando, completa). Pular o final
// inteiro: só o botão PULAR (canto inferior direito) ou ESC.
//
// Tudo em 3D low poly, no filtro do jogo (main.js desenha esta cena com gfx.render). Unidades: metros.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { model, clips } from './assets.js';
import { slimHands } from './characters.js';
import { typeTick, playOnce, setMusicMode, fadeMusicTo, unlockAudio } from './audio.js';
import { FALA, FINAL, CRIADO_POR } from './final-texto.js';
import { CARDS } from './cards.js';
import * as Meta from '../../src/meta/meta.ts';

/** as estatísticas da carreira inteira, em linhas [rótulo, valor], para os créditos */
export function creditStats(s) {
  const st = s.stats ?? {}, n = (v) => (v ?? 0).toLocaleString('pt-BR'), cash = (v) => '$' + n(Math.round(v ?? 0));
  const name = (id) => CARDS.find((c) => c.id === id)?.name.split(',')[0] ?? id;
  const top = (rec) => Object.entries(rec ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0] ?? null;
  const fav = Meta.favoriteCard(s), mvp = top(st.dmgBy), killer = top(st.killsBy);
  const rows = [
    ['Reuniões', n(st.games)], ['Vitórias', n(st.wins)], ['Derrotas', n(st.losses)], ['Empates', n(st.draws)],
    ['Aproveitamento', Meta.winRate(s) + '%'], ['Melhor sequência', n(st.bestStreak)],
    st.quickestWin ? ['Vitória mais rápida', st.quickestWin + ' turnos'] : null, st.longest ? ['Reunião mais longa', st.longest + ' turnos'] : null,
    fav ? ['Carta mais usada', name(fav)] : null, mvp ? ['Carta que mais rendeu', name(mvp[0])] : null, killer ? ['Carta que mais derrubou', name(killer[0])] : null,
    ['Invocações', n(st.summons)], ['Efeitos usados', n(st.effects)], st.trapsHit ? ['Armadilhas que pegaram', n(st.trapsHit)] : null,
    ['Dano causado', cash(st.totalDamage)], ['Maior golpe', cash(st.biggestHit)], ['Criaturas derrubadas', n(st.kills)], ['Criaturas perdidas', n(st.lost)],
    ['Dano sofrido', cash(st.taken)], st.overtime ? ['Horas extras pagas', cash(st.overtime)] : null,
    ['Já faturou', cash(st.earned)], ['Pacotes abertos', n(st.packs)], ['Patrimônio final', cash(s.patrimonio)],
  ];
  return rows.filter(Boolean);
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); }; // ease in-out suave
const easeIn = (x) => { const t = clamp01(x); return t * t * t; };
const lerp = (a, b, k) => a + (b - a) * k;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hash(i, j = 0) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }

/** porta: vão grande, de 1,6 × 3,8 m, a 1 m atrás do personagem */
const DOOR = { w: 1.6, h: 3.8, z: -1.0 };
/** câmera: começa do peito para cima e termina com a porta ocupando ~30% da altura da tela */
const CAM = { fov: 40, d0: 0.9, y0: 1.58, yN: 1.75, doorShare: 0.3 };
/** duração de cada afastamento (s) */
const ZOOM_TIME = 7.5;
/** velocidade da digitação (letras por segundo) */
const CPS = { eu: 36, monstro: 22 };

// ───────── texturas ─────────
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** a luz do vão: vermelho estourado no meio, com listras horizontais bem fracas (a referência do autor) */
const doorTex = () => canvasTex(64, 256, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h * 0.45, h * 0.6);
  gr.addColorStop(0, '#ffd2c4'); gr.addColorStop(0.25, '#ff3a26'); gr.addColorStop(1, '#c4000e');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(40,0,0,0.13)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
});
/** halo da névoa em volta da porta */
const haloTex = () => canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,60,40,0.9)'); gr.addColorStop(0.3, 'rgba(220,20,12,0.35)'); gr.addColorStop(1, 'rgba(120,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
/** parede e chão: concreto manchado, quase preto */
const grimeTex = (seed) => canvasTex(128, 128, (g, w) => {
  g.fillStyle = '#1a1414'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 260; i++) { const a = hash(i, seed); g.fillStyle = `rgba(${a > 0.5 ? 0 : 60},${a > 0.5 ? 0 : 40},${a > 0.5 ? 0 : 36},${0.05 + hash(i, seed + 1) * 0.18})`; g.fillRect(hash(i, seed + 2) * w, hash(i, seed + 3) * w, 2 + hash(i, seed + 4) * 14, 2 + hash(i, seed + 5) * 22); }
});

// ───────── a mão do investidor monstro ─────────
/** caixa irregular (vértices sacudidos): pele de monstro, low poly */
function lumpBox(w, h, d, amt, seed, segs = [2, 3, 2]) {
  const geo = new THREE.BoxGeometry(w, h, d, ...segs), p = geo.attributes.position, key = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!key.has(k)) key.set(k, [hash(key.size, seed) - 0.5, hash(key.size, seed + 7) - 0.5, hash(key.size, seed + 13) - 0.5]);
    const j = key.get(k); p.setXYZ(i, p.getX(i) + j[0] * amt, p.getY(i) + j[1] * amt, p.getZ(i) + j[2] * amt);
  }
  geo.computeVertexNormals(); return geo;
}
function makeHand() {
  const skin = new THREE.MeshStandardMaterial({ color: 0xc41c12, emissive: 0x7a0c06, roughness: 0.7, metalness: 0, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x7a0e0a, emissive: 0x3a0402, roughness: 0.8, flatShading: true });
  const claw = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.4, metalness: 0.2, flatShading: true });
  const root = new THREE.Group(); // o punho; os dedos pendem para baixo (-y), as costas da mão viradas para a câmera (+z)
  const palm = new THREE.Mesh(lumpBox(0.98, 0.95, 0.34, 0.09, 3), skin); palm.position.set(0.02, -0.47, 0); root.add(palm);
  // nós dos dedos e verrugas nas costas da mão
  for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(lumpBox(0.16, 0.12, 0.12, 0.05, 20 + i, [1, 1, 1]), dark); k.position.set(0.06 - i * 0.15, -0.88, 0.15); root.add(k); }
  for (let i = 0; i < 7; i++) { const s = 0.04 + hash(i, 5) * 0.06, w = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), dark); w.position.set((hash(i, 6) - 0.5) * 0.6, -0.15 - hash(i, 7) * 0.6, 0.16); root.add(w); }
  // antebraço até fora da tela (sobe para a direita)
  const arm = new THREE.Mesh(lumpBox(0.62, 9, 0.5, 0.12, 9, [2, 12, 2]), skin); arm.geometry.translate(0, 4.5, 0); arm.rotation.z = -0.98; arm.position.y = -0.05; root.add(arm);
  // um dedo: cadeia de falanges, cada uma pivô da próxima; garra na ponta
  const finger = (x, z, lens, thick, seed) => {
    const base = new THREE.Group(); base.position.set(x, -0.9, z); root.add(base);
    const joints = []; let at = base;
    lens.forEach((len, i) => {
      const j = new THREE.Group(); if (i) j.position.y = -lens[i - 1]; at.add(j); joints.push(j);
      const seg = new THREE.Mesh(lumpBox(thick * (1 - i * 0.12), len, thick * (1 - i * 0.12), 0.05, seed + i, [1, 2, 1]), skin); seg.position.y = -len / 2; j.add(seg);
      at = j;
    });
    const c = new THREE.Mesh(new THREE.ConeGeometry(thick * 0.32, 0.22, 5), claw); c.rotation.x = Math.PI; c.position.y = -lens[lens.length - 1] - 0.09; at.add(c);
    const tip = new THREE.Object3D(); tip.position.y = -lens[lens.length - 1] - 0.08; at.add(tip);
    return { base, joints, tip };
  };
  // indicador e polegar saem da base da palma, lado a lado, e fecham um contra o outro (a pinça); os outros dobrados
  const index = finger(0.06, 0, [0.38, 0.3, 0.24], 0.2, 40);
  const thumb = finger(0.42, 0.04, [0.36, 0.3, 0.22], 0.23, 80);
  const fingers = [finger(-0.12, -0.02, [0.38, 0.3, 0.22], 0.2, 50), finger(-0.27, -0.02, [0.36, 0.28, 0.2], 0.19, 60), finger(-0.38, -0.02, [0.3, 0.22, 0.18], 0.16, 70)];
  // pose: open 0..1 (aberta para pegar) e grip 0..1 (pinça fechada); os outros dedos ficam dobrados para dentro
  const pose = (open, grip) => {
    const a = lerp(0.17, -0.38, open) + grip * 0.03;
    index.base.rotation.z = a; thumb.base.rotation.z = -a;
    index.joints[2].rotation.z = 0.12 + 0.15 * grip; thumb.joints[2].rotation.z = -0.12 - 0.15 * grip;
    fingers.forEach((f, i) => { f.base.rotation.x = -0.9 - i * 0.1; f.joints[1].rotation.x = -1.2; f.joints[2].rotation.x = -1.0; f.base.rotation.z = 0.05 * i; });
  };
  pose(0.3, 0);
  root.scale.setScalar(1.6);
  return { root, pose, index, thumb };
}

// ───────── a cena ─────────
export function buildEnding() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050101);
  scene.fog = new THREE.FogExp2(0x1c0303, 0.045);
  const camera = new THREE.PerspectiveCamera(CAM.fov, 16 / 9, 0.05, 200);
  scene.add(new THREE.HemisphereLight(0x3a1010, 0x050000, 0.35));

  // parede com o vão (4 blocos em volta), grossa: o vão tem fundo, onde fica a luz
  const wallMat = new THREE.MeshStandardMaterial({ map: grimeTex(1), color: 0x6a5555, roughness: 1 });
  wallMat.map.wrapS = wallMat.map.wrapT = THREE.RepeatWrapping; wallMat.map.repeat.set(6, 3);
  const T = 0.3, hw = DOOR.w / 2;
  const wb = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, T), wallMat); m.position.set(x, y, DOOR.z - T / 2); scene.add(m); };
  wb(30, 20, -15 - hw, 10); wb(30, 20, 15 + hw, 10); wb(DOOR.w, 20 - DOOR.h, 0, DOOR.h + (20 - DOOR.h) / 2);
  // a luz do vão (no fundo do batente) e o halo de névoa
  const light = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h), new THREE.MeshBasicMaterial({ map: doorTex(), color: new THREE.Color(1.5, 1.4, 1.4), toneMapped: false, fog: false }));
  light.position.set(0, DOOR.h / 2, DOOR.z - T + 0.01); scene.add(light);
  const halos = [[5.6, 0.75], [12, 0.35], [24, 0.16]].map(([s, o]) => {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 1.15), new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    h.position.set(0, DOOR.h * 0.5, DOOR.z + 0.05); h.userData.o = o; scene.add(h); return h;
  });
  // a porta que fecha no fim: uma chapa que desce por dentro do vão (fica escondida atrás da parede, em cima)
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(DOOR.w + 0.06, DOOR.h + 0.04, 0.05), new THREE.MeshStandardMaterial({ color: 0x0c0808, roughness: 1 }));
  shutter.position.set(0, DOOR.h * 1.5 + 0.05, DOOR.z - 0.18); scene.add(shutter);
  // luzes vermelhas: o vão acende a parede, o chão e o contorno do personagem
  const red = new THREE.PointLight(0xff2a1a, 18, 14, 1.4); red.position.set(0, 1.5, DOOR.z + 0.25); scene.add(red);
  const spill = new THREE.SpotLight(0xff3020, 40, 18, 0.62, 0.9, 1.3); spill.position.set(0, DOOR.h * 0.9, DOOR.z - 0.1); spill.target.position.set(0, 0, 3); scene.add(spill, spill.target);
  // a mão é vermelha e precisa aparecer: uma luz fraca vinda da câmera
  const front = new THREE.DirectionalLight(0xffc8b8, 0); front.position.set(2, 4, 14); scene.add(front);

  // chão molhado: espelho escurecido + película fosca por cima
  const mirror = new Reflector(new THREE.PlaneGeometry(60, 60), { textureWidth: 512, textureHeight: 512, color: 0x4a4242 });
  mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
  const film = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: grimeTex(2), color: 0x302626, roughness: 0.9, transparent: true, opacity: 0.55 }));
  film.material.map.wrapS = film.material.map.wrapT = THREE.RepeatWrapping; film.material.map.repeat.set(20, 20);
  film.rotation.x = -Math.PI / 2; film.position.y = 0.003; scene.add(film);

  // o personagem: silhueta (preto puro), cabelo curto e terno; de frente, fica difícil dizer se é homem ou mulher
  const person = new THREE.Group(); scene.add(person);
  const man = slimHands(model('business_man'));
  const dark = new THREE.MeshBasicMaterial({ color: 0x020101 });
  man.traverse((c) => { if (c.isMesh) { c.material = dark; c.frustumCulled = false; } });
  const bones = {}; man.traverse((b) => { if (b.isBone) bones[b.name] = b; });
  // ombros um pouco mais estreitos: a silhueta fica neutra
  for (const k of ['ShoulderL', 'ShoulderR']) bones[k]?.position.multiplyScalar(0.9);
  const mixer = new THREE.AnimationMixer(man), list = clips('business_man');
  const idle = list.find((k) => k.name.endsWith('|Idle_Neutral')) ?? list.find((k) => k.name.endsWith('|Idle'));
  if (idle) mixer.clipAction(idle).play();
  mixer.update(0);
  // altura medida já na pose parada (o esqueleto tem escala própria: precisa do cálculo "preciso")
  man.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(man, true), H = bb.max.y - bb.min.y;
  man.scale.setScalar(1.72 / H); man.position.y = -bb.min.y * (1.72 / H); person.add(man);
  const manBase = man.position.clone();
  const chest = bones.Chest, torso = bones.Torso, chest0 = chest?.position.clone();
  // a respiração mexe nestes ossos por cima do Idle: antes de cada quadro eles voltam ao repouso (senão acumula)
  const breathBones = ['Chest', 'Torso', 'ShoulderL', 'ShoulderR'].map((k) => bones[k]).filter(Boolean).map((b) => [b, b.quaternion.clone()]);
  const qTmp = new THREE.Quaternion(), X = V(1, 0, 0), Z = V(0, 0, 1);

  const hand = makeHand(); hand.root.visible = false; scene.add(hand.root);

  // ───────── interface: caixa de diálogo, créditos, PULAR ─────────
  const el = document.createElement('div'); el.id = 'ending'; el.className = 'end hidden';
  el.innerHTML = `<div class="end-box"><span class="end-box__corner"></span><p class="end-box__text"></p><i class="end-box__next" aria-hidden="true">▼</i></div>
    <div class="end-credits"><div class="end-credits__roll"></div></div>
    <p class="end-click">clique para voltar ao começo</p>
    <button class="end-skip" type="button">PULAR <kbd>ESC</kbd></button>`;
  document.body.appendChild(el);
  const box = el.querySelector('.end-box'), text = el.querySelector('.end-box__text'), roll = el.querySelector('.end-credits__roll'), clickMsg = el.querySelector('.end-click');

  // ───────── estado ─────────
  const zooms = FALA.filter((p) => p.zoom).length;
  const st = { on: false, phase: 'off', t: 0, page: -1, typing: null, stage: 0, zoomFrom: 0, zoomT: 1, breathe: 1, hT: 0, credT: 0, closeT: 0 };
  const api = { scene, camera, fade: 1, active: false };
  let opts = null;

  const camAt = (stage, out) => {
    // distância geométrica entre o começo (peito) e o fim (porta = doorShare da altura da tela)
    const dN = DOOR.h / (CAM.doorShare * 2 * Math.tan((CAM.fov / 2) * Math.PI / 180)) + DOOR.z;
    const k = zooms ? stage / zooms : 1;
    out.set(0, lerp(CAM.y0, CAM.yN, Math.sqrt(k)), CAM.d0 * Math.pow(dN / CAM.d0, k));
    return out;
  };
  const camP = V(), camQ = V(), look = V();

  // a página: monta os pedaços (texto do jogador, fala do monstro em runas, nome da empresa) e digita letra a letra
  function showPage(p) {
    const parts = [];
    if (p.monstro) {
      const [a, b] = p.t.split('{EMPRESA}');
      parts.push({ cls: 'end-rune', s: a });
      if (b !== undefined) { parts.push({ cls: 'end-name', s: opts.company }); parts.push({ cls: 'end-rune', s: b }); }
    } else parts.push({ cls: '', s: p.t });
    box.classList.toggle('is-monster', !!p.monstro); box.classList.remove('is-done');
    text.innerHTML = parts.map((x) => `<span class="${x.cls}"></span>`).join('');
    const spans = [...text.children], total = parts.reduce((n, x) => n + x.s.length, 0);
    st.typing = { parts, spans, total, shown: 0, acc: 0, cps: p.monstro ? CPS.monstro : CPS.eu, low: !!p.monstro, tick: 0 };
    box.classList.add('is-on');
  }
  function renderTyping() {
    const ty = st.typing; let left = Math.floor(ty.shown);
    ty.parts.forEach((x, i) => { const n = Math.min(x.s.length, Math.max(0, left)); ty.spans[i].innerHTML = esc(x.s.slice(0, n)).replace(/\n/g, '<br>'); left -= x.s.length; });
    if (ty.shown >= ty.total) box.classList.add('is-done');
  }
  function nextPage() {
    st.page++;
    if (st.page < FALA.length) {
      const p = FALA[st.page]; showPage(p);
      if (p.zoom) { st.zoomFrom = lerp(st.zoomFrom, st.stage, smooth(st.zoomT)); st.stage = Math.min(zooms, st.stage + 1); st.zoomT = 0; }
      return;
    }
    if (st.phase === 'text') { box.classList.remove('is-on'); st.typing = null; st.phase = 'hand'; st.hT = 0; st.hInit = false; hand.root.visible = true; return; }
  }
  function advance() {
    if (st.typing && st.typing.shown < st.typing.total) { st.typing.shown = st.typing.total; renderTyping(); return; }
    if (st.phase === 'text') return nextPage();
    if (st.phase === 'final') { box.classList.remove('is-on'); st.typing = null; startCredits(); }
  }
  function startCredits() {
    st.phase = 'credits'; st.credT = 0; fadeMusicTo('silence', 3000);
    const rows = (opts.stats ?? []).map(([k, v]) => `<li><span>${esc(k)}</span><i></i><b>${esc(v)}</b></li>`).join('');
    roll.innerHTML = `<h3>${esc(opts.company)}</h3><p class="end-credits__sub">relatório final da gestão</p><ul>${rows}</ul>
      <div class="end-credits__by">${CRIADO_POR.map((l, i) => `<p class="${i ? 'end-credits__name' : 'end-credits__label'}">${esc(l)}</p>`).join('')}</div>`;
    el.classList.add('is-credits'); roll.style.transform = `translateY(${window.innerHeight}px)`;
  }

  // entrada: ENTER ou clique esquerdo passa; ESC ou PULAR sai de vez. Nada aqui vaza para o resto do jogo.
  const onKey = (e) => {
    if (!api.active) return;
    e.preventDefault(); e.stopImmediatePropagation(); unlockAudio(); // (o jogo libera o som no 1º toque; aqui o toque não chega lá)
    if (e.repeat) return;
    if (e.key === 'Escape') return exit();
    if (e.key === 'Enter') advance();
  };
  const onDown = (e) => {
    if (!api.active) return;
    if (e.target.closest?.('.end-skip')) return;
    e.preventDefault(); e.stopImmediatePropagation(); unlockAudio();
    if (e.button !== 0) return;
    if (st.phase === 'dark' && st.closeT > 0.5) return exit();
    advance();
  };
  el.querySelector('.end-skip').addEventListener('click', (e) => { e.stopPropagation(); exit(); });
  function exit() {
    if (!api.active) return;
    api.active = false; st.phase = 'off';
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true);
    el.classList.add('hidden'); el.classList.remove('is-credits', 'is-dark'); box.classList.remove('is-on');
    opts?.onExit?.();
  }

  api.start = (o) => {
    opts = o; api.active = true; api.fade = 1;
    Object.assign(st, { phase: 'in', t: 0, page: -1, typing: null, stage: 0, zoomT: 1, zoomFrom: 0, breathe: 1, hT: 0, credT: 0, closeT: 0, ate: false });
    person.visible = true; person.position.set(0, 0, 0); person.rotation.set(0, 0, 0); man.position.copy(manBase);
    hand.root.visible = false; hand.pose(0.3, 0); shutter.position.y = DOOR.h * 1.5 + 0.05; setLight(1);
    el.classList.remove('hidden', 'is-credits', 'is-dark'); box.classList.remove('is-on'); roll.innerHTML = '';
    setMusicMode('ending'); // ambiência do final: do fade in até os créditos
    window.addEventListener('keydown', onKey, true); window.addEventListener('pointerdown', onDown, true);
    camAt(0, camP); camera.position.copy(camP);
  };
  /** testes: pula para a página i (o zoom já no passo certo); i = FALA.length começa a mão */
  api._goto = (i) => {
    const z = FALA.slice(0, i).filter((p) => p.zoom).length; st.stage = st.zoomFrom = z; st.zoomT = 1;
    st.phase = 'text'; st.page = i - 1; st.typing = null; nextPage();
  };
  api.resize = (aspect) => { camera.aspect = aspect; camera.updateProjectionMatrix(); };

  function setLight(k) {
    light.material.color.setRGB(1.5 * k, 1.4 * k, 1.4 * k); red.intensity = 18 * k; spill.intensity = 40 * k;
    halos.forEach((h) => { h.material.opacity = h.userData.o * k; });
  }

  // ───────── a mão: chega, pinça a cabeça e leva o personagem embora ─────────
  const HAND = { come: 2.8, open: [1.0, 2.5], wait: 0.45, grip: 0.4, jerk: 0.45, pull: 2.6 };
  const headW = V(), pinchL = V(), hpos = V(), tA = V(), tB = V(), offsetPH = V();
  function pinchPoint(out) { hand.root.updateMatrixWorld(true); hand.index.tip.getWorldPosition(tA); hand.thumb.tip.getWorldPosition(tB); return out.addVectors(tA, tB).multiplyScalar(0.5); }
  function updateHand(dt) {
    st.hT += dt; const h = st.hT, T0 = HAND.come, T1 = T0 + HAND.wait, T2 = T1 + HAND.grip, T3 = T2 + HAND.jerk, T4 = T3 + HAND.pull;
    if (!bones.Head) return;
    // onde a pinça tem que fechar: na cabeça (pose fechada calculada uma vez, no começo)
    if (!st.hInit) {
      st.hInit = true;
      man.updateMatrixWorld(true); bones.Head.getWorldPosition(headW); headW.y += 0.08;
      // o corpo passa a girar em volta da cabeça (é por ela que a mão o segura)
      person.position.copy(headW); man.position.copy(manBase).sub(headW);
      hand.root.position.set(0, 0, 0); hand.root.rotation.set(0, 0, 0); hand.pose(0, 1); pinchPoint(pinchL); // pinça em relação ao punho
      offsetPH.copy(headW).sub(pinchL); // punho na hora de pegar
      st.hFrom = offsetPH.clone().add(V(11.5, 8.5, 0.6)); st.hTo = offsetPH.clone().add(V(14, 11, 0.4));
    }
    const open = smooth((h - HAND.open[0]) / (HAND.open[1] - HAND.open[0])) * (1 - smooth((h - T1) / HAND.grip));
    const grip = smooth((h - T1) / HAND.grip);
    hand.pose(open, grip);
    front.intensity = 1.9 * smooth(h / 1.2);
    if (h < T0) { const k = smooth(h / T0); hpos.lerpVectors(st.hFrom, offsetPH, k); hpos.y += Math.sin(k * Math.PI) * 0.4 + (1 - k) * 0.2; hand.root.rotation.z = (1 - k) * 0.25; }
    else if (h < T2) hpos.copy(offsetPH).add(V(0, Math.sin((h - T0) * 3) * 0.02, 0));
    else if (h < T3) { const k = (h - T2) / HAND.jerk; hpos.copy(offsetPH).add(V(0.05 * k, 0.22 * Math.sin(k * Math.PI * 0.5), 0)); }
    else { const k = easeIn((h - T3) / HAND.pull); hpos.lerpVectors(offsetPH.clone().add(V(0.05, 0.22, 0)), st.hTo, k); hand.root.rotation.z = -0.12 * k; }
    hand.root.position.copy(hpos);
    // preso pela cabeça: o corpo segue a pinça e balança, as pernas pendem
    if (h >= T2) {
      const lift = V().subVectors(hpos, offsetPH);
      person.position.copy(headW).add(lift);
      const sw = h - T2; person.rotation.z = Math.sin(sw * 5.2) * 0.12 * Math.exp(-sw * 0.6) - Math.min(0.25, (h > T3 ? (h - T3) : 0) * 0.15);
      person.rotation.x = Math.sin(sw * 3.7) * 0.04;
    }
    st.breathe = h > T1 ? Math.max(0, st.breathe - dt * 3) : 1;
    if (h > T4) { hand.root.visible = false; person.visible = false; front.intensity = 0; st.phase = 'eat'; st.t = 0; playOnce('monsterEat'); }
  }

  api.timeScale = 1; // testes: câmera lenta
  api.update = (dt, t) => {
    if (!api.active) return;
    dt *= api.timeScale;
    st.t += dt;
    // entrada: a tela clareia; a primeira página vem logo depois
    if (st.phase === 'in') { api.fade = 1 - smooth(st.t / 2.6); if (st.t > 2.0) { st.phase = 'text'; nextPage(); } }
    // digitação
    const ty = st.typing;
    if (ty && ty.shown < ty.total) {
      const before = Math.floor(ty.shown); ty.shown = Math.min(ty.total, ty.shown + dt * ty.cps);
      const now = Math.floor(ty.shown);
      if (now > before) { const all = ty.parts.map((x) => x.s).join(''); for (let i = before; i < now; i++) if (/\S/.test(all[i]) && ty.tick++ % 2 === 0) { typeTick(ty.low); break; } }
      renderTyping();
    }
    // câmera: parada, só se afasta (com ease) quando uma página pede
    st.zoomT = Math.min(1, st.zoomT + dt / ZOOM_TIME);
    const zs = lerp(st.zoomFrom, st.stage, smooth(st.zoomT));
    camAt(zs, camP); camera.position.copy(camP); look.set(camP.x, camP.y, camP.z - 10); camera.lookAt(look);
    // respiração: o peito sobe e desce de leve, um pouco ofegante (o Idle do modelo por baixo)
    for (const [b, q] of breathBones) b.quaternion.copy(q);
    mixer.update(dt);
    if (chest && chest0) {
      const b = (Math.sin(t * Math.PI * 2 * 0.62) * 0.5 + 0.5) * st.breathe, b2 = Math.sin(t * Math.PI * 2 * 1.24) * 0.15 * st.breathe;
      chest.position.copy(chest0).multiplyScalar(1 + 0.03 * b + 0.01 * b2);
      chest.quaternion.multiply(qTmp.setFromAxisAngle(X, -0.035 * b));
      torso?.quaternion.multiply(qTmp.setFromAxisAngle(X, 0.012 * b));
      for (const [k, s] of [['ShoulderL', 1], ['ShoulderR', -1]]) bones[k]?.quaternion.multiply(qTmp.setFromAxisAngle(Z, s * 0.03 * b));
    }
    // a luz do vão pulsa um pouco (lâmpada velha)
    if (st.phase !== 'close' && st.phase !== 'dark') setLight(0.94 + Math.sin(t * 7.3) * 0.02 + (Math.random() < 0.01 ? -0.15 : 0));
    if (st.phase === 'hand') updateHand(dt);
    // o som do monstro; quando acaba, a última reticência
    if (st.phase === 'eat' && st.t > 10.5) { st.phase = 'final'; showPage(FINAL); }
    // créditos subindo de baixo para cima; no fim, a porta fecha
    if (st.phase === 'credits') {
      st.credT += dt; const vh = window.innerHeight, total = roll.offsetHeight + vh;
      const y = vh - st.credT * 46; roll.style.transform = `translateY(${y}px)`;
      if (st.credT * 46 > total) { el.classList.remove('is-credits'); st.phase = 'close'; st.closeT = 0; }
    }
    if (st.phase === 'close') {
      st.closeT += dt; const k = smooth(st.closeT / 3.2);
      shutter.position.y = lerp(DOOR.h * 1.5 + 0.05, DOOR.h / 2, k); setLight(1 - k);
      if (k >= 1) { st.phase = 'dark'; st.closeT = 0; el.classList.add('is-dark'); }
    }
    if (st.phase === 'dark') { st.closeT += dt; api.fade = Math.min(1, st.closeT / 1.5); }
  };
  return api;
}
