// Estúdio dos personagens (fora do jogo; só no build de desenvolvimento): http://localhost:5178/dist/estudio.html
// Bancada neutra para montar, inspecionar e validar os rivais. Palco cinza com grade, mesa de teste feita de caixas,
// câmeras de conferência (inclusive ortográficas), camadas de depuração (esqueleto, eixos, cápsulas, rastros das mãos,
// alvos, linhas antropométricas, malha transparente), teste de amplitude (ROM), tarefas de mesa e a tabela viva das
// articulações. Nada do cenário do jogo entra aqui: só a fachada ./character.js.
//
// Unidades do modelo (metros): pés em y = 0, o personagem na origem olhando para +Z, a esquerda dele é +X.
// "Espaço do personagem" = o espaço do pai de ch.root (o suporte do estúdio). A mesa, os rastros e os alvos são
// desenhados nesse espaço; fora da comparação ele coincide com o mundo.
//
// Automação: window.__STUDIO__ (no fim do arquivo). O relógio manual é determinístico: advance(s, h) chama
// ch.update(h) em passos fixos e desenha um quadro só, então a captura sai igual por mais lento que seja o render.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCharacter, BODIES } from './character.js';

// ===================================================================================== constantes
const STEP = 1 / 60;
const AUTO = navigator.webdriver || new URLSearchParams(location.search).has('auto'); // scripts: relógio manual, sem memória
const SAVE_KEY = 'bcbc.estudio.v1';
const DEG = 180 / Math.PI;

/** linhas antropométricas (fração da altura H) */
const GUIDES = [
  { f: 1.0, label: 'topo' },
  { f: 0.818, label: 'ombro' },
  { f: 0.630, label: 'cotovelo' },
  { f: 0.530, label: 'quadril / trocânter' },
  { f: 0.485, label: 'punho' },
  { f: 0.377, label: 'ponta dos dedos' },
];
/** medidas na pose atual: altura das juntas (média dos dois lados) ÷ H, comparada com a linha-guia */
const MEAS = [
  { label: 'ombro', f: 0.818, find: [/upper.?arm|uparm|ombro/i, /shoulder/i] },
  { label: 'cotovelo', f: 0.630, find: [/lower.?arm|fore.?arm|antebra|cotovelo|elbow/i] },
  { label: 'punho', f: 0.485, find: [/wrist|punho/i, /hand/i] },
  { label: 'quadril', f: 0.530, find: [/up.?leg|upper.?leg|thigh|coxa/i] },
  { label: 'ponta dos dedos', f: 0.377, tip: true },
];
const FINGER = /thumb|index|middle|ring|pinky|finger|polegar|indicador|anelar|m[ií]nimo|dedo/i;

/** mesa de teste: casas em duas fileiras de 5, carta padrão deitada (largura em x, altura em z) */
const CARD = { w: 0.063, h: 0.088 };
const SLOT_X = [-0.22, -0.11, 0, 0.11, 0.22]; // casa 1 = direita do personagem (−X) … casa 5 = esquerda (+X)
const ROW_DZ = [0.12, 0.26]; // fileira 0 = perto da borda, fileira 1 = longe
// Postura: sentado (padrão) ou em pé. Sentado, o tampo fica na altura do cotovelo relaxado (~0,40 H ≈ 74 cm para
// 1,86 m; Grandjean) e a frente do tronco a ~12 cm da borda; em pé, bancada alta (0,56 H) a 15 cm.
const POSTURE = { sentado: { seated: true, topFrac: 0.40, standOff: 0.12 }, empe: { seated: false, topFrac: 0.56, standOff: 0.15 } };
const TABLE_DEF = { ...POSTURE.sentado, edge: 0.18, depth: 0.70, width: 1.0, show: true };

const CAMS = [
  ['frente', 'frente', '1'], ['ladoE', 'lado esq.', '2'], ['ladoD', 'lado dir.', '3'], ['cima', 'cima', '4'],
  ['34', '3/4', '5'], ['maoD', 'mão dir.', '6'], ['maoE', 'mão esq.', '7'], ['jogador', 'jogador', '8'],
];
const CAM_ALIAS = {
  front: 'frente', lado: 'ladoE', ladoesquerdo: 'ladoE', esquerda: 'ladoE', left: 'ladoE', ladodireito: 'ladoD', direita: 'ladoD', right: 'ladoD',
  top: 'cima', topo: 'cima', '3/4': '34', tresquartos: '34', tres: '34', maodireita: 'maoD', maodir: 'maoD', handr: 'maoD',
  maoesquerda: 'maoE', maoesq: 'maoE', handl: 'maoE', player: 'jogador',
};
const OVERLAYS = [
  ['esqueleto', 'esqueleto', 'K'], ['eixos', 'eixos das juntas', 'E'], ['capsulas', 'cápsulas', 'C'], ['rastros', 'rastros das mãos', 'R'],
  ['alvos', 'alvos', 'A'], ['guias', 'linhas antropom.', 'G'], ['transparente', 'malha transparente', 'X'], ['grade', 'grade do chão', 'H'],
];
const OV_ALIAS = {
  skeleton: 'esqueleto', bones: 'esqueleto', frames: 'eixos', axes: 'eixos', capsules: 'capsulas', colisao: 'capsulas', trails: 'rastros', trail: 'rastros',
  targets: 'alvos', guides: 'guias', antropometria: 'guias', ghost: 'transparente', xray: 'transparente', mesh: 'transparente', grid: 'grade',
};
const LIGHTS = {
  neutra: { bg: 0xd5d8dc, floor: 0xcbced2, hemi: [0xffffff, 0xa7a299, 1.35], key: [0xffffff, 2.3, [2.2, 3.8, 3.0]], fill: 0.45, rim: 0.55, grid: [0xaeb3b9, 0x8f959c], guide: 0x39424e, exposure: 1.0 },
  noir: { bg: 0x222428, floor: 0x2b2e32, hemi: [0x8d97a3, 0x141414, 0.32], key: [0xfff1de, 4.2, [0.5, 3.4, 1.4]], fill: 0.1, rim: 1.1, grid: [0x3b3f45, 0x4b5057], guide: 0xc9d1da, exposure: 1.05 },
};
const SIDE_COL = { L: 0x2f7cf6, R: 0xe5483f, C: 0xd49a00, aux: 0x8a9099 }; // aux: osso sem peso na malha (raiz, alvos de polo…)

// ===================================================================================== utilidades
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, s) => a + (b - a) * s * s * (3 - 2 * s);
const num = (v, d = 3) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace('.', ',');
const signed = (v, d = 1) => (v < -0.5 * 10 ** -d ? '−' : '+') + num(Math.abs(v), d);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/]/g, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sideOfName = (n) => (/[a-z0-9_.]L$/.test(n) || /left|esq/i.test(n) ? 'L' : /[a-z0-9_.]R$/.test(n) || /right|dir/i.test(n) ? 'R' : null);
/** altura medida da malha (caixa exata, com a pele aplicada) logo ao carregar: referência quando ch.H não convence */
const measuredH = new WeakMap();
const plausibleH = (h) => h > 0.3 && h < 3;
/** H do personagem (ch.H); se vier fora do razoável, usa a altura medida e o HUD avisa */
const Hof = (ch) => (plausibleH(ch?.H) ? ch.H : measuredH.get(ch) ?? 1.85);
/** ponto em qualquer formato razoável: Vector3, [x,y,z], {x,y,z} ou {p|pos|position|target: …} */
function toV(p, out) {
  if (!p) return null;
  if (Array.isArray(p) || ArrayBuffer.isView(p)) return out.set(p[0], p[1], p[2]);
  if (typeof p.x === 'number') return out.set(p.x, p.y, p.z);
  return toV(p.p ?? p.pos ?? p.position ?? p.target, out);
}
const store = {
  load() { if (AUTO) return {}; try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; } },
  // no máximo uma gravação a cada 300 ms (o amortecimento da órbita dispara 'change' sem parar) e uma ao sair da página
  save(data) { if (AUTO) return; store.data = data; store.t ??= setTimeout(store.flush, 300); },
  flush() { store.t = null; if (!store.data) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(store.data())); } catch { /* cheio ou bloqueado */ } },
};
addEventListener('pagehide', () => store.flush());
const saved = store.load();

// ===================================================================================== estado
const st = {
  kind: saved.kind in BODIES ? saved.kind : 'homem',
  prop: saved.prop === 'original' ? 'original' : 'corrigido',
  compare: ['nao', 'lado', 'sobre'].includes(saved.compare) ? saved.compare : 'nao',
  extra: {}, // opções repassadas a loadCharacter (setBody)
  light: saved.light in LIGHTS ? saved.light : 'neutra',
  ov: Object.fromEntries(OVERLAYS.map(([id]) => [id, saved.ov?.[id] ?? id === 'grade'])),
  // mesa gravada antes da postura sentada existir: volta ao padrão (a altura antiga era de bancada em pé)
  table: { ...TABLE_DEF, ...(saved.table && 'seated' in saved.table ? saved.table : {}) },
  mode: ['pose', 'amplitude', 'tarefa'].includes(saved.mode) ? saved.mode : 'pose',
  task: { hand: 'R', slot: 3, row: 0, faceUp: true, ...saved.task },
  onlyBad: !!saved.onlyBad,
  speed: saved.speed > 0 ? saved.speed : 1,
};
const clock = { t: 0, running: !AUTO, frames: 0, renderMs: 0 };
let instances = [];
let primary = null;
let dirty = true;

// ===================================================================================== DOM
document.title = 'Estúdio · personagens';
const segBtns = (name, items) => `<div class="seg" data-seg="${name}">${items.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`;
const slider = (id, label, min, max, step) => `<div class="row"><span class="k">${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}"><span class="v" id="${id}V"></span></div>`;
document.body.insertAdjacentHTML('beforeend', `
<div id="app">
  <main id="stage">
    <canvas id="gl" tabindex="0"></canvas>
    <div id="labels"></div>
    <div class="hud tl"><span class="pill t1" id="hudA"></span><span class="pill t2" id="hudB"></span></div>
    <div class="hud bl"><span class="pill" id="hudClock"></span></div>
    <div class="hud br" id="hudLegend"></div>
    <div id="loading">carregando…</div>
    <button id="side-toggle" title="painel (P)">⟩</button>
  </main>
  <aside id="side">
    <header><h1>Estúdio <span>· personagens</span></h1><span class="ver">three r${THREE.REVISION}</span></header>
    <details data-sec="corpo" open><summary>Corpo</summary><div class="sec">
      <div class="row"><span class="k">corpo</span>${segBtns('body', Object.keys(BODIES).map((k) => [k, k]))}</div>
      <div class="row"><span class="k">proporções</span><select id="prop"><option value="original">original</option><option value="corrigido">corrigido</option></select></div>
      <div class="row"><span class="k">comparar</span>${segBtns('compare', [['nao', 'não'], ['lado', 'lado a lado'], ['sobre', 'sobrepostos']])}</div>
      <div class="info mono" id="bodyInfo"></div>
      <table class="meas" id="meas"></table>
      <div class="row btns"><button data-act="reload">recarregar</button><span class="note">medidas valem na pose de descanso</span></div>
    </div></details>
    <details data-sec="tempo" open><summary>Tempo <span class="aside" id="clockAside"></span></summary><div class="sec">
      <div class="row"><button id="playBtn" data-act="play" style="width:78px">▶ tocar</button><button data-act="step">+1 quadro</button><input id="speed" type="range" min="0.1" max="2" step="0.05"><span class="v" id="speedV"></span></div>
    </div></details>
    <details data-sec="camera" open><summary>Câmera</summary><div class="sec">
      <div class="grid4">${CAMS.map(([id, l, k]) => `<button data-cam="${id}" title="tecla ${k}">${l}</button>`).join('')}</div>
      <div class="row"><label class="chk" style="flex:1"><input type="checkbox" id="ortho"> ortográfica <kbd>O</kbd></label><span class="k" style="width:auto">luz</span>${segBtns('light', [['neutra', 'neutra'], ['noir', 'noir']])}</div>
    </div></details>
    <details data-sec="camadas" open><summary>Camadas</summary><div class="sec">
      <div class="chips">${OVERLAYS.map(([id, l, k]) => `<button data-ov="${id}">${l}<kbd>${k}</kbd></button>`).join('')}</div>
    </div></details>
    <details data-sec="mesa"><summary>Mesa de teste</summary><div class="sec">
      <div class="row"><span class="k">postura</span>${segBtns('posture', [['sentado', 'sentado'], ['empe', 'em pé']])}</div>
      <div class="row"><label class="chk" style="flex:1"><input type="checkbox" id="tShow"> mostrar a mesa <kbd>M</kbd></label><button data-act="tableReset">padrão</button></div>
      ${slider('tTop', 'tampo', 0.4, 0.7, 0.005)}
      ${slider('tEdge', 'borda', 0, 0.5, 0.005)}
      ${slider('tDepth', 'fundura', 0.4, 1.2, 0.01)}
      ${slider('tWidth', 'largura', 0.6, 1.6, 0.01)}
      ${slider('tStand', 'afastamento', 0, 0.4, 0.005)}
      <p class="note">tampo em fração de H; borda = z da borda de perto. Casas: fileiras em borda + 0,12 e + 0,26 m. Sentado, a cadeira sai das pernas do personagem (assento na altura da dobra do joelho).</p>
    </div></details>
    <details data-sec="modo" open><summary>Modo</summary><div class="sec">
      ${segBtns('mode', [['pose', 'pose'], ['amplitude', 'amplitude'], ['tarefa', 'tarefa']])}
      <div class="mode" data-mode="pose">
        <div class="row btns"><button data-pose="T">pose T</button><button data-pose="descanso">descanso</button></div>
        <p class="note">Poses estáticas para conferir o rig e as proporções.</p>
      </div>
      <div class="mode" data-mode="amplitude">
        <div class="row"><span class="k">articulação</span><select id="romJ"></select></div>
        <div class="row"><span class="k">grau</span><select id="romD"></select></div>
        <div class="bar big" id="romBar"><i class="rng"></i><i class="cf"></i><i class="z"></i><i class="tk"></i></div>
        <input id="romV" type="range" min="0" max="1" step="0.001">
        <div class="rom-scale"><span id="romMin"></span><span id="romVal"></span><span id="romMax"></span></div>
        <div class="row btns"><button data-act="sweep" id="sweepBtn">▶ animar</button><button data-act="romRest">repouso</button><button data-act="romClear">soltar tudo</button></div>
        <p class="note">animar: cada grau da articulação vai do repouso ao máximo, ao mínimo e volta (4 s por grau).</p>
      </div>
      <div class="mode" data-mode="tarefa">
        <div class="row"><span class="k">mão</span>${segBtns('hand', [['R', 'direita'], ['L', 'esquerda']])}</div>
        <div class="row"><span class="k">casa</span>${segBtns('slot', [1, 2, 3, 4, 5].map((i) => [i, i]))}</div>
        <div class="row"><span class="k">fileira</span>${segBtns('row', [[0, 'perto'], [1, 'longe']])}</div>
        <div class="row"><label class="chk"><input type="checkbox" id="faceUp"> carta virada para cima</label></div>
        <div class="row btns"><button data-act="reach">alcançar a casa</button><button data-act="card">jogar carta</button></div>
        <div class="row btns"><button data-act="again">repetir</button><button data-act="cancel">cancelar</button><button data-act="clearTrails">limpar rastros</button></div>
        <div class="info" id="taskStatus">—</div>
      </div>
    </div></details>
    <details data-sec="articulacoes" open><summary>Articulações <span class="aside counts" id="jsum"></span></summary><div class="sec">
      <div class="row"><label class="chk"><input type="checkbox" id="onlyBad"> só problemas</label><span class="note" style="margin-left:auto">clique num grau para testá-lo</span></div>
      <div id="jlist"></div>
    </div></details>
    <footer class="keys">
      <kbd>espaço</kbd> tocar/pausar · <kbd>→</kbd> +1 quadro · <kbd>1</kbd>–<kbd>8</kbd> câmeras · <kbd>O</kbd> ortográfica ·
      <kbd>N</kbd> luz noir · <kbd>P</kbd> painel · letras nas camadas
    </footer>
  </aside>
</div>`);
const app = $('app'), stageEl = $('stage');
for (const d of document.querySelectorAll('#side details')) if (saved.sec && d.dataset.sec in saved.sec) d.open = saved.sec[d.dataset.sec];
if (saved.side === false) app.classList.add('no-side');

// ===================================================================================== renderizador, palco e luz
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const fog = new THREE.Fog(0xd5d8dc, 10, 28);
scene.fog = fog;
const overlayRoot = new THREE.Group(); overlayRoot.name = 'estudio:camadas';
scene.add(overlayRoot);

// chão: plano grande (some na névoa) com grade de 10 cm e de 1 m
const floorMat = new THREE.MeshStandardMaterial({ color: 0xcbced2, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'estudio:chao';
scene.add(floor);
const gridGroup = new THREE.Group(); scene.add(gridGroup);
function buildGrids([c10, c1]) {
  for (const g of [...gridGroup.children]) { g.geometry.dispose(); g.material.dispose(); gridGroup.remove(g); }
  const g10 = new THREE.GridHelper(6, 60, c10, c10), g1 = new THREE.GridHelper(24, 24, c1, c1);
  g10.material.transparent = true; g10.material.opacity = 0.3; g10.position.y = 0.0006;
  g1.material.transparent = true; g1.material.opacity = 0.75; g1.position.y = 0.0012;
  gridGroup.add(g10, g1);
  // eixos na origem: +X (esquerda do personagem) e +Z (frente)
  const ax = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0.3, 0.002, 0), new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0, 0.002, 0.3)]),
    new THREE.LineBasicMaterial({ vertexColors: true }));
  ax.geometry.setAttribute('color', new THREE.Float32BufferAttribute([0.9, 0.2, 0.2, 0.9, 0.2, 0.2, 0.15, 0.4, 0.95, 0.15, 0.4, 0.95], 3));
  gridGroup.add(ax);
}

const hemi = new THREE.HemisphereLight(0xffffff, 0xa7a299, 1.35);
const key = new THREE.DirectionalLight(0xffffff, 2.3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 14 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025;
key.target.position.set(0, 0.85, 0.3);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.45); fill.position.set(-3, 2, 2);
const rim = new THREE.DirectionalLight(0xffffff, 0.55); rim.position.set(0.6, 3, -4);
scene.add(hemi, key, key.target, fill, rim);

function setLight(name) {
  const L = LIGHTS[name] ? name : 'neutra', P = LIGHTS[L];
  st.light = L;
  scene.background = new THREE.Color(P.bg); fog.color.set(P.bg);
  floorMat.color.set(P.floor);
  hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); hemi.intensity = P.hemi[2];
  key.color.set(P.key[0]); key.intensity = P.key[1]; key.position.copy(key.target.position).add(new THREE.Vector3(...P.key[2]));
  fill.intensity = P.fill; rim.intensity = P.rim;
  renderer.toneMappingExposure = P.exposure;
  buildGrids(P.grid);
  gridGroup.visible = st.ov.grade;
  for (const ins of instances) ins.insp.guideMat.color.set(P.guide);
  stageEl.classList.toggle('noir', L === 'noir');
  stageEl.style.background = '#' + new THREE.Color(P.bg).getHexString();
  paintSeg('light', L); persist(); updateHud(); dirty = true;
}

// ===================================================================================== rótulos presos a pontos 3D
const labels = new Set();
function addLabel(cls, text) {
  const el = document.createElement('div'); el.className = `lbl ${cls}`;
  const span = document.createElement('span'); span.textContent = text; el.append(span);
  $('labels').append(el);
  const L = { el, span, pos: new THREE.Vector3(), on: true, flip: false, set text(t) { if (span.textContent !== t) span.textContent = t; } };
  labels.add(L); return L;
}
function dropLabel(L) { L.el.remove(); labels.delete(L); }
const _lv = new THREE.Vector3();
function placeLabels() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  for (const L of labels) {
    _lv.copy(L.pos).project(cam);
    const show = L.on && _lv.z > -1 && _lv.z < 1 && Math.abs(_lv.x) < 1.2 && Math.abs(_lv.y) < 1.2;
    L.el.style.display = show ? '' : 'none';
    if (!show) continue;
    const x = (_lv.x + 1) / 2 * w;
    L.el.style.transform = `translate(${x.toFixed(1)}px,${((1 - _lv.y) / 2 * h).toFixed(1)}px)`;
    // perto da borda direita, o rótulo passa para o lado esquerdo do ponto
    const flip = !L.el.classList.contains('name') && !L.el.classList.contains('mid') && x + L.span.offsetWidth + 14 > w;
    if (flip !== L.flip) { L.flip = flip; L.el.classList.toggle('flip', flip); }
  }
}
const axisLabels = [addLabel('axis', '+X esq.'), addLabel('axis', '+Z frente')];
axisLabels[0].pos.set(0.31, 0.004, 0); axisLabels[1].pos.set(0, 0.004, 0.31);

// ===================================================================================== câmeras
const persp = new THREE.PerspectiveCamera(30, 1, 0.05, 90);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 90);
let cam = persp, orthoOn = false, orthoHalf = 1.1, camName = '34';
const controls = new OrbitControls(persp, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.18; controls.screenSpacePanning = true;
controls.minDistance = 0.08; controls.maxDistance = 30;
controls.addEventListener('change', () => { dirty = true; persist(); });
controls.addEventListener('start', () => { if (camName !== 'livre') { camName = 'livre'; paintCams(); updateHud(); } });
const ORTHO_DIST = 8;

function aspect() { return Math.max(1, stageEl.clientWidth) / Math.max(1, stageEl.clientHeight); }
function fitOrtho() {
  const a = aspect();
  Object.assign(ortho, { left: -orthoHalf * a, right: orthoHalf * a, top: orthoHalf, bottom: -orthoHalf });
  ortho.updateProjectionMatrix();
}
/** extensão horizontal da cena (para enquadrar a comparação lado a lado) */
function sceneSpan() { return st.compare === 'lado' ? 3.9 : 1.75; }
/** posição da mão (punho → meio dos dedos) do personagem principal */
function handPoint(side) {
  const insp = primary?.insp; if (!insp) return null;
  const w = insp.bones.find((b) => insp.side(b) === side && /wrist|punho/i.test(b.name) && !FINGER.test(b.name))
    ?? insp.bones.find((b) => insp.side(b) === side && /hand|m[aã]o/i.test(b.name) && !FINGER.test(b.name));
  if (!w) return null;
  const p = new THREE.Vector3().setFromMatrixPosition(w.matrixWorld);
  const tip = insp.bones.find((b) => insp.side(b) === side && /middle.*(2|mid)|medio.*2/i.test(b.name));
  if (tip) p.lerp(new THREE.Vector3().setFromMatrixPosition(tip.matrixWorld), 0.6);
  return p;
}
/** pré-ajustes: direção da câmera (do alvo para a câmera), alvo e extensão a enquadrar (altura h, largura w) */
function camPreset(name) {
  const H = Hof(primary?.ch), V = (x, y, z) => new THREE.Vector3(x, y, z), span = sceneSpan();
  switch (name) {
    // nas ortográficas a câmera fica exatamente na horizontal (o chão vira uma linha, nada de faixa de grade)
    case 'frente': return { dir: V(0, orthoOn ? 0 : 0.1, 1), target: V(0, 0.5 * H, 0.1), h: 1.18 * H, w: span };
    case 'ladoE': return { dir: V(1, orthoOn ? 0 : 0.1, 0), target: V(0, 0.5 * H, 0.3), h: 1.18 * H, w: 1.5 };
    case 'ladoD': return { dir: V(-1, orthoOn ? 0 : 0.1, 0), target: V(0, 0.5 * H, 0.3), h: 1.18 * H, w: 1.5 };
    case 'cima': return { dir: V(0, 1, 0.0015), target: V(0, 0, 0.3), h: 1.7, w: span };
    case 'maoD': case 'maoE': {
      const s = name === 'maoD' ? 'R' : 'L', sx = s === 'R' ? -1 : 1;
      const p = handPoint(s) ?? V(0.22 * sx, 0.5 * H, 0.25);
      return { dir: V(0.62 * sx, 0.45, 0.65), target: p, h: 0.42, w: 0.42 };
    }
    // quem está do outro lado da mesa: em pé, olhos na altura de quem está em pé; sentado, de quem está sentado
    case 'jogador': return st.table.seated
      ? { pos: V(0, 0.7 * H, 2.0), target: V(0, 0.47 * H, 0.3), fov: 46, h: 1.0 * H, w: span }
      : { pos: V(0, 1.1 * H, 2.2), target: V(0, 0.62 * H, 0.35), fov: 46, h: 1.3 * H, w: span };
    default: return { dir: V(0.82, 0.5, 1.05), target: V(0, 0.5 * H, 0.35), h: 1.28 * H, w: span * 1.1 };
  }
}
function resolveCam(name) {
  const n = norm(name);
  const hit = CAMS.find(([id]) => norm(id) === n);
  return hit ? hit[0] : CAM_ALIAS[n] ?? (n === '' ? '34' : null);
}
function setCam(name = '34', opts = {}) {
  let o = opts.ortho;
  if (typeof name === 'string' && /:(orto|ortho)$/i.test(name)) { o = true; name = name.replace(/:(orto|ortho)$/i, ''); }
  const id = resolveCam(name);
  if (!id) { console.warn(`estúdio: câmera desconhecida "${name}"`); return; }
  if (o !== undefined && !!o !== orthoOn) swapCamera(!!o);
  scene.updateMatrixWorld();
  const p = camPreset(id), a = aspect();
  const dir = (p.dir ?? p.pos.clone().sub(p.target)).normalize();
  if (orthoOn) {
    orthoHalf = Math.max(p.h / 2, p.w / 2 / a) * 1.04; ortho.zoom = 1; fitOrtho();
    ortho.position.copy(p.target).addScaledVector(dir, ORTHO_DIST);
  } else {
    persp.fov = p.fov ?? 30; persp.updateProjectionMatrix();
    if (p.pos) persp.position.copy(p.pos);
    else {
      const t = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
      persp.position.copy(p.target).addScaledVector(dir, Math.max(p.h / 2 / t, p.w / 2 / (t * a)) * 1.06);
    }
  }
  cam.up.set(0, 1, 0); cam.lookAt(p.target); controls.target.copy(p.target); controls.update();
  camName = id; paintCams(); updateHud(); dirty = true; persist();
}
/** troca perspectiva ↔ ortográfica mantendo o enquadramento */
function swapCamera(on) {
  const target = controls.target.clone();
  if (on) {
    const d = persp.position.distanceTo(target), dir = persp.position.clone().sub(target).normalize();
    orthoHalf = d * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)); ortho.zoom = 1; fitOrtho();
    ortho.position.copy(target).addScaledVector(dir, ORTHO_DIST); ortho.quaternion.copy(persp.quaternion);
    cam = ortho;
  } else {
    const dir = ortho.position.clone().sub(target).normalize();
    const d = (orthoHalf / ortho.zoom) / Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    persp.position.copy(target).addScaledVector(dir, d); persp.quaternion.copy(ortho.quaternion);
    cam = persp;
  }
  orthoOn = on;
  controls.object = cam; controls.update();
  scene.fog = orthoOn ? null : fog; // a névoa mediria a distância fixa da ortográfica
  $('ortho').checked = on;
  updateHud(); dirty = true; persist();
}
function setOrtho(on) { if (!!on !== orthoOn) swapCamera(!!on); }
function paintCams() { for (const b of document.querySelectorAll('[data-cam]')) b.classList.toggle('on', b.dataset.cam === camName); }

function resize() {
  const w = Math.max(1, stageEl.clientWidth), h = Math.max(1, stageEl.clientHeight);
  renderer.setSize(w, h, false);
  persp.aspect = w / h; persp.updateProjectionMatrix(); fitOrtho();
  dirty = true;
}
new ResizeObserver(resize).observe(stageEl);

// ===================================================================================== mesa de teste
function tableFor(H) {
  const s = st.table, top = s.topFrac * H, slots = [];
  for (const dz of ROW_DZ) for (const x of SLOT_X) slots.push({ x, z: s.edge + dz, w: CARD.w, h: CARD.h });
  return { top, edge: s.edge, depth: s.depth, width: s.width, slots };
}
const tableMats = {
  chair: new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.7 }),
  top: new THREE.MeshStandardMaterial({ color: 0xbbb5aa, roughness: 0.82 }),
  leg: new THREE.MeshStandardMaterial({ color: 0x5a5e65, roughness: 0.55, metalness: 0.15 }),
  slot: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }),
  slotOn: new THREE.MeshBasicMaterial({ color: 0xf0a020, transparent: true, opacity: 0.65, depthWrite: false }),
  line: new THREE.LineBasicMaterial({ color: 0x2b2f35, transparent: true, opacity: 0.85 }),
};
/** cadeira simples sob o personagem sentado (assento, encosto, pés), a partir de ch.stance.seat */
function buildChair(group, seat) {
  const add = (w, h, d, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tableMats.chair); o.position.set(x, y, z); o.rotation.x = rx; group.add(o); return o; };
  const T = 0.04, w = seat.width, z0 = seat.back - 0.02, z1 = seat.front, d = z1 - z0, zc = (z0 + z1) / 2;
  add(w, T, d, 0, seat.top - T / 2, zc);
  const legH = seat.top - T;
  for (const sx of [-1, 1]) for (const z of [z0 + 0.03, z1 - 0.03]) add(0.035, legH, 0.035, sx * (w / 2 - 0.03), legH / 2, z);
  // encosto inclinado ~8° para trás, começando um palmo acima do assento
  const bh = 0.36, by = seat.top + 0.12 + bh / 2;
  add(w * 0.92, bh, 0.03, 0, by, z0 - 0.015 - Math.sin(0.14) * (by - seat.top) * 0.5, -0.14);
  for (const sx of [-1, 1]) add(0.03, 0.12 + bh, 0.03, sx * (w / 2 - 0.05), seat.top + (0.12 + bh) / 2, z0 - 0.02, -0.07);
}
function buildTableMesh(group, tb, { seat = null, show = true } = {}) {
  for (const o of [...group.children]) { o.geometry?.dispose(); group.remove(o); }
  if (seat) buildChair(group, seat);
  if (!show) { group.userData.slots = []; group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return; }
  const T = 0.03, top = new THREE.Mesh(new THREE.BoxGeometry(tb.width, T, tb.depth), tableMats.top);
  top.position.set(0, tb.top - T / 2, tb.edge + tb.depth / 2);
  group.add(top);
  const legH = Math.max(0.01, tb.top - T), legGeo = new THREE.BoxGeometry(0.045, legH, 0.045);
  for (const sx of [-1, 1]) for (const z of [tb.edge + 0.05, tb.edge + tb.depth - 0.05]) {
    const leg = new THREE.Mesh(legGeo, tableMats.leg); leg.position.set(sx * (tb.width / 2 - 0.05), legH / 2, z); group.add(leg);
  }
  group.userData.slots = tb.slots.map((s) => {
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), tableMats.slot);
    fill.rotation.x = -Math.PI / 2; fill.position.set(s.x, tb.top + 0.0008, s.z);
    const hw = s.w / 2, hh = s.h / 2, y = tb.top + 0.0012;
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(s.x - hw, y, s.z - hh), new THREE.Vector3(s.x + hw, y, s.z - hh), new THREE.Vector3(s.x + hw, y, s.z + hh), new THREE.Vector3(s.x - hw, y, s.z + hh)]), tableMats.line);
    group.add(fill, edge);
    return fill;
  });
  group.traverse((o) => { if (o.isMesh && o.material !== tableMats.slot) { o.castShadow = true; o.receiveShadow = true; } });
}
function paintSlots() {
  const idx = st.mode === 'tarefa' ? st.task.row * 5 + (st.task.slot - 1) : -1;
  for (const ins of instances) (ins.tableGroup.userData.slots ?? []).forEach((m, i) => { m.material = i === idx ? tableMats.slotOn : tableMats.slot; });
  dirty = true;
}
/** recalcula a mesa de cada instância, redesenha e avisa o personagem (setStance) */
function applyTable() {
  for (const ins of instances) {
    ins.table = tableFor(Hof(ins.ch));
    ins.ch.setStance?.({ table: st.table.show ? ins.table : null, standOff: st.table.standOff, seated: st.table.seated });
    buildTableMesh(ins.tableGroup, ins.table, { seat: ins.ch.stance?.seat ?? null, show: st.table.show });
    ins.tableGroup.visible = st.table.show || st.table.seated;
  }
  paintSlots(); syncTableUI(); persist(); dirty = true;
}
function setTable(partial = {}) {
  const p = { ...partial };
  if ('top' in p) { p.topFrac = p.top / Hof(primary?.ch); delete p.top; }
  if ('visible' in p) { p.show = p.visible; delete p.visible; }
  for (const k of Object.keys(p)) if (!(k in TABLE_DEF)) delete p[k];
  Object.assign(st.table, p);
  applyTable();
  return primary?.table ?? tableFor(1.85);
}

// ===================================================================================== camadas de depuração (por instância)
const AXIS_COL = [[1, 0.23, 0.19], [0.2, 0.78, 0.35], [0.04, 0.52, 1]];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const overlayMat = (o = {}) => ({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...o });
const dynLine = (n, mat, Kind = THREE.LineSegments) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const l = new Kind(g, mat); l.frustumCulled = false; l.renderOrder = 20; return l;
};

class Inspector {
  constructor(ins) {
    this.ins = ins;
    const root = ins.ch.root;
    root.updateMatrixWorld(true);
    this.bones = []; root.traverse((o) => { if (o.isBone) this.bones.push(o); });
    const B = this.bones, wp = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
    // ossos que deformam a malha (têm peso em algum vértice); os outros são auxiliares e saem em cinza
    this.deform = new Set(); const bind = new Map();
    root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.skeleton) return;
      const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, used = new Set();
      if (si && sw) for (let i = 0; i < si.count; i++) {
        if (sw.getX(i) > 1e-4) used.add(si.getX(i)); if (sw.getY(i) > 1e-4) used.add(si.getY(i));
        if (sw.getZ(i) > 1e-4) used.add(si.getZ(i)); if (sw.getW(i) > 1e-4) used.add(si.getW(i));
      }
      for (const k of used) if (o.skeleton.bones[k]) this.deform.add(o.skeleton.bones[k]);
      o.skeleton.bones.forEach((b, k) => { if (!bind.has(b)) bind.set(b, new THREE.Vector3().setFromMatrixPosition(_m.copy(o.skeleton.boneInverses[k]).invert())); });
    });
    if (!this.deform.size) for (const b of B) this.deform.add(b);
    // lado: pelo nome (…L / …R, Left/Right); sem nome de lado, pelo x da pose de ligação (+X = esquerda)
    const bys = [...bind.values()].map((v) => v.y), span = bys.length ? Math.max(...bys) - Math.min(...bys) || 1 : 1;
    this.sides = new Map(B.map((b) => {
      let sd = sideOfName(b.name);
      const v = bind.get(b);
      if (!sd && v && Math.abs(v.x) > 0.03 * span) sd = v.x > 0 ? 'L' : 'R';
      return [b, sd];
    }));
    this.aux = (b) => !this.deform.has(b);
    this.len = B.map((b) => {
      const c = b.children.find((k) => k.isBone);
      return c ? wp(b).distanceTo(wp(c)) : b.parent?.isBone ? wp(b).distanceTo(wp(b.parent)) * 0.5 : 0.05;
    });
    // esqueleto: um segmento por osso com pai osso, na cor do lado (esq. azul, dir. vermelho, centro âmbar)
    this.segs = B.filter((b) => b.parent?.isBone);
    this.skel = dynLine(this.segs.length * 2, new THREE.LineBasicMaterial(overlayMat({ vertexColors: true })));
    const col = new Float32Array(this.segs.length * 6), c = new THREE.Color();
    const colOf = (b) => SIDE_COL[this.aux(b) ? 'aux' : this.side(b) ?? 'C'];
    this.segs.forEach((b, i) => { c.set(this.aux(b.parent) ? SIDE_COL.aux : colOf(b)); col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6); });
    this.skel.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.joints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicMaterial(overlayMat()), B.length);
    this.joints.frustumCulled = false; this.joints.renderOrder = 21;
    B.forEach((b, i) => this.joints.setColorAt(i, c.set(colOf(b)).multiplyScalar(0.85)));
    // raio das esferas em pixels (constante na tela): juntas grandes 4,5 px, dedos e auxiliares 3 px
    this.px = B.map((b) => (this.aux(b) || FINGER.test(b.name) ? 3 : 4.5));
    // eixos locais (X vermelho, Y verde, Z azul)
    this.frames = dynLine(B.length * 6, new THREE.LineBasicMaterial(overlayMat({ vertexColors: true, opacity: 0.95 })));
    const fc = new Float32Array(B.length * 18);
    for (let i = 0; i < B.length; i++) for (let k = 0; k < 3; k++) { fc.set(AXIS_COL[k], i * 18 + k * 6); fc.set(AXIS_COL[k], i * 18 + k * 6 + 3); }
    this.frames.geometry.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    this.axisLen = this.len.map((l) => clamp(l * 0.45, 0.014, 0.06));
    // cápsulas de colisão (ch.body.capsules), em arame
    this.capGroup = new THREE.Group(); this.capSrc = null; this.capLen = -1;
    this.capMat = new THREE.LineBasicMaterial(overlayMat({ color: 0x0f9b8e, opacity: 0.6 }));
    // rastros das mãos e alvos: no espaço do personagem (filhos do suporte). Cada amostra do rastro vira um ponto
    // (o espaçamento mostra a velocidade da mão); cada alvo, uma cruz 3D com um ponto no centro.
    const trailOf = (color) => {
      const line = dynLine(4096, new THREE.LineBasicMaterial(overlayMat({ color, opacity: 0.85 })), THREE.Line);
      const dots = new THREE.Points(line.geometry, new THREE.PointsMaterial(overlayMat({ color, size: 4, sizeAttenuation: false })));
      dots.frustumCulled = false; dots.renderOrder = 22; line.add(dots);
      return line;
    };
    this.trail = { L: trailOf(SIDE_COL.L), R: trailOf(SIDE_COL.R) };
    this.targets = dynLine(128 * 6, new THREE.LineBasicMaterial(overlayMat({ vertexColors: true })));
    this.targets.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(128 * 18), 3).setUsage(THREE.DynamicDrawUsage));
    this.targetDots = dynLine(128, new THREE.PointsMaterial(overlayMat({ vertexColors: true, size: 7, sizeAttenuation: false })), THREE.Points);
    this.targetDots.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(128 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.targets.add(this.targetDots);
    // linhas antropométricas: horizontais, sempre de frente para a câmera, na altura f·H
    this.guideMat = new THREE.LineDashedMaterial(overlayMat({ color: LIGHTS[st.light].guide, dashSize: 0.025, gapSize: 0.016, opacity: 0.8 }));
    this.guides = dynLine(GUIDES.length * 2, this.guideMat);
    const ld = new Float32Array(GUIDES.length * 2); GUIDES.forEach((_, i) => { ld[i * 2 + 1] = 1.4; });
    this.guides.geometry.setAttribute('lineDistance', new THREE.BufferAttribute(ld, 1));
    this.guideLabels = [];
    overlayRoot.add(this.skel, this.joints, this.frames, this.capGroup, this.guides);
    ins.holder.add(this.trail.L, this.trail.R, this.targets);
  }
  side(b) { return this.sides.get(b); }
  setGuideLabels(on) {
    if (on && !this.guideLabels.length) this.guideLabels = GUIDES.map(() => addLabel('guide', ''));
    if (!on) { this.guideLabels.forEach(dropLabel); this.guideLabels = []; }
  }
  update() {
    const ov = st.ov, B = this.bones;
    this.skel.visible = this.joints.visible = ov.esqueleto;
    this.frames.visible = ov.eixos;
    this.capGroup.visible = ov.capsulas;
    this.trail.L.visible = this.trail.R.visible = ov.rastros;
    this.targets.visible = ov.alvos;
    this.guides.visible = ov.guias && !this.ins.tint;
    if (ov.esqueleto) {
      const pos = this.skel.geometry.attributes.position;
      this.segs.forEach((b, i) => { _a.setFromMatrixPosition(b.parent.matrixWorld); _b.setFromMatrixPosition(b.matrixWorld); pos.setXYZ(i * 2, _a.x, _a.y, _a.z); pos.setXYZ(i * 2 + 1, _b.x, _b.y, _b.z); });
      pos.needsUpdate = true;
      const vh = Math.max(1, stageEl.clientHeight), camPos = cam.position;
      const k = cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom / vh : 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / vh;
      B.forEach((b, i) => {
        _p.setFromMatrixPosition(b.matrixWorld);
        _s.setScalar(this.px[i] * (cam.isOrthographicCamera ? k : k * Math.max(0.05, camPos.distanceTo(_p))));
        this.joints.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
      });
      this.joints.instanceMatrix.needsUpdate = true;
    }
    if (ov.eixos) {
      const pos = this.frames.geometry.attributes.position, e = _m.elements;
      B.forEach((b, i) => {
        _m.copy(b.matrixWorld); _p.setFromMatrixPosition(_m);
        for (let k = 0; k < 3; k++) {
          _a.set(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]).normalize().multiplyScalar(this.axisLen[i]).add(_p);
          pos.setXYZ(i * 6 + k * 2, _p.x, _p.y, _p.z); pos.setXYZ(i * 6 + k * 2 + 1, _a.x, _a.y, _a.z);
        }
      });
      pos.needsUpdate = true;
    }
    if (ov.capsulas) this.updateCapsules();
    const dbg = this.ins.ch.debug;
    if (ov.rastros) for (const s of ['L', 'R']) {
      const pts = dbg?.trail?.[s] ?? [], line = this.trail[s], pos = line.geometry.attributes.position, cap = pos.count;
      const from = Math.max(0, pts.length - cap); let n = 0;
      for (let i = from; i < pts.length; i++) if (toV(pts[i], _a)) pos.setXYZ(n++, _a.x, _a.y, _a.z);
      line.geometry.setDrawRange(0, n); pos.needsUpdate = true;
    }
    if (ov.alvos) {
      const list = dbg?.targets ?? [], pos = this.targets.geometry.attributes.position, colA = this.targets.geometry.attributes.color, c = new THREE.Color();
      const dPos = this.targetDots.geometry.attributes.position, dCol = this.targetDots.geometry.attributes.color;
      let n = 0, m = 0;
      for (const t of list.slice(-128)) {
        if (!toV(t, _a)) continue;
        c.set(t?.color ?? 0xd11fd1); const r = t?.size ?? 0.035;
        dPos.setXYZ(m, _a.x, _a.y, _a.z); dCol.setXYZ(m++, c.r, c.g, c.b);
        for (let k = 0; k < 3; k++) {
          _b.set(k === 0 ? r : 0, k === 1 ? r : 0, k === 2 ? r : 0);
          pos.setXYZ(n, _a.x - _b.x, _a.y - _b.y, _a.z - _b.z); colA.setXYZ(n++, c.r, c.g, c.b);
          pos.setXYZ(n, _a.x + _b.x, _a.y + _b.y, _a.z + _b.z); colA.setXYZ(n++, c.r, c.g, c.b);
        }
      }
      this.targets.geometry.setDrawRange(0, n); pos.needsUpdate = colA.needsUpdate = true;
      this.targetDots.geometry.setDrawRange(0, m); dPos.needsUpdate = dCol.needsUpdate = true;
    }
    if (this.guides.visible) {
      const pos = this.guides.geometry.attributes.position, H = Hof(this.ins.ch), half = 0.7;
      _c.setFromMatrixColumn(cam.matrixWorld, 0); _c.y = 0;
      if (_c.lengthSq() < 1e-6) _c.set(1, 0, 0); _c.normalize();
      _p.setFromMatrixPosition(this.ins.holder.matrixWorld);
      // fora da comparação lado a lado, centra as linhas no alvo da câmera (rótulos não fogem da tela nas laterais)
      if (st.compare !== 'lado') _p.addScaledVector(_c, _b.copy(controls.target).sub(_p).dot(_c));
      GUIDES.forEach((g, i) => {
        _a.copy(_p).addScaledVector(_c, -half); _a.y = g.f * H;
        _b.copy(_p).addScaledVector(_c, half); _b.y = g.f * H;
        pos.setXYZ(i * 2, _a.x, _a.y, _a.z); pos.setXYZ(i * 2 + 1, _b.x, _b.y, _b.z);
        const L = this.guideLabels[i];
        if (L) {
          // lado a lado: rótulos centrados no vão entre os dois corpos; senão, na ponta direita da linha
          if (st.compare === 'lado') L.pos.set(0, g.f * H, 0); else L.pos.copy(_b);
          L.text = `${g.label} ${num(g.f, 3)}·H · ${num(g.f * H, 3)} m`;
        }
      });
      pos.needsUpdate = true;
    }
  }
  /** cápsulas: { bone: nome|Bone, a?: [x,y,z], b?: [x,y,z], r|radius, length?, axis? } no referencial do osso (sem escala), em metros */
  updateCapsules() {
    const list = this.ins.ch.body?.capsules;
    if (list !== this.capSrc || (list?.length ?? 0) !== this.capLen) {
      for (const o of [...this.capGroup.children]) { o.geometry.dispose(); this.capGroup.remove(o); }
      this.capSrc = list; this.capLen = list?.length ?? 0;
      const byName = new Map(this.bones.map((b) => [b.name, b]));
      for (const c of list ?? []) {
        const bone = typeof c.bone === 'string' ? byName.get(c.bone) ?? this.ins.ch.bones?.[c.bone] : c.bone;
        if (!bone) continue;
        const r = c.r ?? c.radius ?? 0.04, A = new THREE.Vector3(), Bv = new THREE.Vector3();
        if (c.a && c.b) { toV(c.a, A); toV(c.b, Bv); } else { const ax = { x: 0, y: 1, z: 2 }[c.axis ?? 'y']; const L = c.length ?? c.height ?? 0.2; Bv.setComponent(ax, L); }
        const len = A.distanceTo(Bv);
        const geo = new THREE.EdgesGeometry(new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 3, 10), 1);
        const o = new THREE.LineSegments(geo, this.capMat); o.matrixAutoUpdate = false; o.frustumCulled = false; o.renderOrder = 19;
        const local = new THREE.Matrix4().compose(A.clone().add(Bv).multiplyScalar(0.5),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), len > 1e-6 ? Bv.clone().sub(A).normalize() : new THREE.Vector3(0, 1, 0)), _one);
        o.userData = { bone, local };
        this.capGroup.add(o);
      }
    }
    for (const o of this.capGroup.children) {
      o.userData.bone.matrixWorld.decompose(_p, _q, _s);
      // os pais (capGroup, overlayRoot) são identidade: grava o matrixWorld já, sem esperar o próximo quadro
      o.matrix.compose(_p, _q, _one).multiply(o.userData.local); o.matrixWorld.copy(o.matrix);
    }
  }
  dispose() {
    for (const o of [this.skel, this.joints, this.frames, this.guides, this.trail.L, this.trail.R, this.targets, this.targetDots]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); }
    for (const s of ['L', 'R']) this.trail[s].children[0]?.material.dispose();
    for (const o of this.capGroup.children) o.geometry.dispose();
    this.capGroup.removeFromParent(); this.capMat.dispose();
    this.setGuideLabels(false);
  }
}

// ===================================================================================== personagens
const ghostCache = new Map();
const ghostOf = (m) => {
  if (Array.isArray(m)) return m.map(ghostOf);
  if (!ghostCache.has(m)) { const g = m.clone(); g.transparent = true; g.opacity = 0.3; g.depthWrite = true; ghostCache.set(m, g); }
  return ghostCache.get(m);
};
const baseMat = new WeakMap(); // malha → material original do personagem
const tintMat = new THREE.MeshBasicMaterial({ color: 0x2f7cf6, transparent: true, opacity: 0.22, depthWrite: false });

class Instance {
  constructor(ch, { prop, x = 0, tint = false }) {
    this.ch = ch; this.prop = prop; this.tint = tint; this.handle = null; this.table = null;
    this.holder = new THREE.Group(); this.holder.name = `estudio:${prop}`; this.holder.position.x = x;
    this.holder.add(ch.root);
    this.tableGroup = new THREE.Group(); this.tableGroup.name = 'estudio:mesa'; this.holder.add(this.tableGroup);
    scene.add(this.holder);
    this.holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ch.root, true);
    measuredH.set(ch, box.isEmpty() ? 1.85 : box.max.y - this.holder.position.y);
    this.meshes = []; ch.root.traverse((o) => { if (o.isMesh) { this.meshes.push(o); if (!baseMat.has(o)) baseMat.set(o, o.material); } });
    this.insp = new Inspector(this);
    this.nameLabel = null;
  }
  applyLook() {
    for (const o of this.meshes) {
      const base = baseMat.get(o);
      o.material = this.tint ? tintMat : st.ov.transparente ? ghostOf(base) : base;
      o.castShadow = !this.tint;
    }
  }
  dispose() {
    this.handle?.cancel?.();
    this.insp.dispose();
    if (this.nameLabel) dropLabel(this.nameLabel);
    for (const o of [...this.tableGroup.children]) o.geometry?.dispose();
    this.holder.removeFromParent();
  }
}

let loadToken = 0, booted = false;
const optsFor = (prop) => (prop === 'original' ? { ...st.extra, proportions: null } : { ...st.extra });
/** (re)carrega o corpo atual; na comparação, 'original' fica à esquerda da tela (−X) e 'corrigido' à direita */
async function loadBodies() {
  const token = ++loadToken;
  $('loading').className = ''; $('loading').textContent = `carregando ${st.kind}…`;
  const plan = st.compare === 'nao' ? [{ prop: st.prop, x: 0 }]
    : st.compare === 'lado' ? [{ prop: 'original', x: -0.95 }, { prop: 'corrigido', x: 0.95 }]
      : [{ prop: st.prop, x: 0 }, { prop: st.prop === 'original' ? 'corrigido' : 'original', x: 0, tint: true }];
  let chars;
  try {
    chars = await Promise.all(plan.map((p) => loadCharacter(st.kind, optsFor(p.prop))));
  } catch (err) {
    if (token !== loadToken) return null;
    $('loading').className = 'err'; $('loading').textContent = `falha ao carregar "${st.kind}":\n${err?.stack ?? err}`;
    throw err;
  }
  if (token !== loadToken) return null; // outro carregamento começou depois
  stopSweep();
  for (const ins of instances) ins.dispose();
  instances = chars.map((ch, i) => new Instance(ch, plan[i]));
  primary = instances.find((ins) => !ins.tint && ins.prop === st.prop) ?? instances[0];
  if (st.compare === 'lado') for (const ins of instances) { ins.nameLabel = addLabel('name', ins.prop); }
  for (const ins of instances) ins.applyLook();
  setGuideLabelOwner();
  clock.t = 0; clock.frames = 0;
  applyTable();
  if (st.mode === 'amplitude') buildRomSelects();
  jointsUI.key = '';
  bodyInfo();
  $('loading').className = 'off';
  paintSeg('body', st.kind); paintSeg('compare', st.compare); $('prop').value = st.prop;
  if (booted && camName !== 'livre') setCam(camName); // reenquadra (a comparação muda a largura da cena)
  persist(); updateHud(); refreshPanels(true); dirty = true;
  return primary.ch;
}
/** rótulos das linhas-guia só na instância mais à direita da tela (evita rótulos repetidos) */
function setGuideLabelOwner() {
  const owner = instances.filter((i) => !i.tint).sort((a, b) => b.holder.position.x - a.holder.position.x)[0];
  for (const ins of instances) ins.insp.setGuideLabels(st.ov.guias && ins === owner);
  for (const L of owner?.insp.guideLabels ?? []) L.el.classList.toggle('mid', st.compare === 'lado');
}
function setBody(kind = st.kind, opts) {
  if (!(kind in BODIES)) console.warn(`estúdio: corpo desconhecido "${kind}" (passando adiante mesmo assim)`);
  st.kind = kind;
  if (opts) {
    const { compare, ...extra } = opts;
    if (compare !== undefined) st.compare = compare === true ? 'lado' : compare === false ? 'nao' : compare;
    if ('proportions' in extra) {
      if (extra.proportions === null) { st.prop = 'original'; delete extra.proportions; } else st.prop = 'corrigido';
    }
    st.extra = extra;
  }
  return loadBodies();
}
function setCompare(mode) { st.compare = mode === true ? 'lado' : mode === false ? 'nao' : mode; return loadBodies(); }

function bodyInfo() {
  const ch = primary.ch, insp = primary.insp;
  let tris = 0; for (const o of primary.meshes) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
  const warn = hWarning(ch);
  $('bodyInfo').innerHTML = `H ${num(Hof(ch), 3)} m · ${insp.bones.length} ossos · ${primary.meshes.length} malhas · ${(tris / 1000).toFixed(1).replace('.', ',')} mil triângulos`
    + (warn ? `<br><span class="bad-t">${esc(warn)}</span>` : '');
}
/** ch.H muito diferente da altura medida (ou ausente) */
function hWarning(ch) {
  const m = measuredH.get(ch);
  if (!plausibleH(ch?.H)) return `ch.H = ${ch?.H == null ? '—' : num(ch.H, 3)} m não é plausível; usando a altura medida da malha (${num(m, 3)} m)`;
  if (m && Math.abs(ch.H - m) / m > 0.04) return `ch.H = ${num(ch.H, 3)} m difere da altura medida na pose atual (${num(m, 3)} m)`;
  return '';
}
/** altura de cada referência ÷ H, na pose atual */
function measure(ins) {
  const insp = ins.insp, H = Hof(ins.ch), baseY = ins.holder.position.y;
  const y = (b) => _a.setFromMatrixPosition(b.matrixWorld).y - baseY;
  return MEAS.map((m) => {
    const vals = [];
    for (const s of ['L', 'R']) {
      const mine = insp.bones.filter((b) => insp.side(b) === s);
      if (m.tip) { const f = mine.filter((b) => FINGER.test(b.name)); if (f.length) vals.push(Math.min(...f.map(y))); continue; }
      for (const re of m.find) { const b = mine.find((k) => re.test(k.name) && !FINGER.test(k.name)); if (b) { vals.push(y(b)); break; } }
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length / H : null;
  });
}
function paintMeasures() {
  const list = instances.filter((i) => !i.tint || st.compare === 'sobre');
  const rows = list.map(measure);
  const head = `<tr><th>na pose atual</th><th>alvo</th>${list.map((i) => `<th>${list.length > 1 ? esc(i.prop) : 'medido'}</th>`).join('')}</tr>`;
  const body = MEAS.map((m, k) => `<tr><td>${m.label}</td><td>${num(m.f, 3)}</td>${rows.map((r) => {
    const v = r[k]; if (v == null) return '<td>—</td>';
    const d = v - m.f, cls = Math.abs(d) < 0.012 ? 'ok-t' : Math.abs(d) < 0.03 ? 'warn-t' : 'bad-t';
    return `<td class="${cls}" title="Δ ${signed(d, 3)}">${num(v, 3)}</td>`;
  }).join('')}</tr>`).join('');
  const html = head + body;
  if ($('meas').innerHTML !== html) $('meas').innerHTML = html;
}

// ===================================================================================== modos: pose, amplitude (ROM), tarefa
function setMode(name = 'pose', opts = {}) {
  const prev = st.mode;
  if (!['pose', 'amplitude', 'tarefa'].includes(name)) { console.warn(`estúdio: modo desconhecido "${name}"`); return; }
  if (prev === 'amplitude' && name !== 'amplitude') { stopSweep(); for (const ins of instances) ins.ch.rom?.clear?.(); }
  st.mode = name;
  for (const el of document.querySelectorAll('[data-mode]')) el.classList.toggle('hide', el.dataset.mode !== name);
  paintSeg('mode', name);
  if (name === 'amplitude') {
    buildRomSelects(opts.joint, opts.dof);
    if (opts.value !== undefined) setRom(rom.joint, rom.dof, opts.value);
    if (opts.sweep) startSweep();
  }
  if (name === 'pose' && opts.pose) doPose(opts.pose);
  paintSlots(); persist(); updateHud(); dirty = true;
}
function doPose(name) { for (const ins of instances) ins.ch.pose?.(name); dirty = true; refreshPanels(true); }

// ---- amplitude
const rom = { joint: null, dof: null, list: [] };
const sweep = { on: false, joint: null, dofs: [], k: 0, t: 0, period: 4 };
function romList() { try { return primary?.ch.rom?.list?.() ?? primary?.ch.joints?.() ?? []; } catch (e) { console.error(e); return []; } }
function findJoint(id) { return rom.list.find((j) => j.id === id) ?? rom.list.find((j) => norm(j.label) === norm(id) || norm(j.id) === norm(id)); }
function buildRomSelects(jointId = rom.joint, dofId = rom.dof) {
  rom.list = romList();
  const groups = groupJoints(rom.list);
  $('romJ').innerHTML = groups.map((g) => `<optgroup label="${esc(g.title)}">${g.joints.map((j) => `<option value="${esc(j.id)}">${esc(j.label)}</option>`).join('')}</optgroup>`).join('');
  const j = findJoint(jointId) ?? rom.list[0];
  rom.joint = j?.id ?? null; if (j) $('romJ').value = j.id;
  buildDofSelect(dofId);
}
function buildDofSelect(dofId) {
  const j = findJoint(rom.joint);
  $('romD').innerHTML = (j?.dofs ?? []).map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join('');
  const d = j?.dofs.find((x) => x.id === dofId) ?? j?.dofs[0];
  rom.dof = d?.id ?? null; if (d) $('romD').value = d.id;
  if (d) { $('romV').min = d.min; $('romV').max = d.max; $('romV').step = (d.max - d.min) / 400 || 0.001; $('romV').value = d.value; }
  paintRom();
}
function currentDof() { const j = (primary?.ch.joints?.() ?? []).find((x) => x.id === rom.joint); return j?.dofs.find((d) => d.id === rom.dof) ?? null; }
function paintRom() {
  const d = currentDof();
  $('romMin').textContent = d ? `mín ${signed(d.min * DEG, 0)}°` : '';
  $('romMax').textContent = d ? `máx ${signed(d.max * DEG, 0)}°` : '';
  $('romVal').textContent = d ? `${signed(d.value * DEG, 1)}°  ·  conforto ${signed(d.comfort[0] * DEG, 0)}…${signed(d.comfort[1] * DEG, 0)}°` : 'sem articulações';
  if (d) { paintBar(romBarEl, d); if (document.activeElement !== $('romV')) $('romV').value = d.value; }
  $('sweepBtn').textContent = sweep.on ? '❚❚ parar' : '▶ animar';
  $('sweepBtn').classList.toggle('on', sweep.on);
}
function setRom(jointId, dofId, value) {
  if (st.mode !== 'amplitude') setMode('amplitude', { joint: jointId, dof: dofId });
  else if (jointId !== rom.joint || dofId !== rom.dof) { const j = findJoint(jointId); if (j) { rom.joint = j.id; $('romJ').value = j.id; buildDofSelect(dofId); } }
  if (value !== undefined) for (const ins of instances) ins.ch.rom?.set?.(rom.joint, rom.dof, value);
  dirty = true; refreshPanels(true);
}
function startSweep() {
  const j = findJoint(rom.joint) ?? rom.list[0]; if (!j) return;
  const live = (primary.ch.joints?.() ?? []).find((x) => x.id === j.id) ?? j;
  Object.assign(sweep, { on: true, joint: j.id, k: 0, t: 0, dofs: live.dofs.map((d) => ({ id: d.id, rest: d.value, min: d.min, max: d.max })) });
  paintRom();
}
function stopSweep() {
  if (!sweep.on) return;
  const d = sweep.dofs[sweep.k]; if (d) for (const ins of instances) ins.ch.rom?.set?.(sweep.joint, d.id, d.rest);
  sweep.on = false; paintRom();
}
function stepSweep(dt) {
  if (!sweep.dofs.length) return;
  sweep.t += dt;
  while (sweep.t >= sweep.period) {
    const d = sweep.dofs[sweep.k]; for (const ins of instances) ins.ch.rom?.set?.(sweep.joint, d.id, d.rest);
    sweep.t -= sweep.period; sweep.k = (sweep.k + 1) % sweep.dofs.length;
  }
  const d = sweep.dofs[sweep.k], u = sweep.t / sweep.period;
  const v = u < 0.25 ? smooth(d.rest, d.max, u / 0.25) : u < 0.75 ? smooth(d.max, d.min, (u - 0.25) / 0.5) : smooth(d.min, d.rest, (u - 0.75) / 0.25);
  for (const ins of instances) ins.ch.rom?.set?.(sweep.joint, d.id, v);
  if (rom.joint !== sweep.joint || rom.dof !== d.id) { rom.joint = sweep.joint; rom.dof = d.id; sweep.uiStale = true; }
}

// ---- tarefa
let lastTask = null;
function slotIndex() { return st.task.row * 5 + (st.task.slot - 1); }
function buildTask(kind) {
  const i = slotIndex(), tb = primary.table ?? tableFor(Hof(primary.ch)), s = tb.slots[i];
  if (kind === 'alcance') return { kind: 'alcance', side: st.task.hand, target: new THREE.Vector3(s.x, tb.top, s.z), slot: i };
  return { kind: 'carta', from: 'leque', to: i, faceUp: st.task.faceUp };
}
const taskName = (t) => (t.kind === 'alcance' ? `alcance da mão ${t.side === 'L' ? 'esquerda' : 'direita'} → casa ${(t.slot % 5) + 1} (${t.slot < 5 ? 'perto' : 'longe'})`
  : t.kind === 'carta' ? `carta do leque → casa ${(t.to % 5) + 1} (${t.to < 5 ? 'perto' : 'longe'})${t.faceUp === false ? ', virada para baixo' : ''}` : t.kind);
function play(task) {
  if (!primary) return null;
  lastTask = task;
  const t0 = clock.t, name = taskName(task);
  let mine = null;
  for (const ins of instances) {
    ins.handle?.cancel?.();
    const copy = { ...task, ...(task.target?.isVector3 ? { target: task.target.clone() } : {}) };
    let h;
    try { h = ins.ch.play?.(copy); } catch (e) { console.error(e); status(`erro: ${e.message}`, 'bad-t'); return null; }
    ins.handle = h;
    if (ins === primary) mine = h;
  }
  status(`${name}: em andamento…`);
  mine?.done?.then(() => { if (primary?.handle === mine) status(`${name}: concluída em ${num(clock.t - t0, 2)} s`, 'ok-t'); },
    (e) => { if (primary?.handle === mine) status(`${name}: ${e?.message ?? 'falhou'}`, 'bad-t'); });
  if (st.mode === 'tarefa') paintSlots();
  dirty = true;
  return mine;
}
function status(text, cls = '') { $('taskStatus').textContent = text; $('taskStatus').className = `info ${cls}`; }

// ===================================================================================== camadas (liga/desliga)
function resolveOverlay(name) { const n = norm(name); return OVERLAYS.find(([id]) => id === n)?.[0] ?? OV_ALIAS[n] ?? null; }
function setOverlay(name, on = true) {
  const n = norm(name);
  if (n === 'mesa' || n === 'table') { setTable({ show: !!on }); return; }
  if (n === 'noir') { setLight(on ? 'noir' : 'neutra'); return; }
  if (n === 'orto' || n === 'ortho') { setOrtho(on); return; }
  const id = resolveOverlay(name);
  if (!id) { console.warn(`estúdio: camada desconhecida "${name}"`); return; }
  st.ov[id] = !!on;
  if (id === 'transparente') for (const ins of instances) ins.applyLook();
  if (id === 'grade') gridGroup.visible = st.ov.grade;
  if (id === 'guias') setGuideLabelOwner();
  for (const b of document.querySelectorAll('[data-ov]')) b.classList.toggle('on', !!st.ov[b.dataset.ov]);
  updateHud(); persist(); dirty = true;
}

// ===================================================================================== tabela das articulações
const regionOf = (j) => {
  if (j.region) return j.region;
  const s = `${j.id} ${j.label}`;
  if (/wrist|hand|punho|m[aã]o|finger|dedo|thumb|polegar|index|indicador|middle|ring|anelar|pinky|m[ií]nimo/i.test(s)) return 'mão';
  if (/clav|shoulder|ombro|arm|bra[cç]o|elbow|cotovelo|antebra|scap|esc[aá]pula/i.test(s)) return 'braço';
  if (/neck|pesco|head|cabe|jaw|mand/i.test(s)) return 'cabeça';
  if (j.side && /hip|quadril|thigh|coxa|leg|perna|knee|joelho|ankle|tornozelo|foot|p[eé]\b|toe/i.test(s)) return 'perna';
  return 'tronco';
};
const SIDE_NAME = { null: 'centro', R: 'direito', L: 'esquerdo' };
const REGION_ORDER = ['tronco', 'cabeça', 'braço', 'mão', 'perna'];
function groupJoints(list) {
  const map = new Map();
  for (const j of list) {
    const side = j.side ?? null, region = regionOf(j), key = `${side}|${region}`;
    if (!map.has(key)) map.set(key, { key, side, region, title: `${SIDE_NAME[side]} · ${region}`, joints: [] });
    map.get(key).joints.push(j);
  }
  const so = { null: 0, R: 1, L: 2 }, ro = (r) => (REGION_ORDER.indexOf(r) + 1) || 9;
  return [...map.values()].sort((a, b) => so[a.side] - so[b.side] || ro(a.region) - ro(b.region));
}
const stateOf = (d) => { const e = 1e-4; return d.value < d.min - e || d.value > d.max + e ? 'bad' : d.value < d.comfort[0] - e || d.value > d.comfort[1] + e ? 'warn' : 'ok'; };
function barParts(el) { return { el, rng: el.querySelector('.rng'), cf: el.querySelector('.cf'), z: el.querySelector('.z'), tk: el.querySelector('.tk') }; }
const romBarEl = barParts($('romBar'));
/** barra: domínio = [min..max] com 12% de folga dos dois lados (para mostrar o que passa do limite) */
function paintBar(bar, d) {
  const span = d.max - d.min || 1, lo = d.min - span * 0.12, hi = d.max + span * 0.12, X = (v) => clamp((v - lo) / (hi - lo), 0, 1) * 100;
  const s = stateOf(d);
  bar.rng.style.left = `${X(d.min)}%`; bar.rng.style.width = `${X(d.max) - X(d.min)}%`;
  bar.cf.style.left = `${X(d.comfort[0])}%`; bar.cf.style.width = `${Math.max(0, X(d.comfort[1]) - X(d.comfort[0]))}%`;
  bar.z.style.display = lo < 0 && hi > 0 ? '' : 'none'; bar.z.style.left = `${X(0)}%`;
  bar.tk.style.left = `${X(d.value)}%`;
  bar.el.classList.toggle('warn', s === 'warn'); bar.el.classList.toggle('bad', s === 'bad');
  return s;
}
const jointsUI = { key: '', rows: new Map(), groups: [] };
function buildJointsDom(list) {
  const groups = groupJoints(list);
  jointsUI.rows.clear(); jointsUI.groups = [];
  $('jlist').innerHTML = groups.map((g, gi) => `<div class="jg" data-g="${gi}"><div class="jg-h"><span>${esc(g.title)}</span><span class="n"></span></div>${g.joints.map((j) => `
    <div class="jt" data-j="${esc(j.id)}"><div class="jt-h"><span>${esc(j.label)}</span>${j.label !== j.id ? `<span class="id">${esc(j.id)}</span>` : ''}</div>
    ${j.dofs.map((d) => `<div class="dof" data-j="${esc(j.id)}" data-d="${esc(d.id)}" title="${esc(j.label)} · ${esc(d.label)}"><span class="dl">${esc(d.label)}</span><div class="bar"><i class="rng"></i><i class="cf"></i><i class="z"></i><i class="tk"></i></div><span class="dv"></span></div>`).join('')}</div>`).join('')}</div>`).join('')
    || '<div class="empty">o personagem não informa articulações</div>';
  for (const el of $('jlist').querySelectorAll('.dof')) jointsUI.rows.set(`${el.dataset.j}\u0000${el.dataset.d}`, { el, bar: barParts(el.querySelector('.bar')), dv: el.querySelector('.dv') });
  groups.forEach((g, gi) => {
    const gel = $('jlist').querySelector(`[data-g="${gi}"]`);
    jointsUI.groups.push({ el: gel, n: gel.querySelector('.n'), joints: g.joints.map((j) => ({ id: j.id, el: gel.querySelector(`.jt[data-j="${CSS.escape(j.id)}"]`) })) });
  });
}
function paintJoints() {
  let list;
  try { list = primary?.ch.joints?.() ?? []; } catch (e) { console.error(e); list = []; }
  const keyStr = list.map((j) => `${j.id}:${j.dofs.map((d) => d.id).join(',')}`).join('|');
  if (keyStr !== jointsUI.key) { jointsUI.key = keyStr; buildJointsDom(list); }
  const tally = { ok: 0, warn: 0, bad: 0 }, perJoint = new Map();
  for (const j of list) {
    let worst = 0;
    for (const d of j.dofs) {
      const row = jointsUI.rows.get(`${j.id}\u0000${d.id}`); if (!row) continue;
      const s = paintBar(row.bar, d); tally[s]++;
      const txt = `${signed(d.value * DEG, 1)}°`; if (row.dv.textContent !== txt) row.dv.textContent = txt;
      row.dv.className = `dv ${s}-t`;
      row.el.classList.toggle('hide', st.onlyBad && s === 'ok');
      row.el.classList.toggle('sel', st.mode === 'amplitude' && j.id === rom.joint && d.id === rom.dof);
      worst = Math.max(worst, s === 'bad' ? 2 : s === 'warn' ? 1 : 0);
    }
    perJoint.set(j.id, worst);
  }
  for (const g of jointsUI.groups) {
    let shown = 0, prob = 0;
    for (const j of g.joints) { const w = perJoint.get(j.id) ?? 0; if (w) prob++; const vis = !st.onlyBad || w > 0; j.el.classList.toggle('hide', !vis); if (vis) shown++; }
    g.el.classList.toggle('hide', shown === 0);
    g.n.textContent = prob ? `${prob}/${g.joints.length} com aviso` : `${g.joints.length}`;
  }
  $('jsum').innerHTML = `<span class="dot ok-t">${tally.ok}</span><span class="dot warn-t">${tally.warn}</span><span class="dot bad-t">${tally.bad}</span>`;
}

// ===================================================================================== HUD
function updateHud() {
  if (!primary) return;
  const camLabel = camName === 'livre' ? 'livre' : CAMS.find(([id]) => id === camName)?.[1] ?? camName;
  const cmp = st.compare === 'lado' ? ' · comparando lado a lado' : st.compare === 'sobre' ? ` · sobreposto: azul = ${instances.find((i) => i.tint)?.prop}` : '';
  const hw = hWarning(primary.ch);
  $('hudA').innerHTML = `<b>${esc(st.kind)}</b> · ${esc(primary.prop)} · H ${num(Hof(primary.ch), 3)} m${hw && !plausibleH(primary.ch.H) ? ' <span style="color:#c0392b">(medida; ch.H inválido)</span>' : ''}${cmp}`;
  $('hudB').textContent = `câmera ${camLabel}${orthoOn ? ' · ortográfica' : ''} · luz ${st.light} · modo ${st.mode}`;
  const leg = [];
  if (st.ov.esqueleto || st.ov.rastros) leg.push(`<span class="pill"><i class="sw" style="background:var(--L)"></i>esquerdo (+X)<i class="sw" style="background:var(--R)"></i>direito (−X)<i class="sw" style="background:var(--C)"></i>centro${st.ov.esqueleto ? '<i class="sw" style="background:#8a9099"></i>auxiliar (sem peso)' : ''}</span>`);
  if (st.ov.eixos) leg.push(`<span class="pill"><i class="sw" style="background:#ff3b30"></i>X<i class="sw" style="background:#34c759"></i>Y<i class="sw" style="background:#0a84ff"></i>Z</span>`);
  if (st.ov.capsulas && !instances.some((i) => i.ch.body?.capsules?.length)) leg.push('<span class="pill">sem cápsulas (ch.body.capsules)</span>');
  const html = leg.join('');
  if ($('hudLegend').innerHTML !== html) $('hudLegend').innerHTML = html;
}
function paintClock() {
  const f = Math.round(clock.t / STEP);
  const mode = clock.running ? `▶ tempo real ${num(st.speed, 2)}×` : '❚❚ manual';
  $('hudClock').textContent = `t ${num(clock.t, 3)} s · quadro ${f} · ${mode} · render ${clock.renderMs.toFixed(0)} ms`;
  $('clockAside').textContent = `${num(clock.t, 2)} s`;
  $('playBtn').textContent = clock.running ? '❚❚ pausar' : '▶ tocar';
  $('playBtn').classList.toggle('on', clock.running);
}

// ===================================================================================== painel: eventos
function paintSeg(name, v) { for (const b of document.querySelectorAll(`[data-seg="${name}"] > button`)) b.classList.toggle('on', b.dataset.v === String(v)); }
function syncTableUI() {
  const t = st.table, H = Hof(primary?.ch);
  paintSeg('posture', t.seated ? 'sentado' : 'empe');
  $('tShow').checked = t.show;
  const put = (id, v, txt) => { if (document.activeElement !== $(id)) $(id).value = v; $(`${id}V`).textContent = txt; };
  put('tTop', t.topFrac, `${num(t.topFrac, 3)}·H`); $('tTopV').title = `${num(t.topFrac * H, 3)} m`;
  put('tEdge', t.edge, `${num(t.edge, 3)} m`);
  put('tDepth', t.depth, `${num(t.depth, 2)} m`);
  put('tWidth', t.width, `${num(t.width, 2)} m`);
  put('tStand', t.standOff, `${num(t.standOff, 3)} m`);
}
const ACTIONS = {
  reload: () => loadBodies(),
  play: () => (clock.running ? pause() : realtime()),
  step: () => advance(STEP),
  tableReset: () => setTable({ ...TABLE_DEF, ...POSTURE[st.table.seated ? 'sentado' : 'empe'] }),
  sweep: () => (sweep.on ? stopSweep() : startSweep()),
  romRest: () => { stopSweep(); const j = rom.list.find((x) => x.id === rom.joint); const d0 = j?.dofs.find((d) => d.id === rom.dof); if (d0) setRom(rom.joint, rom.dof, d0.value); },
  romClear: () => { stopSweep(); for (const ins of instances) ins.ch.rom?.clear?.(); dirty = true; refreshPanels(true); },
  reach: () => play(buildTask('alcance')),
  card: () => play(buildTask('carta')),
  again: () => lastTask && play(lastTask),
  cancel: () => { for (const ins of instances) ins.handle?.cancel?.(); status('cancelada'); },
  clearTrails: () => { for (const ins of instances) { const tr = ins.ch.debug?.trail; if (tr) { tr.L.length = 0; tr.R.length = 0; } } dirty = true; },
};
$('side').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const seg = b.closest('[data-seg]');
  if (seg) {
    const v = b.dataset.v;
    switch (seg.dataset.seg) {
      case 'body': setBody(v); break;
      case 'compare': setCompare(v); break;
      case 'light': setLight(v); break;
      case 'posture': setTable({ ...POSTURE[v] }); break;
      case 'mode': setMode(v); break;
      case 'hand': st.task.hand = v; break;
      case 'slot': st.task.slot = +v; break;
      case 'row': st.task.row = +v; break;
    }
    if (['hand', 'slot', 'row'].includes(seg.dataset.seg)) { paintSeg(seg.dataset.seg, v); paintSlots(); persist(); }
  } else if (b.dataset.cam) setCam(b.dataset.cam);
  else if (b.dataset.ov) setOverlay(b.dataset.ov, !st.ov[b.dataset.ov]);
  else if (b.dataset.pose) doPose(b.dataset.pose);
  else if (b.dataset.act) ACTIONS[b.dataset.act]?.();
  b.blur();
});
$('side-toggle').onclick = (e) => { app.classList.toggle('no-side'); e.currentTarget.blur(); paintSideToggle(); persist(); };
function paintSideToggle() { $('side-toggle').textContent = app.classList.contains('no-side') ? '⟨' : '⟩'; }
$('prop').onchange = () => { st.prop = $('prop').value; $('prop').blur(); loadBodies(); };
$('ortho').onchange = () => { setOrtho($('ortho').checked); $('ortho').blur(); };
$('speed').oninput = () => { st.speed = +$('speed').value; $('speedV').textContent = `${num(st.speed, 2)}×`; persist(); };
$('speed').onchange = () => $('speed').blur();
$('tShow').onchange = () => { setTable({ show: $('tShow').checked }); $('tShow').blur(); };
for (const [id, k] of [['tTop', 'topFrac'], ['tEdge', 'edge'], ['tDepth', 'depth'], ['tWidth', 'width'], ['tStand', 'standOff']]) {
  $(id).oninput = () => setTable({ [k]: +$(id).value });
  $(id).onchange = () => $(id).blur();
}
$('romJ').onchange = () => { stopSweep(); rom.joint = $('romJ').value; buildDofSelect(); $('romJ').blur(); refreshPanels(true); };
$('romD').onchange = () => { stopSweep(); rom.dof = $('romD').value; buildDofSelect(rom.dof); $('romD').blur(); refreshPanels(true); };
$('romV').oninput = () => { stopSweep(); setRom(rom.joint, rom.dof, +$('romV').value); };
$('romV').onchange = () => $('romV').blur();
$('faceUp').checked = st.task.faceUp;
$('faceUp').onchange = () => { st.task.faceUp = $('faceUp').checked; $('faceUp').blur(); persist(); };
$('onlyBad').checked = st.onlyBad;
$('onlyBad').onchange = () => { st.onlyBad = $('onlyBad').checked; $('onlyBad').blur(); persist(); refreshPanels(true); };
$('jlist').addEventListener('click', (e) => {
  const row = e.target.closest('.dof'); if (!row) return;
  setMode('amplitude', { joint: row.dataset.j, dof: row.dataset.d });
  const sec = document.querySelector('[data-sec="modo"]'); if (!sec.open) sec.open = true;
});
for (const d of document.querySelectorAll('#side details')) d.addEventListener('toggle', () => { persist(); refreshPanels(true); });

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const camHit = CAMS.find(([, , n]) => n === k);
  if (camHit) { setCam(camHit[0]); return; }
  const ovk = OVERLAYS.find(([, , n]) => n.toLowerCase() === k);
  if (ovk) { setOverlay(ovk[0], !st.ov[ovk[0]]); return; }
  switch (k) {
    case ' ': e.preventDefault(); ACTIONS.play(); break;
    case 'ArrowRight': case '.': e.preventDefault(); ACTIONS.step(); break;
    case 'o': setOrtho(!orthoOn); break;
    case 'n': setLight(st.light === 'noir' ? 'neutra' : 'noir'); break;
    case 'm': setTable({ show: !st.table.show }); break;
    case 'p': $('side-toggle').click(); break;
    default: return;
  }
});

function persist() {
  store.save(() => ({
    kind: st.kind, prop: st.prop, compare: st.compare, light: st.light, ov: st.ov, table: st.table, mode: st.mode, task: st.task,
    onlyBad: st.onlyBad, speed: st.speed, side: !app.classList.contains('no-side'),
    sec: Object.fromEntries([...document.querySelectorAll('#side details')].map((d) => [d.dataset.sec, d.open])),
    cam: { name: camName, ortho: orthoOn, pos: cam.position.toArray(), target: controls.target.toArray(), half: orthoHalf, zoom: ortho.zoom, fov: persp.fov },
  }));
}

// ===================================================================================== relógio, laço e quadro
function tick(dt) {
  clock.t += dt; clock.frames++;
  if (sweep.on) stepSweep(dt);
  for (const ins of instances) {
    try { ins.ch.update?.(dt); } catch (e) { console.error(e); clock.running = false; }
  }
}
function render() {
  const t0 = performance.now();
  scene.updateMatrixWorld();
  cam.updateMatrixWorld();
  // rótulos dos eixos do chão: só olhando de cima e sem a mesa (rótulo HTML não some atrás da geometria)
  const down = _c.setFromMatrixColumn(cam.matrixWorld, 2).y > 0.17;
  for (const L of axisLabels) L.on = st.ov.grade && down && !st.table.show;
  for (const ins of instances) ins.insp.update();
  for (const ins of instances) if (ins.nameLabel) ins.nameLabel.pos.set(ins.holder.position.x, Hof(ins.ch) + 0.09, 0);
  renderer.render(scene, cam);
  placeLabels();
  clock.renderMs = performance.now() - t0;
  dirty = false;
}
let lastPanel = 0;
function refreshPanels(force = false) {
  if (!primary) return;
  const now = performance.now();
  if (!force && now - lastPanel < 100) return;
  lastPanel = now;
  paintClock();
  const open = (s) => document.querySelector(`[data-sec="${s}"]`)?.open && !app.classList.contains('no-side');
  if (open('articulacoes')) paintJoints();
  if (open('corpo')) paintMeasures();
  if (st.mode === 'amplitude' && open('modo')) {
    if (sweep.uiStale) { sweep.uiStale = false; $('romJ').value = rom.joint; buildDofSelect(rom.dof); }
    paintRom();
  }
}
let lastNow = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const real = Math.min(0.1, Math.max(0, (now - lastNow) / 1000)); lastNow = now;
  if (clock.running && primary) { tick(real * st.speed); dirty = true; }
  if (controls.enableDamping) controls.update();
  if (dirty) render();
  refreshPanels();
}
function pause() { clock.running = false; paintClock(); }
function realtime() { clock.running = true; lastNow = performance.now(); paintClock(); }
/** relógio manual: avança `seconds` em passos fixos de h (ch.update(h)), desenha um quadro e fica em modo manual */
function advance(seconds = STEP, h = STEP) {
  clock.running = false;
  const n = Math.floor(seconds / h + 1e-9), rest = seconds - n * h;
  for (let i = 0; i < n; i++) tick(h);
  if (rest > 1e-9) tick(rest);
  render(); refreshPanels(true);
  return clock.t;
}
async function screenshotReady() {
  await ready;
  if (fontsReady) await fontsReady;
  updateHud(); refreshPanels(true); render();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (dirty) render();
  return true;
}

// ===================================================================================== início
const fontsReady = document.fonts?.ready;
for (const b of document.querySelectorAll('[data-ov]')) b.classList.toggle('on', !!st.ov[b.dataset.ov]);
$('speed').value = st.speed; $('speedV').textContent = `${num(st.speed, 2)}×`;
for (const s of ['hand', 'slot', 'row']) paintSeg(s, st.task[s]);
for (const el of document.querySelectorAll('[data-mode]')) el.classList.toggle('hide', el.dataset.mode !== st.mode);
paintSeg('mode', st.mode);
paintSideToggle();
resize();
setLight(st.light);
const ready = (async () => {
  await loadBodies();
  setMode(st.mode);
  const c = saved.cam;
  if (c?.pos && c.name === 'livre') {
    if (c.ortho) swapCamera(true);
    persp.fov = c.fov ?? 30; persp.updateProjectionMatrix();
    cam.position.fromArray(c.pos); controls.target.fromArray(c.target);
    if (c.ortho) { orthoHalf = c.half ?? orthoHalf; ortho.zoom = c.zoom ?? 1; fitOrtho(); }
    camName = 'livre'; controls.update(); paintCams();
  } else setCam(c?.name ?? '34', { ortho: !!c?.ortho });
  booted = true;
  render(); refreshPanels(true);
  requestAnimationFrame(loop);
})();
ready.catch((e) => console.error('estúdio: falha ao iniciar', e));

// ===================================================================================== automação
window.__STUDIO__ = {
  ready,
  get ch() { return primary?.ch ?? null; },
  get chars() { return instances.map((i) => i.ch); },
  get time() { return clock.t; },
  setBody,
  setCam,
  setOverlay,
  setTable,
  setMode,
  play,
  advance,
  realtime,
  joints: () => primary?.ch.joints?.() ?? [],
  screenshotReady,
  // extras
  pause,
  setOrtho,
  setLight,
  setCompare,
  pose: doPose,
  setRom,
  sweep: (on = true) => { if (on) { if (st.mode !== 'amplitude') setMode('amplitude'); startSweep(); } else stopSweep(); },
  setPanel: (open = true) => { app.classList.toggle('no-side', !open); paintSideToggle(); resize(); },
  section: (name, open = true) => { const d = document.querySelector(`[data-sec="${norm(name)}"]`); if (d) d.open = open; },
  render: () => { render(); return true; },
  state: () => JSON.parse(JSON.stringify({ ...st, cam: camName, ortho: orthoOn, t: clock.t, running: clock.running })),
  THREE, scene, get camera() { return cam; }, controls,
};
