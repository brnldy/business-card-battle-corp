// O rival da mesa com o personagem novo (chars/): corpo com proporções refeitas, articulações anatômicas, IK com
// conforto, movimento planejado (docs/PERSONAGENS.md). Sentado do lado de lá da mesa.
//
// Este módulo é o adaptador entre o personagem (que trabalha em metros, no espaço dele: olha para +Z, a esquerda
// dele em +X) e o duelo (duel.js), que fala em unidades do mundo e espera do rival o mesmo objeto que
// characters.js/createRival devolve:
//   group, baseY, head (pivô que o duelo gira: aceno, olhar), face (uniforms do rosto; uDead = derrota),
//   headRest, tv, fanScale, holdCards(n), fanSlot(i, n, pos, quat), playCard({card, to, faceUp, show, speed}) →
//   { taken, showing, shown, released, landed, done, pose(pos, quat), letGo() }, busy(), tick(t).
// Ordem por quadro (duel.js): holdCards → o duelo balança o grupo (baseY) → tick → fanSlot e pose das cartas.
//
// Unidades: o grupo fica no lugar do rival antigo (place.position, sem rotação) e o personagem dentro dele com
// escala place.scale (7: um metro do personagem = 7 unidades do mundo). O tampo fica a 0,40 H acima dos pés (a
// altura de mesa de quem está sentado, como no estúdio): os pés ficam acima do chão da sala, numa cadeira alta.
import * as THREE from 'three';
import { model } from './assets.js';
import { CARD, TABLE, LAYOUT } from './textures.js';
import { tune, manPalette, skinTone, softSkin, sleeves, cutHair, dressHead, makeTvHead, SUIT, SHIRT } from './characters.js';
import { makeCharacter } from './chars/character.js';
import { fanLayout, cardPlay, setCardSize, fanHold, gesture } from './chars/tasks.js';
import { SHAPES } from './chars/hand.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** fração de H da altura do tampo (sentado) e distância da frente do tronco até a borda (m) — as do estúdio */
const SEATED_TOP = 0.40, STAND_OFF = 0.12;
/** abertura do leque por carta: 9° até 8 cartas; com mais, o leque inteiro fica em 63° */
const spreadFor = (n) => (n > 1 ? Math.min(9 * D, 63 * D / (n - 1)) : 0);
/** câmera do jogador na vez do rival (main.js, 16:9): para onde o rival olha quando encara o oponente */
const PLAYER_EYE = V3(0, 4.7, 4.75);

/**
 * Monta um rival com o personagem novo.
 *   place = { position: [x, y, z], scale, floor? } · table = { top, edge } (mundo) · badgeMat = material do crachá
 */
export function createRival2(scene, look, { place, table, badgeMat }) {
  const S = place.scale, baseY = place.position[1];
  const opp = new THREE.Group(); opp.name = 'rival'; scene.add(opp);
  opp.position.set(...place.position);
  // a carta do jogo no tamanho do personagem (antes do leque e das pegadas, que leem o tamanho na hora)
  setCardSize(CARD.w / S, CARD.h / S);

  // ── roupa e cabeça no modelo cru (antes do corpo: buildBody acrescenta ossos de torção e refaz a malha) ──
  const man = model(look.body);
  man.traverse((c) => { if (c.isSkinnedMesh && look.tv && /Head/.test(c.name)) c.visible = false; });
  if (look.body === 'business_man' && !look.tv) { let pal = null; man.traverse((c) => { if (c.isMesh) { pal ??= manPalette(c.material.map, look); c.material.map = pal; } }); }
  if (look.body === 'business_woman') {
    tune(man, (m, c) => { const col = { Skin: skinTone(look.skin), Red: /Head/.test(c.name) ? look.hair : '#141210', Brown: '#1c1512', LimeGreen: SUIT, Gold: SHIRT }[m.name]; if (col) m.color.set(col); });
    man.traverse((c) => { if (c.isSkinnedMesh && !/Head/.test(c.name) && c.material.name === 'Skin') sleeves(c); });
  }
  // pele com realce contido (homem: a paleta é um material só, com o terno; mulher: o material "Skin")
  if (!look.tv) tune(man, (m) => { if (look.body === 'business_man') softSkin(m, 3); else if (m.name === 'Skin') softSkin(m); });
  const headParts = []; man.traverse((c) => { if (c.isSkinnedMesh && /Head/.test(c.name)) headParts.push(c); });
  const band = (c) => Math.floor(c.geometry.attributes.uv.getX(0) * 8);
  const skinPart = headParts.find((c) => (look.body === 'business_woman' ? c.material.name === 'Skin' : band(c) === 3));
  const hairPart = headParts.find((c) => (look.body === 'business_woman' ? c.material.name === 'Red' : band(c) === 5));
  if (!look.tv && look.bald && hairPart) hairPart.visible = false;
  if (!look.tv && (look.style === 'bob' || look.style === 'tied') && hairPart && skinPart) cutHair(hairPart, skinPart, look.style);
  tune(man, (m) => { m.roughness = 0.9; m.metalness = 0; m.color.multiplyScalar(0.7); });

  // ── personagem: corpo, articulações, IK, mãos, executor ──
  const ch = makeCharacter(man, look.body), perf = ch.perf, H = ch.H;
  const top = SEATED_TOP * H;
  const ry = (table.top - baseY) - top * S; // altura do root (os pés) dentro do grupo, em unidades do mundo
  ch.root.scale.setScalar(S); ch.root.position.set(0, ry, 0);
  opp.add(ch.root);
  opp.updateMatrixWorld(true);
  // mundo ↔ espaço do personagem (root): metros
  const rootQ = Q(), rootQi = Q();
  const syncRoot = () => { opp.updateMatrixWorld(true); ch.root.getWorldQuaternion(rootQ); rootQi.copy(rootQ).invert(); };
  syncRoot();
  const toRoot = (pos, quat) => ({ p: ch.root.worldToLocal(pos.clone()), q: rootQi.clone().multiply(quat) });
  const toWorld = (p, q, pos, quat) => { pos.copy(p); ch.root.localToWorld(pos); quat.copy(rootQ).multiply(q); };
  // a mesa do jogo no espaço do personagem (as casas do rival, na ordem do jogo; o jogo diz para qual vai cada carta)
  const zw = (z) => (z - place.position[2]) / S;
  const slots = [...LAYOUT.oppCr, ...LAYOUT.oppFx].map((s) => ({ x: s.x / S, z: zw(s.z), w: CARD.w / S, h: CARD.h / S }));
  const tb = { top, edge: zw(table.edge), depth: TABLE.d / S, width: TABLE.w / S, slots };
  // o leque é "virtual": as cartas são as do jogo (fanSlot); a folga da mesa vale para o maior leque (10 cartas)
  perf.fanClear = { n: 10, spread: spreadFor(10) };
  // mais baixo e mais à frente que no estúdio: a câmera do jogador corta o que passa de ~30 cm acima do tampo
  perf.fanBox = { y: [0.11, 0.2], z: [0.2, 0.33], x: [-0.01, 0.1] };
  // e em pé (a face na horizontal, virada para ele): a câmera do jogador fica acima dos olhos do rival e veria o
  // leque de quina se ele o inclinasse para trás para ler as cartas; assim ela vê os versos
  perf.fanFace = 0;
  ch.setStance({ table: tb, standOff: STAND_OFF, seated: true, fan: 0 });
  // pegada de OFERECER (tasks.cardPlay): para tirar uma carta, a mão esquerda inclina o leque para trás (face a ~29°
  // acima da horizontal, virada para ele) — em pé assim a direita não consegue pinçar a borda sem quebrar o punho
  perf.fanFace = 0.5; perf.fanPick = fanHold(perf); perf.fanFace = 0;
  // o leque também pode ficar baixo, perto da borda (quem espera a vez nem sempre segura as cartas no alto): o
  // rival troca entre os dois de vez em quando, parado (tick)
  const fanHi = perf.fanHold;
  perf.fanBox = { y: [0.04, 0.1], z: [0.24, 0.36], x: [-0.01, 0.12] }; const fanLo = fanHold(perf);
  perf.fanBox = { y: [0.11, 0.2], z: [0.2, 0.33], x: [-0.01, 0.1] };
  perf.opponentEye = ch.root.worldToLocal(PLAYER_EYE.clone());
  perf.opponentGaze(perf.gaze.p);
  perf.render();

  // ── cadeira alta (o assento sai das pernas dele; os pés vão até o chão da sala) ──
  const seat = ch.stance.seat;
  if (seat) buildChair(ch.root, seat, ((place.floor ?? -7.2) - (baseY + ry)) / S);

  // ── cabeça: TV ou pessoa; o pivô que o duelo gira entra como gesto por cima do olhar ──
  const head = new THREE.Object3D();
  const headBone = ch.bones.Head ?? ch.bones.Neck;
  let faceU, headRest;
  opp.updateMatrixWorld(true);
  if (look.tv) {
    const tv = makeTvHead(); faceU = tv.face;
    const hp = headBone.getWorldPosition(V3());
    tv.group.position.copy(opp.worldToLocal(hp.clone())); tv.group.position.y += 0.1;
    opp.add(tv.group); headRest = tv.group.position.clone();
    opp.updateMatrixWorld(true);
    headBone.attach(tv.group);
  } else {
    const v = (x) => ({ value: x });
    faceU = { uDead: v(0), uOn: v(1), uThink: v(0), uBlink: v(0), uLook: v(new THREE.Vector2()), uGlitch: v(0), uTalk: v(0), uMood: v(0) };
    const hb = new THREE.Box3().expandByObject(skinPart ?? headParts[0] ?? headBone, true);
    headRest = opp.worldToLocal(hb.getCenter(V3()));
    if (headBone && skinPart) dressHead(headBone, skinPart, hairPart, look);
  }

  // ── crachá no peito (lado direito dele), na superfície da malha ──
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.53), badgeMat);
  {
    const chest = ch.bones.Chest ?? ch.bones.Torso, cp = chest.getWorldPosition(V3());
    const at = V3(cp.x - 0.1 * S, cp.y + 0.05 * S, cp.z + 2 * S);
    const body = []; man.traverse((c) => { if (c.isSkinnedMesh && c.visible && !/Head/.test(c.name)) body.push(c); });
    const hit = new THREE.Raycaster(at, V3(0, 0, -1)).intersectObjects(body, false)[0];
    badge.position.copy(opp.worldToLocal(hit ? hit.point.clone().add(V3(0, 0, 0.03)) : cp.clone().add(V3(-0.1 * S, 0.05 * S, 0.13 * S))));
    badge.rotation.x = -0.08;
    opp.add(badge); opp.updateMatrixWorld(true); chest.attach(badge);
  }

  // ── estado ──
  const st = { want: 0, slump: 0, fanT: 4 };
  const T = (d, sp) => d / Math.max(0.05, sp);
  const queue = { chain: Promise.resolve(), pending: 0 };
  const lay = { n: -1, items: null };
  const layout = (n) => { if (lay.n !== n) { lay.n = n; lay.items = fanLayout(n, spreadFor(n)); } return lay.items; };
  const gL = { p: V3(), q: Q() }, gT = { p: V3(), q: Q() }, tp = V3(), tq = Q(), qa = Q(), ea = new THREE.Euler();
  let last = null;

  /** o leque aparece ou some: a mão esquerda vai da mesa ao leque (ou volta), por cima */
  const fanOn = (on, dur = 0.45) => {
    if (!!perf.fan === on) return;
    if (on) { perf.fan = { cards: [], spread: spreadFor(10) }; perf.eff.L.held = null; }
    else perf.fan = null;
    perf.restBlend('L', dur, on ? (SHAPES.pinchL ?? SHAPES.pinch) : SHAPES.relax, 0.04);
  };

  /**
   * Joga uma carta (contrato de characters.js/createRival.playCard). card() = pose atual da carta no mundo
   * ({pos, quat, scale}); to = { pos, quat } na mesa, ou null (efeito que some: fica na mão até letGo()).
   */
  const playCard = ({ card, to = null, faceUp = true, show = 0.55, speed = 1 }) => {
    const res = {}; const ev = (n) => new Promise((r) => { res[n] = r; });
    const h = { taken: ev('taken'), showing: ev('showing'), shown: ev('shown'), released: ev('released'), landed: ev('landed'), done: ev('done') };
    const proxy = new THREE.Object3D(); proxy.name = 'carta (mão do rival)';
    const c = { active: false, done: false, let: false };
    // mostrar na mão só quando a carta não vai para a mesa (efeito que se desfaz na mão); pousada, ela se mostra na
    // mesa (e o jogo abre o detalhe quando ela sai do leque)
    if (!faceUp || to) { res.showing(); res.shown(); }
    h.pose = (pos, quat) => { if (!c.active) return 0; toWorld(proxy.position, proxy.quaternion, pos, quat); return 1; };
    h.letGo = () => { c.let = true; if (c.done) return; c.done = true; c.active = false; res.released(); res.landed(); };
    const start = () => new Promise((resolve) => {
      const cardNow = () => { const k = card(); return toRoot(k.pos, k.quat); };
      const place = to ? toRoot(to.pos, to.quat) : null;
      ch.props.add(proxy);
      const r = cardPlay(perf, {
        cardNow, card: proxy, place, show: faceUp && !place ? show : 0, speed, hold: () => !c.let,
        on: {
          taken: () => { c.active = !c.done; res.taken(); },
          showing: () => res.showing(), shown: () => res.shown(),
          released: () => res.released(),
          landed: () => { c.active = false; c.done = true; res.landed(); },
          done: () => { ch.props.remove(proxy); res.done(); resolve(); },
        },
      });
      if (!r) { c.done = true; for (const k of Object.keys(res)) res[k](); ch.props.remove(proxy); resolve(); }
    });
    queue.pending++;
    queue.chain = queue.chain.then(start).then(() => { queue.pending--; });
    return h;
  };

  return {
    group: opp, head, face: faceU, baseY, headRest, tv: !!look.tv, fanScale: 1,
    ch, perf, bones: ch.bones,
    holdCards(n) { st.want = n; },
    /** lugar (pos, quat no mundo) da carta i de n no leque; na derrota as cartas caem na mesa, de face para baixo */
    fanSlot(i, n, pos, quat) {
      const it = layout(n)[clamp(i, 0, n - 1)];
      ch.hands.L.gripNow(gT);
      // (um NaN na mão não pode chegar às cartas do jogo: o duelo interpola a partir da pose anterior e não sairia dele)
      if (Number.isFinite(gT.p.x + gT.p.y + gT.p.z + gT.q.x + gT.q.w)) { gL.p.copy(gT.p); gL.q.copy(gT.q); }
      tp.copy(it.p).applyQuaternion(gL.q).add(gL.p); tq.copy(gL.q).multiply(it.q);
      toWorld(tp, tq, pos, quat);
      if (st.slump > 0.001) {
        const k = (n - 1) / 2 - i, phi = k * spreadFor(n) * 1.6, e = ease(st.slump * 1.4);
        pos.lerp(tp.set(k * 0.22, table.top + 0.012 + i * 0.003, table.edge + 0.95 + Math.abs(k) * 0.03), e);
        quat.slerp(qa.setFromEuler(ea.set(Math.PI / 2, 0, -phi * 0.6)), e);
      }
      return pos;
    },
    playCard,
    /** gesto da mão direita para as falas: 'point' ou 'fist'; só fora de uma jogada (devolve se fez) */
    gesture(kind) { if (perf.busy || queue.pending > 0 || st.slump > 0.05) return false; gesture(perf, kind); return true; },
    busy() { return perf.busy || queue.pending > 0; },
    tick(t) {
      // (de volta depois de um tempo fora de cena — outro look jogou: o estado da derrota é o de agora, não o de lá)
      if (last !== null && t - last > 0.5) st.slump = faceU.uDead.value;
      const dt = last === null ? 0 : clamp(t - last, 0, 0.1); last = t;
      // o duelo balança o grupo; o personagem fica parado em relação à mesa (ele tem a respiração dele)
      ch.root.position.y = ry + (baseY - opp.position.y);
      syncRoot();
      // derrota: o tronco cai para a frente, a cabeça tomba, as mãos escorregam; o leque cai na mesa
      st.slump += (faceU.uDead.value - st.slump) * Math.min(1, dt * 1.6);
      const k = st.slump < 1e-4 ? 0 : st.slump;
      perf.slumped = k;
      perf.trunkExtra = k ? { lean: 0.3 * k, bend: 0.12 * k } : null;
      fanOn(st.want > 0 && k < 0.05, T(0.45, 1));
      // leque alto ou baixo: a cada 3–8 s, parado (fora de uma jogada e de outra troca), sorteia um dos dois
      st.fanT -= dt;
      if (st.fanT <= 0 && perf.fan && !perf.busy && queue.pending === 0 && !perf.xf?.L && k < 0.05) {
        st.fanT = 3 + 5 * Math.random();
        const want = Math.random() < 0.5 ? fanLo : fanHi;
        if (perf.fanHold !== want) { perf.fanHold = want; perf.restBlend('L', 0.55, null, 0.01); }
      }
      // gesto da cabeça (pivô do duelo; 0.14 de x é o repouso dele)
      const r = head.rotation;
      perf.headExtra = { pitch: (r.x - 0.14) * 0.8 * (1 - k) + 0.55 * k, yaw: r.y * 0.8 * (1 - k), roll: r.z * 0.8 };
      ch.update(dt);
    },
  };
}

/** cadeira alta sob o personagem sentado, no espaço dele (m): assento, encosto, pés até o chão e um apoio para os pés */
function buildChair(parent, seat, floorY) {
  const mat = new THREE.MeshLambertMaterial({ color: 0x2b2724 }), metal = new THREE.MeshLambertMaterial({ color: 0x4a4e52 });
  const g = new THREE.Group(); g.name = 'cadeira'; parent.add(g);
  const add = (w, h, d, x, y, z, m = mat, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const T = 0.05, w = seat.width, z0 = seat.back - 0.02, z1 = seat.front, d = z1 - z0, zc = (z0 + z1) / 2;
  add(w, T, d, 0, seat.top - T / 2, zc);
  const legTop = seat.top - T, legH = legTop - floorY;
  for (const sx of [-1, 1]) for (const z of [z0 + 0.03, z1 - 0.03]) add(0.03, legH, 0.03, sx * (w / 2 - 0.04), floorY + legH / 2, z, metal);
  // apoio para os pés na altura deles
  // (sob o meio dos pés, que ficam à frente do assento; duas barras dos pés da frente até ele)
  const feetY = Math.max(floorY + 0.05, (seat.feet?.L?.y ?? seat.feet?.y ?? 0.05) - 0.03);
  const fz = seat.feet?.L && seat.feet?.R ? (seat.feet.L.z + seat.feet.R.z) / 2 + 0.02 : z1 - 0.03;
  add(w - 0.04, 0.025, 0.025, 0, feetY, fz, metal);
  if (fz > z1 - 0.03) for (const sx of [-1, 1]) add(0.02, 0.02, fz - (z1 - 0.03), sx * (w / 2 - 0.04), feetY, (fz + z1 - 0.03) / 2, metal);
  const bh = 0.36, by = seat.top + 0.12 + bh / 2;
  add(w * 0.92, bh, 0.035, 0, by, z0 - 0.015 - Math.sin(0.14) * (by - seat.top) * 0.5, mat, -0.14);
  for (const sx of [-1, 1]) add(0.03, 0.12 + bh, 0.03, sx * (w / 2 - 0.05), seat.top + (0.12 + bh) / 2, z0 - 0.02, metal, -0.07);
}
