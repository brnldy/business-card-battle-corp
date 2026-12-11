// Rival de teste com o corpo e as animações da Quaternius (?rival=quaternius). Mesmo contrato do rival.js para o
// duelo (group, baseY, head, face, headRest, fanScale, holdCards, fanSlot, playCard, busy, tick).
//
// Do jeito da Unreal (qagent.js): a base é um clipe sentado; a mão e os dedos vêm de clipes (o leque usa a mão do
// Driving_Loop, no volante; pegar uma carta usa o trecho em que a mão abre e fecha do PickUp_Table, espelhado para
// a direita); o IK só leva a mão até onde as coisas estão; segurar é prender (a carta guarda a pose em relação à mão
// no instante em que a mão fecha, o leque idem). Jogar uma carta = alcançar a carta → fechar → tirar → levar até a
// casa → abrir → voltar para a animação. Nada de pegada calculada, curva de dedo ou caminho escrito por caso.
import * as THREE from 'three';
import { model, clips } from '../assets.js';
import { CARD, TABLE, LAYOUT } from '../textures.js';
import { makeQBody } from './qbody.js';
import { QAgent, minjerk } from './qagent.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const PLAYER_EYE = V3(0, 4.7, 4.75);
const spreadFor = (n) => (n > 1 ? Math.min(9 * D, 63 * D / (n - 1)) : 0);

/** quatérnio da base (x, y, z) dada por dois eixos: y e z (x = y × z) */
const basisQ = (y, z, out = Q()) => {
  const Z = z.clone().normalize(), Y = y.clone().addScaledVector(Z, -y.dot(Z)).normalize(), X = V3().crossVectors(Y, Z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
};
const axes = (q) => ({ x: V3(1, 0, 0).applyQuaternion(q), y: V3(0, 1, 0).applyQuaternion(q), z: V3(0, 0, 1).applyQuaternion(q) });

/** looks do teste: os dois corpos do pacote gratuito, com cabelos do pacote */
const LOOKS = {
  homem: { body: 'q_man', hair: ['q_hair_hair_simpleparted', 'q_hair_hair_beard'], hairColor: 0x3a2a1e },
  mulher: { body: 'q_woman', hair: ['q_hair_hair_buns', 'q_hair_eyebrows_female'], hairColor: 0x5a2a16 },
};


export function createRivalQ(scene, look, { place, table }) {
  const S = place.scale, baseY = place.position[1];
  const opp = new THREE.Group(); opp.name = 'rival (quaternius)'; scene.add(opp);
  opp.position.set(...place.position);
  const L = look.body === 'business_woman' ? LOOKS.mulher : LOOKS.homem;
  const animScene = model('q_anims');
  const body = makeQBody({ body: model(L.body), hair: L.hair.map((h) => model(h)), anims: { scene: animScene, animations: clips('q_anims') } }, { mirror: ['PickUp_Table'] });
  body.root.traverse((o) => {
    if (!o.isMesh) return;
    if (/hair|Eyebrow|Plane/i.test(o.name + o.material.name) && !/Eyes/.test(o.name)) o.material.color.set(L.hairColor);
    // pele fosca e um pouco mais escura (a luz da mesa estourava o tom do pacote), como no rival.js
    else if (o.isSkinnedMesh) { const m = o.material; m.roughness = 0.9; m.metalness = 0; m.roughnessMap = null; m.metalnessMap = null; m.color.multiplyScalar(0.72); m.needsUpdate = true; }
  });
  body.play('Sitting_Idle_Loop', { fade: 0 }).timeScale = 0.75;
  body.mixer.update(0.01);
  // ── medidas da pose sentada (m): assento, cotovelo, peito ──
  body.root.updateMatrixWorld(true);
  const P = (n) => body.bones[n].getWorldPosition(V3());
  // tampo a 28 cm do assento (mesa comum: assento ~45 cm, mesa ~73 cm), o que deixa o ombro ~30 cm acima dele.
  // (o cotovelo da pose parada não serve de régua: as mãos estão nas coxas e o braço vai para a frente)
  const seatY = P('pelvis').y - 0.09;
  const top = seatY + 0.28;
  const chestZ = Math.max(P('spine_03').z, P('clavicle_r').z) + 0.13;
  // o personagem dentro do grupo (escala S): tampo em `top` e a borda a ~8 cm do peito
  const edgeR = chestZ + 0.08;
  const ry = (table.top - baseY) - top * S;
  const rz = (table.edge - place.position[2]) - edgeR * S;
  body.root.scale.setScalar(S); body.root.position.set(0, ry, rz);
  opp.add(body.root);
  opp.updateMatrixWorld(true);
  const tb = { top, edge: edgeR, width: TABLE.w / S, depth: TABLE.d / S };
  const ag = new QAgent(body, { table: tb });
  // mundo ↔ personagem
  const toRoot = (pos, quat) => ({ p: body.root.worldToLocal(pos.clone()), q: ag.qToR(quat) });
  const toWorld = (p, q, pos, quat) => { pos.copy(p).applyMatrix4(body.root.matrixWorld); quat.copy(ag.qToW(q)); };
  const eye = () => body.root.worldToLocal(PLAYER_EYE.clone());
  ag.setIdleLook(eye());

  // ── cadeira (assento sob a bacia, pés até o chão) ──
  buildChair(body.root, seatY, P('pelvis').z, ((place.floor ?? -7.2) - (baseY + ry)) / S);

  // ── o que os clipes oferecem (medido neles: instantes e geometria da pegada) ──
  const grab = ag.learnGrab('r', 'PickUp_Table_M');
  const holdL = ag.learnHold('l', 'Driving_Loop', 0);

  // ── o leque na mão esquerda ──
  // onde ele fica (espaço do personagem): pivô à esquerda do peito, sobre a borda; a face das cartas para os olhos
  // dele (o jogador vê os versos)
  const cw = CARD.w / S, ch = CARD.h / S;
  const fanPose = (out = { p: V3(), q: Q() }) => {
    const p = out.p.set(0.1, top + 0.1, edgeR - 0.04);
    // em pé, a face na horizontal virada para ele (como no rival.js): a câmera do jogador fica acima dos olhos dele e
    // veria o leque de quina se ele o inclinasse para trás para ler; assim ela vê os versos
    const head = P('Head'); body.root.worldToLocal(head);
    const n = V3().subVectors(head, p).setY(0).normalize();
    const up = V3(0, 1, 0);
    basisQ(up, n, out.q);
    return out;
  };
  // a mão vai até o pivô com o eixo polegar–indicador de través às cartas (o resto da mão é o do clipe)
  const fanHold = () => { const f = fanPose(); return { p: f.p, aim: axes(f.q).z, signed: false }; };
  const st = { want: 0, slump: 0, fanOn: false };
  const fanOn = (on) => {
    if (on === st.fanOn) return; st.fanOn = on;
    if (on) {
      ag.setLayer('l', { clip: 'Driving_Loop', loop: true, part: 'hand' });
      ag.arms.l.eff.copy(holdL.point); ag.arms.l.aimL = holdL.axis.clone();
      ag.setHold('l', fanHold);
    } else { ag.setHold('l', null); ag.clearLayer('l'); }
  };
  // a mão chega e o leque é preso nela ("socket"): daí em diante ele segue a mão
  fanOn(true);
  { const L = ag.arms.l, g = fanHold(); L.holdSt = { x: g.p.clone() }; L.goal.copy(g.p); L.w = 1; L.aimW = 1; L.layer.w = 1; }
  for (let i = 0; i < 30; i++) ag.update(1 / 60);
  const fanSock = (() => { const hp = ag.handPose('l'), f = fanPose(); const qi = Q().copy(hp.q).invert(); return { q: Q().copy(qi).multiply(f.q), p: f.p.clone().sub(hp.p).applyQuaternion(qi) }; })();
  const fanNow = { p: V3(), q: Q() };
  const fromHand = (s, sock, out) => { const hp = ag.handPose(s); out.q.copy(hp.q).multiply(sock.q); out.p.copy(sock.p).applyQuaternion(hp.q).add(hp.p); return out; };

  // ── jogar uma carta ──
  const queue = { chain: Promise.resolve(), pending: 0 };
  const R = ag.arms.r;
  const playCard = ({ card, to = null, faceUp = true, show = 0.55, speed = 1 }) => {
    const res = {}; const ev = (n) => new Promise((r) => { res[n] = r; });
    const h = { taken: ev('taken'), showing: ev('showing'), shown: ev('shown'), released: ev('released'), landed: ev('landed'), done: ev('done') };
    const c = { active: false, let: false, sock: null };
    if (!faceUp || to) { res.showing(); res.shown(); }
    const held = { p: V3(), q: Q() };
    h.pose = (pos, quat) => {
      if (!c.active) return 0;
      fromHand('r', c.sock, held);
      toWorld(held.p, held.q, pos, quat); return 1;
    };
    h.letGo = () => { c.let = true; };
    const run = async () => {
      const sp = Math.max(0.2, speed);
      const cardR = () => { const k = card(); return toRoot(k.pos, k.quat); };
      const place = to ? toRoot(to.pos, to.quat) : null;
      // 1. alcançar a carta no leque (pela borda de cima, que aparece) com a mão abrindo como no clipe
      const L = ag.setLayer('r', { clip: grab.clip, t: 0, part: 'hand' });
      // mostrar (sem casa): a carta vai por cima da mesa, inclinada para o jogador (como quem estende a carta para o
      // outro lado da mesa); virar a carta de frente para ele com a mão por cima pediria mais giro do que o antebraço tem
      const showP = V3(-0.04, top + 0.1, edgeR + 0.1);
      const showN = () => V3().subVectors(eye(), showP).normalize().multiplyScalar(0.6).add(V3(0, 0.4, 0)).normalize();
      // de que lado da carta fica o polegar: na face que vai ficar para baixo (dedos por cima, palma para baixo: o
      // jeito de baixar uma carta ou de estendê-la)
      const endN = place ? axes(place.q).z : showN();
      const faceOut = endN.y >= 0 ? -1 : 1;
      // os dedos descem pela carta (a mão por cima da borda, a carta continua além dos dedos, não embaixo da palma)
      const edgeOf = () => { const k = cardR(), ax = axes(k.q); return { p: k.p.clone().addScaledVector(ax.y, ch / 2 - 0.012), aim: ax.z.clone().multiplyScalar(-faceOut), signed: true, roll: ax.y.clone().negate() }; };
      await ag.reach('r', edgeOf, { speed: sp, eff: grab.point, aimL: grab.axis, rollL: R.fwdL, roll: 1, elbow: 1, onU: (u) => { L.t = grab.tOpen * minjerk(u / 0.75); } });
      // 2. fechar (o tempo do clipe) e prender a carta na mão
      await ag.playLayer('r', grab.tGrip, sp);
      { const hp = ag.handPose('r'), k = cardR(), qi = Q().copy(hp.q).invert(); c.sock = { q: Q().copy(qi).multiply(k.q), p: k.p.clone().sub(hp.p).applyQuaternion(qi) }; }
      c.active = true; res.taken();
      // 3. tirar do leque: sobe pela direção do topo da carta, sem girar
      const up = axes(cardR().q).y, keep = ag.aimNow('r'), keepR = ag.rollNow('r');
      const outP = ag.effNow('r').addScaledVector(up, 0.06).add(V3(0, 0.02, 0));
      await ag.reach('r', () => ({ p: outP, aim: keep, signed: true, roll: keepR }), { speed: sp, look: false, dur: 0.2, lift: 0 });
      // daqui em diante o efetor é a própria carta (o centro dela), o eixo é a normal dela e o segundo eixo o topo dela
      const cardEff = c.sock.p.clone(), cardN = V3(0, 0, 1).applyQuaternion(c.sock.q), cardY = V3(0, 1, 0).applyQuaternion(c.sock.q);
      if (place) {
        // 4. levar até acima da casa (o olhar vai antes) e descer
        ag.lookAt(place.p.clone());
        const aimP = axes(place.q).z, rollP = axes(place.q).y;
        await ag.reach('r', () => ({ p: place.p.clone().add(V3(0, 0.05, 0)), aim: aimP, signed: true, roll: rollP }), { speed: sp, look: false, eff: cardEff, aimL: cardN, rollL: cardY, roll: 0.5, elbow: 0 });
        await ag.reach('r', () => ({ p: place.p.clone().add(V3(0, 0.006, 0)), aim: aimP, signed: true, roll: rollP }), { speed: sp, look: false, dur: 0.18, lift: 0, roll: 0.5, elbow: 0 });
      } else if (faceUp && show > 0) {
        // efeito: mostra na mão, estendida e inclinada para o jogador, e espera o duelo soltar
        ag.lookAt(() => eye()); res.showing();
        await ag.reach('r', () => ({ p: showP, aim: showN(), signed: true, roll: V3(0, 0, -1) }), { speed: sp, look: false, eff: cardEff, aimL: cardN, rollL: cardY, roll: 0.5, elbow: 0 });
        res.shown();
        while (!c.let) await new Promise((r) => setTimeout(r, 30));
      } else { res.showing(); res.shown(); while (!c.let) await new Promise((r) => setTimeout(r, 30)); }
      // 5. abrir a mão (o mesmo trecho do clipe, de trás para a frente): a carta fica; o duelo assenta ela na casa
      c.active = false; res.released(); res.landed();
      ag.lookAt(null);
      await ag.playLayer('r', grab.tOpen, sp);
      // 6. voltar: o efetor vai até onde a animação põe a mão (no colo) e o IK sai
      const t0 = L.t;
      await ag.release('r', { speed: sp, onU: (u) => { L.t = t0 * (1 - minjerk(u)); } });
      ag.clearLayer('r');
      res.done();
    };
    queue.pending++;
    queue.chain = queue.chain.then(run).catch((e) => { console.warn('rival (quaternius): jogada falhou', e); for (const k of Object.keys(res)) res[k](); }).then(() => { queue.pending--; });
    return h;
  };

  // ── cabeça e rosto (o duelo gira o pivô; o rosto não tem tela: uniforms de mentira) ──
  const head = new THREE.Object3D();
  const v = (x) => ({ value: x });
  const face = { uDead: v(0), uOn: v(1), uThink: v(0), uBlink: v(0), uLook: v(new THREE.Vector2()), uGlitch: v(0), uTalk: v(0), uMood: v(0) };
  const headRest = opp.worldToLocal(body.bones.Head.getWorldPosition(V3()));
  const tp = V3(), tq = Q(), qa = Q(), ea = new THREE.Euler();
  let last = null;

  return {
    group: opp, head, face, baseY, headRest, tv: false, fanScale: 1, agent: ag, body,
    holdCards(n) { st.want = n; },
    fanSlot(i, n, pos, quat) {
      // o leque está preso na mão esquerda (socket): sai da pose dela agora
      fromHand('l', fanSock, fanNow);
      const ax = axes(fanNow.q);
      const k = (n - 1) / 2 - clamp(i, 0, n - 1), phi = k * spreadFor(n);
      const up = ax.y.clone().applyAxisAngle(ax.z, phi);
      tq.setFromAxisAngle(ax.z, phi).multiply(fanNow.q);
      tp.copy(fanNow.p).addScaledVector(up, ch / 2 - 0.02).addScaledVector(ax.z, -(i - (n - 1) / 2) * 0.0015);
      toWorld(tp, tq, pos, quat);
      if (st.slump > 0.001) {
        const kk = (n - 1) / 2 - i, e = ease(st.slump * 1.4);
        pos.lerp(V3(kk * 0.22, table.top + 0.012 + i * 0.003, table.edge + 0.95 + Math.abs(kk) * 0.03), e);
        quat.slerp(qa.setFromEuler(ea.set(Math.PI / 2, 0, -kk * spreadFor(n) * 1.6 * 0.6)), e);
      }
      return pos;
    },
    playCard,
    busy() { return queue.pending > 0; },
    tick(t) {
      if (last !== null && t - last > 0.5) st.slump = face.uDead.value;
      const dt = last === null ? 0 : clamp(t - last, 0, 0.1); last = t;
      body.root.position.y = ry + (baseY - opp.position.y);
      opp.updateMatrixWorld(true);
      st.slump += (face.uDead.value - st.slump) * Math.min(1, dt * 1.6);
      ag.extra.lean = 0.45 * st.slump;
      ag.setIdleLook(st.slump > 0.3 ? V3(0, top, edgeR + 0.3) : eye());
      const r = head.rotation;
      ag.extra.head = new THREE.Euler((r.x - 0.14) * 0.8, r.y * 0.8, r.z * 0.8);
      fanOn(st.want > 0 && st.slump < 0.5);
      ag.update(dt);
    },
  };
}

function buildChair(parent, seatY, seatZ, floorY) {
  const mat = new THREE.MeshLambertMaterial({ color: 0x2b2724 }), metal = new THREE.MeshLambertMaterial({ color: 0x4a4e52 });
  const g = new THREE.Group(); g.name = 'cadeira'; parent.add(g);
  const add = (w, h, d, x, y, z, m = mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const w = 0.48, d = 0.44, z0 = seatZ - 0.2;
  add(w, 0.05, d, 0, seatY - 0.025, z0 + d / 2 - 0.05);
  const legH = seatY - 0.05 - floorY;
  for (const sx of [-1, 1]) for (const z of [z0, z0 + d - 0.08]) add(0.03, legH, 0.03, sx * (w / 2 - 0.03), floorY + legH / 2, z, metal);
  add(w * 0.92, 0.38, 0.035, 0, seatY + 0.3, z0 - 0.06);
  if (floorY < -0.02) add(w, 0.025, 0.025, 0, -0.03, z0 + d + 0.1, metal); // apoio dos pés
}
