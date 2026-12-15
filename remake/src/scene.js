// A sala, a mesa e o Rival: porão de escritório escuro, luminária industrial balançando, TV de tubo antiga.
// Modelos de terceiros (CC0): Poly Haven (TV, luminária, arquivos, relógio, fichário, grampeador) e Quaternius (corpo).
// Os personagens (corpo, rig, cabeças) ficam em characters.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { timeUniform, dustMotes, LAYER } from './gfx.js';
import * as TX from './textures.js';
import * as GR from './grime.js';
import { TABLE, LAYOUT, CARD } from './textures.js';
import { model, clips } from './assets.js';
import { T } from './theme.js';
import { createRival, RIVAL_LOOKS, manPalette, skinTone, slimHands, SUIT, SHIRT } from './characters.js';
import { createRival2 } from './rival.js';

export { RIVAL_LOOKS };

const M = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const mesh = (g, m) => new THREE.Mesh(g, m);
const box = (w, h, d, m) => mesh(new THREE.BoxGeometry(w, h, d), m);
const rbox = (w, h, d, r, m, seg = 3) => mesh(new RoundedBoxGeometry(w, h, d, seg, r), m);
const cyl = (rt, rb, h, seg, m) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const lathe = (pts, seg, m) => mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);
const shadow = (o) => { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); return o; };
const FLOOR = -7.2, CEIL = 7.4, HALF = 13;

// tinge os materiais PBR de um modelo (escurecer, limpar, etc.)
function tune(o, fn) { o.traverse((c) => { if (c.isMesh) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => fn(m, c)); }); return o; }

// ───────── o Rival ─────────
// O corpo, o rig e as cabeças ficam em characters.js. Aqui: o crachá com o nome da empresa rival e a troca de look.
function buildRival(R, which = 'novo') {
  // crachá com o nome da empresa rival (uma textura só, usada por todos os looks)
  const bc = document.createElement('canvas'); bc.width = 96; bc.height = 128;
  const badgeTex = new THREE.CanvasTexture(bc); badgeTex.colorSpace = THREE.SRGBColorSpace;
  R.badgeMat = new THREE.MeshLambertMaterial({ map: badgeTex, emissive: 0xffffff, emissiveMap: badgeTex, emissiveIntensity: 0.25 });
  R.setBadge = (name) => {
    const g = bc.getContext('2d'); g.fillStyle = '#eef2ea'; g.fillRect(0, 0, 96, 128);
    g.fillStyle = '#6d1410'; g.fillRect(0, 0, 96, 22); g.fillStyle = '#eef2ea'; g.font = `700 11px ${TX.UI}`; g.textAlign = 'center'; g.fillText('RIVAL', 48, 15);
    g.fillStyle = '#c9d2c5'; g.fillRect(24, 32, 48, 44); g.fillStyle = '#1f2b25'; g.fillRect(32, 40, 32, 22); g.fillStyle = '#9fe8ff'; g.fillRect(38, 47, 6, 5); g.fillRect(52, 47, 6, 5); g.fillStyle = '#1f2b25'; g.fillRect(44, 64, 8, 8);
    g.fillStyle = '#1f2b25'; g.font = `700 10px ${TX.UI}`; let n = name; while (g.measureText(n).width > 84 && n.length > 3) n = n.slice(0, -1); g.fillText(n, 48, 94);
    for (let i = 0; i < 16; i++) g.fillRect(14 + i * 4.4, 106, i % 3 ? 2 : 3, 12);
    badgeTex.needsUpdate = true;
  };
  R.setBadge('—');
  // do lado de lá da mesa, escala 7 (um metro do personagem = 7 unidades). O novo (rival.js) fica sentado numa
  // cadeira alta; o antigo (characters.js) fica em pé, debruçado sobre a mesa (laboratório: charlab.js)
  const opts = { place: { position: [0, -9.0, -(TABLE.d / 2 + 1.55)], scale: 7.0, floor: FLOOR }, table: { top: 0, edge: -TABLE.d / 2 }, badgeMat: R.badgeMat };
  const make = (look) => (which === 'antigo' ? createRival : createRival2)(R.scene, look, opts);
  const cache = new Map();
  /** troca o rival da mesa (monta na primeira vez e guarda) */
  R.setRivalLook = (key) => {
    if (!RIVAL_LOOKS[key]) key = 'tv';
    if (R.opp) R.opp.group.visible = false;
    let o = cache.get(key); if (!o) { o = make(RIVAL_LOOKS[key]); cache.set(key, o); }
    o.group.visible = true; R.opp = o; R.oppLook = key;
    return o;
  };
  R.setRivalLook('tv');
  buildCouncil(R);
  // testes: monta um look avulso, sem guardar (window.__R__.previewLook({...}))
  R.previewLook = (look) => { if (R.opp) R.opp.group.visible = false; const o = make(look); o.group.visible = true; R.opp = o; return o; };
}

/**
 * O Conselho (batalha 30, 15/12/2026): quatro conselheiros em pé atrás do rival, dois de cada lado, dando apoio.
 * Só aparecem na batalha final (R.setCouncil(true)); respiram no Idle do modelo e, de vez em quando, um deles
 * vira o rosto para o jogador. duel.js chama R.council.tick(dt) a cada quadro.
 */
const COUNCIL = [
  { body: 'business_man', skin: '#e2c48e', hair: '#e6e2d6', x: -3.7, z: -7.0, ry: 0.2 },  // grisalho
  { body: 'business_woman', skin: '#7a4a2a', hair: '#141010', x: -6.0, z: -7.7, ry: 0.34 },
  { body: 'business_man', skin: '#c08a60', hair: '#17120e', x: 3.7, z: -7.0, ry: -0.2 },
  { body: 'business_man', skin: '#f0d2b6', hair: 'skin', x: 6.0, z: -7.7, ry: -0.34 },     // careca
];
function buildCouncil(R) {
  const g = new THREE.Group(); g.name = 'conselho'; g.visible = false; R.scene.add(g);
  const S = 6.6, people = [];
  COUNCIL.forEach((c, i) => {
    const man = slimHands(model(c.body)); man.scale.setScalar(S); man.position.set(c.x, FLOOR, c.z); man.rotation.y = c.ry;
    if (c.body === 'business_man') { let pal = null; man.traverse((m) => { if (m.isMesh) { pal ??= manPalette(m.material.map, c); m.material.map = pal; } }); }
    else tune(man, (m, mesh) => { const col = { Skin: skinTone(c.skin), Red: /Head/.test(mesh.name) ? c.hair : '#141210', Brown: '#1c1512', LimeGreen: SUIT, Gold: SHIRT }[m.name]; if (col) m.color.set(col); });
    tune(man, (m) => { m.roughness = 0.9; m.metalness = 0; m.color.multiplyScalar(0.62); });
    let head = null; man.traverse((b) => { if (b.isMesh) { b.frustumCulled = false; b.castShadow = true; } if (b.isBone && /^Head$/i.test(b.name)) head = b; });
    const mixer = new THREE.AnimationMixer(man), list = clips(c.body);
    const idle = list.find((k) => k.name.endsWith('|Idle_Neutral')) ?? list.find((k) => k.name.endsWith('|Idle'));
    if (idle) { const a = mixer.clipAction(idle); a.play(); a.time = i * 0.9; a.timeScale = 0.8 + 0.08 * i; }
    g.add(man); people.push({ man, mixer, head, look: 0, want: 0, next: 3 + i * 2.5 });
  });
  // luz fraca de cima, só neles (o resto da sala continua no escuro)
  const l = new THREE.SpotLight(0xffd9a0, 90, 16, 0.75, 0.85, 1.4); l.position.set(0, 6.8, -3.2); l.target.position.set(0, -1.5, -7.4); g.add(l, l.target);
  const tmp = new THREE.Quaternion(), yaw = new THREE.Vector3(0, 1, 0);
  R.council = {
    group: g,
    tick(dt) {
      if (!g.visible) return;
      for (const p of people) {
        p.mixer.update(dt);
        // de vez em quando um deles vira o rosto para o jogador (e volta)
        if ((p.next -= dt) <= 0) { p.want = p.want ? 0 : 1; p.next = p.want ? 2.5 + Math.random() * 2 : 5 + Math.random() * 7; }
        p.look += (p.want - p.look) * Math.min(1, dt * 2.5);
        if (p.head && p.look > 0.001) p.head.quaternion.multiply(tmp.setFromAxisAngle(yaw, -p.man.rotation.y * 0.9 * p.look));
      }
    },
  };
  R.setCouncil = (on) => { g.visible = !!on; };
}

// ───────── salas ─────────
function roomBuckshot(R) {
  const { scene } = R;
  const floor = mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), M(0xffffff, { map: GR.carpetGrimy() })); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; scene.add(floor);
  const ceil = mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), M(0xffffff, { map: GR.ceilingGrimy() })); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; scene.add(ceil);
  const wallMat = M(0xffffff, { map: GR.wallGrimy() }), wallGeo = new THREE.PlaneGeometry(HALF * 2, CEIL - FLOOR);
  [[0, -9.5, 0], [-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2], [0, 12, Math.PI]].forEach(([x, z, ry]) => { const w = mesh(wallGeo, wallMat); w.position.set(x, (CEIL + FLOOR) / 2, z); w.rotation.y = ry; scene.add(w); });
  // calhas fluorescentes (uma com mau contato)
  R.tubes = [];
  [[-4, -6.2], [6, -3.5], [-7.5, 2]].forEach(([x, z]) => {
    const f = model('mounted_fluorescent_lights'); f.scale.setScalar(4.2); f.position.set(x, CEIL - 0.02, z); scene.add(f);
    tune(f, (m) => { if (/glass/.test(m.name)) { m.emissive = new THREE.Color(0xd8fff0); m.emissiveIntensity = 2.2; R.tubes.push(m); } });
  });
  // arquivos de aço
  for (let i = 0; i < 5; i++) { const c = model('drawer_cabinet'); c.scale.setScalar(3.5 + (i % 2) * 0.25); c.position.set(-11 + i * 4.3 + (i > 2 ? 3.4 : 0), FLOOR, -8.6); c.rotation.y = (i % 2 ? 0.03 : -0.02); scene.add(c); }
  const clock = model('wall_clock'); clock.scale.setScalar(4.6); clock.position.set(-9.2, 4.6, -9.46); scene.add(clock);
  const door = box(3.0, 7.6, 0.2, M(0x3d4a42)); door.position.set(3.0, FLOOR + 3.8, -9.4); scene.add(door);
  const glass = mesh(new THREE.PlaneGeometry(1.6, 2.2), new THREE.MeshBasicMaterial({ color: 0x6f8f83 })); glass.position.set(3.0, FLOOR + 5.4, -9.28); scene.add(glass);
  const exit = mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshBasicMaterial({ map: TX.labelTexture('SAÍDA', '#b21d12', '#ffe9e2') })); exit.position.set(3.0, FLOOR + 8.4, -9.38); scene.add(exit);
  const frame = (tex, x, y, w, h) => { const f = box(w + 0.25, h + 0.25, 0.12, M(0x14100b)); f.position.set(x, y, -9.42); scene.add(f); const p = mesh(new THREE.PlaneGeometry(w, h), M(0xffffff, { map: tex })); p.position.set(x, y, -9.34); scene.add(p); };
  frame(TX.portraitTexture(), 0, 3.4, 2.4, 3.0);
  frame(TX.imageTexture('img/START_MENU.png'), -5.0, 2.9, 3.4, 1.9);
  frame(TX.posterTexture([['O CAIXA', 22], ['É A VIDA.', 22], ['', 6], ['— MANUAL, §4', 9, 700]]), 7.4, 2.8, 1.5, 2.05);
  frame(TX.posterTexture([['SORRIA.', 24], ['VOCÊ ESTÁ', 15], ['SENDO', 15], ['AUDITADO.', 15]], '#d9d2a8'), 10.4, 2.6, 1.5, 2.05);
  // luminária industrial pendente: pivô no teto, balança com os impactos
  const pivot = new THREE.Group(); pivot.position.set(0, CEIL, 0.2); scene.add(pivot);
  const lampM = model('hanging_industrial_lamp'); lampM.scale.setScalar(1.55); pivot.add(lampM);
  const bulb = mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })); bulb.position.y = -1.9; pivot.add(bulb);
  tune(lampM, (m) => { if (/glass/.test(m.name)) { m.emissive = new THREE.Color(0xffd9a0); m.emissiveIntensity = 1.5; } });
  const shaft = mesh(new THREE.ConeGeometry(4.6, 7.6, 28, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: timeUniform },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float uTime; void main(){ float a = pow(vUv.y, 2.2) * 0.075 * (0.85 + 0.15 * sin(vUv.x * 60.0 + uTime * 0.6)); gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a, a); }' }));
  shaft.position.y = -1.9 - 3.8; shaft.layers.set(LAYER.FX); pivot.add(shaft);
  return { pivot, lampY: -1.85, bulb };
}
/** @param {{ rival?: 'novo'|'antigo' }} [opts] rival: personagem novo (padrão) ou o antigo; ?rival=antigo na URL também */
export function buildScene(opts = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(T.bg);
  scene.fog = new THREE.FogExp2(T.fog[0], T.fog[1]);
  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 80);
  scene.add(camera);
  const R = { scene, camera };

  scene.add(new THREE.HemisphereLight(...T.hemi));
  const room = roomBuckshot(R);
  const L = T.lamp, lamp = new THREE.SpotLight(L.color, L.intensity, 26, L.angle, L.penumbra, L.decay);
  lamp.position.set(0, room.lampY, 0); lamp.target.position.set(0, room.lampY - 8, 0);
  lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 16; lamp.shadow.bias = -0.0015; lamp.shadow.radius = 2;
  room.pivot.add(lamp, lamp.target);
  const cold = new THREE.PointLight(T.fill[0], T.fill[1], 30, 1.5); cold.position.set(-4, 6.2, -6.5); scene.add(cold);
  const cold2 = new THREE.PointLight(T.fill[0], T.fill[1] * 0.6, 30, 1.5); cold2.position.set(6, 6.2, -5.0); scene.add(cold2);
  const crtLight = new THREE.PointLight(T.crt, 4, 8, 1.8); scene.add(crtLight);
  Object.assign(R, { lamp, lampPivot: room.pivot, bulb: room.bulb, cold, cold2, crtLight, lampBase: L.intensity, coldBase: T.fill[1] });

  // ───── mesa ─────
  const table = new THREE.Group(); scene.add(table);
  const top = mesh(new THREE.PlaneGeometry(TABLE.w, TABLE.d), new THREE.MeshLambertMaterial({ map: GR.deskGrimy() }));
  top.rotation.x = -Math.PI / 2; top.receiveShadow = true; table.add(top);
  {
    const wood = M(0xffffff, { map: TX.woodTexture() });
    const slab = rbox(TABLE.w + 0.04, 0.3, TABLE.d + 0.04, 0.05, wood); slab.position.y = -0.16; slab.receiveShadow = true; table.add(slab);
    const apron = box(TABLE.w - 0.4, 0.7, TABLE.d - 0.4, M(0x2a1a10)); apron.position.y = -0.62; table.add(apron);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const leg = box(0.36, 6.6, 0.36, wood); leg.position.set(sx * (TABLE.w / 2 - 0.4), -4.0, sz * (TABLE.d / 2 - 0.4)); table.add(leg); });
  }
  R.tableTop = top;

  const prop = (m, x, y, z) => { m.position.set(x, y, z); shadow(m); table.add(m); return m; };
  const dk = 0x14100b;
  // caneca torneada
  const mug = new THREE.Group(), mugC = 0xc9c2a8;
  mug.add(lathe([[0, 0], [0.17, 0], [0.19, 0.03], [0.2, 0.4], [0.185, 0.42], [0.17, 0.4], [0.165, 0.06], [0, 0.05]], 20, M(mugC, { side: THREE.DoubleSide })));
  const coffee = mesh(new THREE.CircleGeometry(0.168, 20), M(0x2a160c)); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.34; mug.add(coffee);
  const handle = mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 14, Math.PI), M(mugC)); handle.rotation.z = -Math.PI / 2; handle.position.set(0.2, 0.22, 0); mug.add(handle);
  const band = cyl(0.202, 0.202, 0.07, 20, M(0x6d1410)); band.position.y = 0.2; mug.add(band);
  prop(mug, 3.22, 0, 0.36); mug.rotation.y = 0.6;
  // pilha de formulários + caneta
  const papers = new THREE.Group();
  for (let i = 0; i < 5; i++) { const p = box(0.66, 0.012, 0.92, M(0xffffff, { map: i === 4 ? TX.paperTexture(true, 3) : TX.paperTexture(false, i + 5) })); p.position.y = 0.006 + i * 0.013; p.rotation.y = (i - 2) * 0.07; papers.add(p); }
  const penB = cyl(0.022, 0.022, 0.66, 8, M(0x0a0a0a)); penB.rotation.z = Math.PI / 2; penB.position.set(0.02, 0.092, 0.1); papers.add(penB);
  const penT = mesh(new THREE.ConeGeometry(0.022, 0.07, 8), M(0x8d948f)); penT.rotation.z = Math.PI / 2; penT.position.set(-0.345, 0.092, 0.1); papers.add(penT);
  prop(papers, -3.3, 0, 0.08); papers.rotation.y = 0.07;
  // fichário (modelo) no canto do rival
  const binder = model('binder_notebook'); binder.scale.setScalar(1.9); prop(binder, -3.2, 0, -1.75); binder.rotation.y = 1.2;
  // carimbo + almofada
  const stamp = new THREE.Group();
  stamp.add(rbox(0.36, 0.1, 0.22, 0.03, M(dk))); const sNeck = cyl(0.05, 0.08, 0.22, 10, M(dk)); sNeck.position.y = 0.15; stamp.add(sNeck);
  const sKnob = mesh(new THREE.SphereGeometry(0.1, 14, 10), M(0x4a2d18)); sKnob.position.y = 0.32; stamp.add(sKnob);
  prop(stamp, 3.25, 0.05, -0.5); stamp.rotation.y = 0.4;
  prop(rbox(0.5, 0.06, 0.36, 0.02, M(dk)), 3.2, 0.03, -1.9); const ink = box(0.42, 0.01, 0.28, M(0x7a1410)); ink.position.set(3.2, 0.065, -1.9); table.add(ink);
  {
    const st = model('vintage_stapler'); st.scale.setScalar(3.2); prop(st, -3.25, 0.03, 1.2); st.rotation.y = 0.5;
    const ash = prop(lathe([[0, 0], [0.26, 0], [0.31, 0.1], [0.27, 0.1], [0.23, 0.03], [0, 0.03]], 16, M(0x23282a)), -3.2, 0, 1.95); void ash;
    const butt = cyl(0.025, 0.025, 0.3, 6, M(0xd9d2bd)); butt.rotation.set(Math.PI / 2, 0, 0.6); butt.position.set(-3.15, 0.12, 1.95); table.add(butt);
  }
  // campainha de balcão = encerrar turno
  const bell = new THREE.Group();
  const chrome = new THREE.MeshPhongMaterial({ color: 0xc9a54a, specular: 0xfff0c0, shininess: 60, emissive: 0x2b2008 });
  bell.add(lathe([[0, 0], [0.33, 0], [0.34, 0.03], [0.3, 0.06], [0, 0.06]], 24, M(dk)));
  bell.add(lathe([[0.29, 0.06], [0.285, 0.12], [0.25, 0.2], [0.18, 0.27], [0.08, 0.31], [0, 0.315]], 24, chrome));
  const bBtn = cyl(0.04, 0.04, 0.12, 12, M(dk)); bBtn.position.y = 0.36; const bCap = cyl(0.065, 0.065, 0.03, 12, M(dk)); bCap.position.y = 0.07; bBtn.add(bCap); bell.add(bBtn);
  bell.position.set(LAYOUT.bell.x, 0, LAYOUT.bell.z); shadow(bell); table.add(bell);
  bell.userData.btn = bBtn;
  R.bell = bell;

  // pilhas de deck
  const sideMat = M(0xe9ece4);
  R.decks = [0, 1].map((side) => {
    const p = side === 0 ? LAYOUT.myDeck : LAYOUT.oppDeck;
    const back = new THREE.MeshLambertMaterial({ map: TX.cardBackTexture(), color: T.card.lit, emissive: 0xffffff, emissiveMap: TX.cardBackTexture(), emissiveIntensity: 0.2 });
    const m = mesh(new THREE.BoxGeometry(CARD.w, 1, CARD.h), [sideMat, sideMat, back, sideMat, sideMat, sideMat]);
    m.position.set(p.x, 0.1, p.z); m.castShadow = true; m.rotation.y = side === 0 ? 0.03 : Math.PI - 0.03;
    table.add(m);
    return m;
  });

  const dust = dustMotes(260, [0, 5.6, 0.3], [1.0, 0.86, 0.6]); scene.add(dust); R.dust = dust;
  buildRival(R, opts.rival ?? (new URLSearchParams(location.search).get('rival') === 'antigo' ? 'antigo' : 'novo'));
  scene.traverse((o) => { if (o.isLight) o.layers.enableAll(); });
  void LAYER;
  return R;
}
