// Tarefas de mesa: leque na mão esquerda, jogar uma carta numa casa, alcançar um ponto.
// Cada tarefa vira uma fila de movimentos para o Performer (motion.js). Um movimento tem duração e, a cada quadro,
// escreve os alvos (pinça/punho de cada mão, forma da mão, tronco, olhar) a partir de s ∈ [0, 1].
import * as THREE from 'three';
import { mj, pathPoint, trunkCopy, trunkLerp, armPosture, postureLerp } from './motion.js';
import { SHAPES, shapeLerp, shapeCopy, CARD_THICK } from './hand.js';
import { trunkZero } from './ik.js';
import { comfort, limit } from './joints.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const seg = (s, a, b) => clamp((s - a) / (b - a), 0, 1);
const fmtA = (a) => `sh ${[a.shoulder.flex, a.shoulder.abd, a.shoulder.rot].map((v) => Math.round(v / D)).join('/')} el ${Math.round(a.elbow.flex / D)} wr ${[a.wrist.pron, a.wrist.flex, a.wrist.dev].map((v) => Math.round(v / D)).join('/')}`;

/**
 * Carta (m, espaço do modelo): x = largura, y = altura (para cima no desenho), z = normal da face. Padrão: carta de
 * baralho, 63 × 88. O jogo usa outra carta (0,6 × 0,7 unidades do mundo com o rival na escala 7 ≈ 86 × 100 mm):
 * setCardSize acerta antes do leque e das pegadas (tudo aqui lê CARD na hora do cálculo).
 */
export const CARD = { w: 0.063, h: 0.088 };
export function setCardSize(w, h) { CARD.w = w; CARD.h = h; }
const matFace = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7 });
const matBack = new THREE.MeshStandardMaterial({ color: 0x8c2f2f, roughness: 0.6 });
const matEdge = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 });
export function makeCard(i = 0) {
  const g = new THREE.BoxGeometry(CARD.w, CARD.h, CARD_THICK * 1.5);
  const m = new THREE.Mesh(g, [matEdge, matEdge, matEdge, matEdge, matFace, matBack]);
  // marca na face (para ver de que lado está e para onde aponta o topo)
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w * 0.5, CARD.h * 0.14), new THREE.MeshBasicMaterial({ color: [0x2a6fdb, 0xd98e04, 0x2e9e5b, 0x9b59b6, 0xc0392b][i % 5] }));
  mark.position.set(0, CARD.h * 0.3, CARD_THICK * 0.8); m.add(mark);
  m.castShadow = true; m.name = `carta${i}`;
  return m;
}

// ── leque ──
/** pose de cada carta do leque no referencial da pinça esquerda (pivô no canto de baixo, faces para o polegar) */
export function fanLayout(n, spread = 9 * D) {
  const out = [];
  const up = V3(Math.cos(0.5), Math.sin(0.5), 0); // "para cima" do leque no plano da pinça (ver Performer.fanGrip)
  const zc = V3(0, 0, -1);                         // face para o lado do polegar
  const pivot = V3(CARD.w / 2 - 0.011, CARD.h / 2 - 0.013, 0); // do pivô ao centro, no referencial da carta
  for (let i = 0; i < n; i++) {
    const th = (i - (n - 1) / 2) * spread;
    const yc = up.clone().applyAxisAngle(V3(0, 0, 1), -th), xc = V3().crossVectors(yc, zc);
    const q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xc, yc, zc));
    // as cartas se empilham um pouco ao longo da normal (a de cima na frente)
    const p = pivot.clone().applyQuaternion(q).add(V3(0, 0, -(i - (n - 1) / 2) * CARD_THICK * 1.6));
    out.push({ p, q });
  }
  return out;
}

/**
 * Como a mão esquerda segura o leque. Em vez de inventar um ponto e torcer o braço até ele, escolhe a POSTURA do
 * braço (ombro, cotovelo, antebraço, punho; cinemática direta) que, com o menor desconforto (anatomy.js), deixa:
 *  - as faces das cartas viradas para os olhos (o jogador lê as cartas sem dobrar o pescoço além do normal);
 *  - o leque em pé (o "para cima" das cartas para cima, abrindo um pouco para o meio do corpo);
 *  - o leque na frente do peito, 17–30 cm à frente do tronco, um pouco à esquerda, acima da mesa;
 *  - cotovelo, antebraço e mão fora do tronco e acima do tampo.
 * Busca por padrões a partir de algumas posturas de partida. Devolve a pinça no referencial do peito (o leque vai
 * junto quando o tronco se mexe) e a postura achada (info).
 */
export function fanHold(perf) {
  const ch = perf.ch, J = ch.J, rig = ch.rig, tb = ch.stance.table, hand = ch.hands.L;
  const keepTrunk = trunkCopy(perf.trunk);
  rig.setTrunk(trunkZero());
  const keepShape = shapeCopy(hand.cur); hand.set(SHAPES.pinchL ?? SHAPES.pinch);
  const eye = perf.eyes(), front = perf.front, torso = rig.torsoCapsules();
  const sh = J.byId.shoulderL, el = J.byId.elbowL, wr = J.byId.wristL;
  const center = fanLayout(1)[0].p;                         // centro da carta do meio, no referencial da pinça
  const corner = V3(-CARD.w / 2, -CARD.h / 2, 0);           // canto de baixo mais afastado (para não tocar a mesa)
  const up0 = V3(Math.cos(0.5), Math.sin(0.5), 0), nrm0 = V3(0, 0, -1);
  const lay = fanLayout(5);
  const P = (v, g) => v.clone().applyQuaternion(g.q).add(g.p);
  const box = (v, a, b, s) => (v < a ? (a - v) / s : v > b ? (v - b) / s : 0) ** 2;
  const W = { comfort: 1, limit: 40, view: 3, upright: 4, place: 0.5, clear: 4000 };
  const evalX = (x) => {
    const a = { flex: x[0], abd: x[1], rot: x[2] }, e = { flex: x[3] }, w = { pron: x[4], flex: x[5], dev: x[6] };
    const oa = limit(sh, a, false), oe = limit(el, e, false), ow = limit(wr, w, false);
    J.write(sh, a); J.write(el, e); J.write(wr, w);
    const g = hand.gripNow();
    let c = W.comfort * (comfort(sh, a) + comfort(el, e) + comfort(wr, w)) + W.limit * (oa * oa + oe * oe + ow * ow);
    // faces para os olhos
    const fc = P(center, g), n = nrm0.clone().applyQuaternion(g.q), toEye = eye.clone().sub(fc).normalize();
    c += W.view * Math.acos(clamp(n.dot(toEye), -1, 1)) ** 2;
    // em pé, abrindo para o meio (−X é a direita do personagem)
    const u = up0.clone().applyQuaternion(g.q);
    c += W.upright * (Math.max(0, 0.6 - u.y) ** 2 + Math.max(0, u.x - 0.05) ** 2 + Math.max(0, -0.4 - u.x) ** 2);
    // lugar: na frente do peito, um pouco à esquerda, acima da mesa (ou na altura do peito sem mesa)
    const yLo = tb ? tb.top + 0.13 : eye.y - 0.5, yHi = tb ? tb.top + 0.24 : eye.y - 0.3;
    c += W.place * (box(fc.z, front + 0.17, front + 0.3, 0.03) + box(fc.x, -0.01, 0.1, 0.03) + box(fc.y, yLo, yHi, 0.03));
    // folgas: tronco (cotovelo, punho, pinça) e mesa (cotovelo, punho e o canto mais baixo de cada carta)
    const E = J.pos(el.bone), Wp = J.pos(wr.bone);
    // (o antebraço inteiro, amostrado, com a mesma folga que o IK exige — senão o IK escolhe outra postura)
    const probe = [g.p];
    for (let i = 0; i <= 6; i++) probe.push(E.clone().lerp(Wp, i / 6));
    for (const cap of torso) {
      const m = cap.r + 0.03, ab = cap.b.clone().sub(cap.a);
      for (const q of probe) {
        const t = clamp(q.clone().sub(cap.a).dot(ab) / (ab.lengthSq() || 1), 0, 1);
        const d = cap.a.clone().addScaledVector(ab, t).distanceTo(q);
        if (d < m) c += W.clear * (m - d) ** 2;
      }
    }
    if (tb) {
      const pts = [[E, 0.045], [Wp, 0.035], [g.p, 0.02]];
      for (const L of lay) pts.push([P(corner.clone().applyQuaternion(L.q).add(L.p), g), 0.015]);
      for (const [q, r] of pts) if (q.z > tb.edge - 0.03 && tb.top + r > q.y) c += W.clear * (tb.top + r - q.y) ** 2;
    }
    return c;
  };
  const starts = [];
  for (const rot of [20, 45, 65]) for (const pron of [-60, -25, 10]) starts.push([18, 10, rot, 100, pron, -12, -5].map((v) => v * D));
  let best = null;
  for (const x0 of starts) {
    let x = x0.slice(), fx = evalX(x), step = 10 * D;
    while (step > 0.25 * D) {
      let improved = false;
      for (let i = 0; i < x.length; i++) for (const sg of [1, -1]) {
        const y = x.slice(); y[i] += sg * step;
        const fy = evalX(y); if (fy < fx) { x = y; fx = fy; improved = true; }
      }
      if (!improved) step *= 0.5;
    }
    if (!best || fx < best.cost) best = { cost: fx, x };
  }
  evalX(best.x);
  const g = hand.gripNow(), held = perf.toChest(g);
  const info = { cost: best.cost, deg: best.x.map((v) => Math.round(v / D)) };
  if (globalThis.__CHAR_DEBUG__) console.warn('leque', 'custo', best.cost.toFixed(3), 'ombro', info.deg.slice(0, 3).join('/'), 'cotovelo', info.deg[3], 'punho', info.deg.slice(4).join('/'));
  hand.set(keepShape);
  rig.setTrunk(keepTrunk);
  return Object.assign(held, { info });
}

/** pontos da mão (vértices) no referencial da pinça, com a mão na forma dada — para a carta não atravessar a mão */
export function handPointsInGrip(ch, s, shape) {
  const hand = ch.hands[s], gi = hand.grip.q.clone().invert();
  return hand.pointsInWrist(shape).map((v) => v.sub(hand.grip.p).applyQuaternion(gi));
}

/**
 * Pegadas possíveis da carta pela pinça direita: a carta presa pela borda de cima, com o corpo dela saindo da pinça
 * na direção ψ (no plano da pinça) e a face para o lado do indicador (flip +1) ou do polegar (−1). Devolve, para cada
 * uma, a carta no referencial da pinça e quantos pontos da mão ficariam dentro da carta.
 */
export function gripCandidates(handPts) {
  const out = [];
  for (const flip of [1, -1]) for (let k = -6; k <= 6; k++) {
    const psi = k * 22.5 * D;
    const u = V3(Math.cos(psi), Math.sin(psi), 0);            // da pinça para dentro da carta
    const yc = u.clone().negate(), zc = V3(0, 0, flip), xc = V3().crossVectors(yc, zc);
    const q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xc, yc, zc));
    const p = u.clone().multiplyScalar(CARD.h / 2 - 0.012);
    // colisão: pontos da mão dentro da placa da carta (com folga de 3 mm na espessura)
    const qi = q.clone().invert(); let hits = 0;
    for (const v of handPts) {
      const c = v.clone().sub(p).applyQuaternion(qi);
      // perto da pinça a polpa do polegar e o lado do indicador encostam na carta de propósito: conta só o resto
      if (Math.abs(c.z) < 0.004 && Math.abs(c.x) < CARD.w / 2 && Math.abs(c.y) < CARD.h / 2 && v.length() > 0.025) hits++;
    }
    out.push({ psi, flip, p, q, hits });
  }
  return out;
}

/**
 * A carta deitada na casa (p, q) inclinada β com o bico para baixo: gira em volta da borda de longe (a oposta à
 * borda de cima, onde fica a pinça), então ao soltar ela cai deitada exatamente na casa.
 */
export function tiltedPlace(p, q, beta) {
  if (!beta) return { p: p.clone(), q: q.clone() };
  const far = V3(0, -1, 0).applyQuaternion(q);               // da borda de cima para a de baixo, no plano da mesa
  const F = p.clone().addScaledVector(far, CARD.h / 2);     // borda de longe
  const axis = V3().crossVectors(V3(0, 1, 0), far).normalize();
  const R = Q().setFromAxisAngle(axis, beta);
  return { p: p.clone().sub(F).applyQuaternion(R).add(F), q: R.multiply(q) };
}

/** pose da pinça para a carta numa pose (p, q) com a pegada g */
export function gripForCard(cardP, cardQ, g) {
  const q = cardQ.clone().multiply(g.q.clone().invert());
  const p = cardP.clone().sub(g.p.clone().applyQuaternion(q));
  return { p, q };
}

// ── tarefas ──
/**
 * Leque de n cartas na mão esquerda. Cria as cartas (se faltam) e prende na pinça esquerda.
 */
export function setFan(perf, n) {
  const ch = perf.ch;
  while (perf.cards.length < n) { const c = makeCard(perf.cards.length); ch.props.add(c); perf.cards.push(c); }
  const fanCards = perf.cards.slice(0, n);
  perf.fan = { cards: fanCards, spread: 9 * D };
  const lay = fanLayout(n, perf.fan.spread);
  perf.eff.L.held = fanCards.map((obj, i) => ({ obj, p: lay[i].p, q: lay[i].q }));
  perf.eff.L.shape = shapeCopy(SHAPES.pinchL ?? SHAPES.pinch);
  perf.eff.L.mode = 'rest';
  perf.fanHold ??= fanHold(perf);
}

/** re-espalha o leque (depois que uma carta sai), em `dur` segundos */
function refan(perf, dur = 0.35) {
  const held = perf.eff.L.held; if (!held?.length) return null;
  const from = held.map((h) => ({ p: h.p.clone(), q: h.q.clone() }));
  const to = fanLayout(held.length, perf.fan.spread);
  return { dur, frame(P, s) { const u = mj(s); held.forEach((h, i) => { h.p.lerpVectors(from[i].p, to[i].p, u); h.q.slerpQuaternions(from[i].q, to[i].q, u); }); } };
}

/**
 * Joga a carta `index` do leque na casa `slot` da mesa. Pegada escolhida pelo conforto da postura final.
 */
export function playCard(perf, { index = null, slot, faceUp = false, readable = 'opponent' } = {}) {
  const ch = perf.ch, J = ch.J, tb = ch.stance.table, hand = ch.hands.R;
  if (!tb || !perf.fan?.cards.length) return null;
  const held = perf.eff.L.held;
  const k = index ?? Math.floor((held.length - 1) / 2);
  const item = held[k], card = item.obj;
  const S = tb.slots[slot];
  // pose final da carta na casa
  const yc = V3(0, 0, readable === 'self' ? 1 : -1), zc = V3(0, faceUp ? 1 : -1, 0), xc = V3().crossVectors(yc, zc);
  const placeQ = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xc, yc, zc));
  const placeP = V3(S.x, tb.top + CARD_THICK, S.z);
  // pose da carta no leque agora (espaço de root)
  const cardNow = () => { const g = ch.hands.L.gripNow(); return { p: item.p.clone().applyQuaternion(g.q).add(g.p), q: g.q.clone().multiply(item.q) }; };
  // ── escolha da pegada: pontos da mão × conforto ao pegar e ao pousar ──
  // A carta pode girar entre o polegar e o indicador (pivô no eixo da pinça) no caminho — é o que a mão faz para
  // tirar a carta do leque de um jeito e pousá-la de outro. Então a pegada de pegar (ψg) e a de pousar (ψp) são
  // escolhidas em par, com o mesmo lado da face (flip), custo de conforto de cada uma (efeito "end-state comfort",
  // Rosenbaum 1990) e um custo pelo tamanho do giro na pinça.
  const pinch = SHAPES.pinchR ?? SHAPES.pinch;
  const pts = handPointsInGrip(ch, 'R', pinch);
  const all = gripCandidates(pts), minHits = Math.min(...all.map((c) => c.hits));
  const cands = all.filter((c) => c.hits <= minHits + 6);
  if (globalThis.__CHAR_DEBUG__) console.warn('pegadas', pts.length, all.map((c) => `${Math.round(c.psi / D)}/${c.flip}:${c.hits}`).join(' '));
  const c0 = cardNow();
  const t0 = trunkCopy(perf.trunk);
  // tronco que leva a mão até a casa (só a posição conta): as pegadas de pousar são medidas com ele — longe ou do
  // outro lado do corpo o braço sozinho não chega, e comparar pegadas com o tronco parado só compara erros de alcance
  const sh = J.pos(J.bones.UpperArmR), dir = V3(S.x - sh.x, 0, S.z - sh.z).normalize();
  const wReach = { p: V3(S.x, tb.top + 0.07, S.z).addScaledVector(dir, -0.08), q: J.handQuat('R', dir.clone().setY(-0.3).normalize(), V3(0.3, -1, 0).normalize()) };
  const tReach = perf.solveKey({ R: { wrist: wReach, oriWeight: 0.05 }, L: perf.effTarget('L') }, t0).t;
  // Pousar: ninguém encaixa a carta deitada no ar — a borda da frente encosta na mesa e a carta cai deitada. A carta
  // pode chegar inclinada β (bico para baixo, girando sobre a borda de longe), o que tira do punho a inclinação do
  // antebraço; β entra na escolha junto com a pegada.
  const TILTS = [0, 12 * D, 24 * D, 36 * D];
  const evs = cands.map((c) => {
    const gGrasp = gripForCard(c0.p, c0.q, c);
    const rG = perf.poseFor(t0, { R: { grip: gGrasp }, L: perf.effTarget('L') }, { mode: 'global', samples: 24, apply: false });
    let bp = null;
    for (const beta of TILTS) {
      const pl = tiltedPlace(placeP, placeQ, beta);
      // a mão não entra na mesa: sobe a soltura o que for preciso para o ponto mais baixo da mão ficar 8 mm acima
      // do tampo (com o polegar por cima, os outros dedos ficam abaixo da pinça); a carta cai o resto
      const g0 = gripForCard(pl.p, pl.q, c);
      let low = Infinity; for (const v of pts) low = Math.min(low, v.clone().applyQuaternion(g0.q).y + g0.p.y);
      const lift = Math.max(0, tb.top + 0.008 - low);
      const gPlace = gripForCard(pl.p.clone().add(V3(0, lift + 0.02, 0)), pl.q, c);
      const rP = perf.poseFor(tReach, { R: { grip: gPlace }, L: perf.effTarget('L') }, { mode: 'global', samples: 24, apply: false });
      const cp = rP.sol.R.cost + 0.6 * beta * beta + 40 * lift * lift;
      if (!bp || cp < bp.cp) bp = { cp, beta, lift, ang: rP.sol.R.ang };
    }
    if (globalThis.__CHAR_DEBUG__) console.warn('pegada', Math.round(c.psi / D), c.flip, 'hits', c.hits, 'pegar', rG.sol.R.cost.toFixed(2), fmtA(rG.sol.R.ang), 'pousar', bp.cp.toFixed(2), 'β', Math.round(bp.beta / D), fmtA(bp.ang));
    return { c, cg: rG.sol.R.cost + 0.04 * c.hits, cp: bp.cp + 0.04 * c.hits, beta: bp.beta, lift: bp.lift };
  });
  const PIVOT = 0.08; // custo por rad² de giro da carta na pinça
  let best = null;
  for (const a of evs) for (const b of evs) {
    if (a.c.flip !== b.c.flip) continue;
    const cost = a.cg + b.cp + PIVOT * (a.c.psi - b.c.psi) ** 2;
    if (!best || cost < best.cost) best = { cost, g: a.c, p: b.c, beta: b.beta, lift: b.lift };
  }
  if (globalThis.__CHAR_DEBUG__) console.warn('escolha', 'pegar ψ', Math.round(best.g.psi / D), 'pousar ψ', Math.round(best.p.psi / D), 'β', Math.round(best.beta / D), 'soltura +', (best.lift * 100).toFixed(1), 'cm', 'flip', best.g.flip, 'custo', best.cost.toFixed(2));
  perf.render(); // devolve o corpo à pose do quadro
  const grip = best.g, gripP = best.p, release = tiltedPlace(placeP, placeQ, best.beta);
  release.p.y += best.lift;
  const graspPose = () => gripForCard(cardNow().p, cardNow().q, grip);
  // ── quadros-chave ──
  // pré-pegada: a pinça `d` acima da borda de cima da carta, ao longo dela
  const pre = (pose, d) => ({ p: pose.p.clone().addScaledVector(V3(0, 1, 0).applyQuaternion(cardNow().q), d), q: pose.q.clone() });
  const placeGrip = gripForCard(release.p, release.q, gripP);
  const hoverGrip = { p: placeGrip.p.clone().add(V3(0, 0.07, 0)), q: placeGrip.q.clone() };
  const moves = [];
  const e = perf.eff.R;
  // 1. alcance até acima da borda da carta (abrindo a mão)
  moves.push({
    dur: 0.62, look: () => cardNow().p,
    start(P) {
      this.A = ch.hands.R.gripNow(); this.T0 = trunkCopy(P.trunk); this.S0 = shapeCopy(e.shape);
      const g = graspPose(), B = pre(g, 0.05);
      const k = P.solveKey({ R: { grip: B }, L: P.effTarget('L') }, P.trunk); this.T1 = k.t;
      this.J0 = armPosture(e.sol); this.J1 = armPosture(k.sol.R);
      e.mode = 'grip'; P.gaze.p.copy(cardNow().p);
    },
    frame(P, s) {
      const g = graspPose(), B = pre(g, 0.05), u = mj(seg(s, 0.2, 0.8));      // gira depois de sair da mesa
      pathPoint(this.A.p, B.p, s, { lift: 0.03, up: true, down: true }, e.p); e.q.slerpQuaternions(this.A.q, B.q, u);
      if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, u, e.joint ?? undefined);
      e.shape = s < 0.65 ? shapeLerp(this.S0, SHAPES.open, mj(s / 0.65)) : shapeLerp(SHAPES.open, SHAPES.open, 0);
      trunkLerp(this.T0, this.T1, mj(seg(s, -0.08, 1.1)), P.trunk);
    },
  });
  // 2. desce até a borda e fecha a pinça
  moves.push({
    dur: 0.24,
    start(P) { this.A = ch.hands.R.gripNow(); },
    frame(P, s) {
      const g = graspPose(); e.p.lerpVectors(this.A.p, g.p, mj(s)); e.q.slerpQuaternions(this.A.q, g.q, mj(s));
      e.shape = shapeLerp(SHAPES.open, pinch, mj(seg(s, 0.35, 1)));
    },
    end(P) {
      // prende a carta na pinça direita na pose em que ela está (sem salto) e tira do leque
      P.render();
      const gR = ch.hands.R.gripNow(), qi = gR.q.clone().invert();
      e.held = [{ obj: card, p: card.position.clone().sub(gR.p).applyQuaternion(qi), q: qi.multiply(card.quaternion) }];
      const i = held.indexOf(item); if (i >= 0) held.splice(i, 1);
      P.fan.cards = held.map((h) => h.obj);
    },
  });
  // 3. puxa a carta para fora do leque, ao longo dela
  moves.push({
    dur: 0.26,
    start(P) { this.A = { p: e.p.clone(), q: e.q.clone() }; this.up = V3(0, 1, 0).applyQuaternion(e.held[0].obj.quaternion).multiplyScalar(0.075); this.rf = refan(P); },
    frame(P, s) { e.p.copy(this.A.p).addScaledVector(this.up, mj(s)); this.rf?.frame(P, s); },
  });
  // 4. leva até acima da casa (o olhar vai antes para a casa; o tronco se ajusta)
  moves.push({
    dur: 0.85,
    start(P) {
      this.A = { p: e.p.clone(), q: e.q.clone() }; this.T0 = trunkCopy(P.trunk);
      const key = P.solveKey({ R: { grip: hoverGrip }, L: P.effTarget('L') }, P.trunk);
      this.T1 = key.t;
      // a mão gira no caminho pelas juntas: da postura de agora (giro do cotovelo, punho) até a do quadro-chave
      this.J0 = armPosture(e.sol); this.J1 = armPosture(key.sol.R);
      P.gaze.p.copy(placeP);
      // a carta gira na pinça de ψg para ψp (em volta do eixo z da pinça), começando a pose que ela tem agora
      const h = e.held[0]; this.h0 = { p: h.p.clone(), q: h.q.clone() }; this.dpsi = gripP.psi - grip.psi;
    },
    frame(P, s) {
      pathPoint(this.A.p, hoverGrip.p, s, { lift: 0.04 }, e.p);
      const u = mj(seg(s, 0.0, 0.8));
      e.q.slerpQuaternions(this.A.q, hoverGrip.q, u); // palpite (a orientação de verdade vem das juntas)
      if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, u, e.joint ?? undefined);
      trunkLerp(this.T0, this.T1, mj(seg(s, -0.08, 1.1)), P.trunk);
      const r = Q().setFromAxisAngle(V3(0, 0, 1), this.dpsi * mj(seg(s, 0.1, 0.75))), h = e.held[0];
      h.p.copy(this.h0.p).applyQuaternion(r); h.q.copy(r).multiply(this.h0.q);
    },
  });
  // 5. pousa (desacelerando)
  moves.push({
    dur: 0.32,
    start(P) { this.A = ch.hands.R.gripNow(); e.p.copy(this.A.p); e.q.copy(this.A.q); this.T0 = trunkCopy(P.trunk); this.T1 = P.solveKey({ R: { grip: placeGrip }, L: P.effTarget('L') }, P.trunk, { moveCost: 4 }).t; },
    frame(P, s) {
      const u = 1 - (1 - s) ** 2.2; // desaceleração longa no fim
      e.p.lerpVectors(this.A.p, placeGrip.p, mj(u)); e.q.slerpQuaternions(this.A.q, placeGrip.q, mj(u));
      trunkLerp(this.T0, this.T1, mj(s), P.trunk);
    },
  });
  // 6. solta: abre a mão; a carta cai (gravidade) com o bico na frente e deita na casa girando sobre a borda de longe
  const fallT = Math.sqrt(2 * Math.max(0.004, best.lift + 0.004) / 9.81), flopT = 0.07 + 0.12 * best.beta;
  moves.push({
    dur: Math.max(0.16, 0.04 + fallT + flopT),
    start(P) {
      P.render();
      e.held = null; this.p0 = card.position.clone(); this.q0 = card.quaternion.clone(); this.t = 0;
      this.land = tiltedPlace(placeP, placeQ, best.beta);            // a carta encosta a borda de longe na mesa
    },
    frame(P, s) {
      // solta abrindo só o necessário e subindo junto (abrir a mão estica os dedos para baixo)
      e.shape = shapeLerp(pinch, SHAPES.open, 0.6 * mj(seg(s, 0, 0.7))); e.p.y = placeGrip.p.y + 0.03 * mj(seg(s, 0, 0.8));
      const tt = s * this.dur - 0.03;                                   // os dedos abrem um instante antes
      if (tt <= 0) return;
      if (tt < fallT) {                                                 // queda livre até encostar
        const u = (tt / fallT) ** 2;
        card.position.lerpVectors(this.p0, this.land.p, u); card.quaternion.slerpQuaternions(this.q0, this.land.q, u);
      } else {                                                          // deita sobre a borda (acelerando)
        const u = Math.min(1, (tt - fallT) / flopT) ** 2;
        card.position.lerpVectors(this.land.p, placeP, u); card.quaternion.slerpQuaternions(this.land.q, placeQ, u);
      }
    },
    end() { card.position.copy(placeP); card.quaternion.copy(placeQ); },
  });
  // 7. volta ao descanso
  moves.push(restMove(perf, 'R', 0.55, { lift: 0.05, look: 'opponent' }));
  for (const m of moves) perf.push(m);
  return { grip, gripPlace: gripP };
}

/** volta uma mão ao descanso (punho), com o tronco voltando ao neutro */
export function restMove(perf, s, dur = 0.5, { lift = 0.03, look = null } = {}) {
  const ch = perf.ch, e = perf.eff[s];
  return {
    dur,
    start(P) {
      const J = ch.J, hand = ch.hands[s];
      // o descanso é o punho pousado na mesa, ou (mão do leque) a pegada do leque no referencial do peito
      this.fan = !!P.restTarget(s).grip;
      this.A = this.fan ? hand.gripNow() : { p: J.pos(hand.wrist), q: J.world(hand.wrist) };
      this.T0 = trunkCopy(P.trunk);
      const zero = trunkZero(); this.T1 = trunkLerp(this.T0, zero, 1);
      this.S0 = shapeCopy(e.shape);
      // postura de chegada: a que o IK escolhe para o descanso com o tronco no neutro; o caminho vai pelas juntas
      this.J0 = armPosture(e.sol);
      const r = P.poseFor(this.T1, { [s]: P.restTarget(s), [s === 'L' ? 'R' : 'L']: P.effTarget(s === 'L' ? 'R' : 'L') }, { mode: 'global', samples: 24, apply: false });
      this.J1 = armPosture(r.sol[s]);
      this.shape = this.fan ? (SHAPES.pinchL ?? SHAPES.pinch) : SHAPES.relax;
      e.mode = this.fan ? 'grip' : 'wrist';
      if (look === 'opponent') P.gaze.p.set(0, P.eyes().y, 2.0);
    },
    frame(P, s2) {
      const B = this.fan ? P.fanGrip() : P.restTarget(s).wrist, u = mj(seg(s2, 0.15, 0.75)); // gira no ar: sai da mesa, gira, desce
      pathPoint(this.A.p, B.p, s2, { lift, up: true, down: !this.fan }, e.p); e.q.slerpQuaternions(this.A.q, B.q, u);
      if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, u, e.joint ?? undefined);
      e.shape = shapeLerp(this.S0, this.shape, mj(s2));
      trunkLerp(this.T0, this.T1, mj(seg(s2, 0.1, 1)), P.trunk);
    },
    end() { e.mode = 'rest'; e.joint = null; },
  };
}

/** alcance simples: a pinça vai até um ponto (palma para baixo) e volta */
export function reach(perf, side, target) {
  const ch = perf.ch, J = ch.J, e = perf.eff[side];
  const fingers = V3(0, 0, 1), palm = V3(0, -1, 0);
  const qW = J.handQuat(side, fingers, palm);
  const qG = qW.clone().multiply(ch.hands[side].grip.q);
  const goal = { p: target.clone().add(V3(0, 0.03, 0)), q: qG };
  perf.push({
    dur: 0.8,
    start(P) {
      this.A = ch.hands[side].gripNow(); this.T0 = trunkCopy(P.trunk); this.T1 = P.solveKey({ [side]: { grip: goal }, [side === 'L' ? 'R' : 'L']: P.effTarget(side === 'L' ? 'R' : 'L') }, P.trunk).t;
      e.mode = 'grip'; P.gaze.p.copy(target); this.S0 = shapeCopy(e.shape);
    },
    frame(P, s) {
      pathPoint(this.A.p, goal.p, s, { lift: 0.04, down: true }, e.p); e.q.slerpQuaternions(this.A.q, goal.q, mj(seg(s, 0.05, 0.75)));
      if (!(side === 'L' && perf.fan)) e.shape = shapeLerp(this.S0, SHAPES.flat, mj(s)); // a mão do leque não solta o leque
      trunkLerp(this.T0, this.T1, mj(seg(s, -0.08, 1.1)), P.trunk);
    },
  });
  perf.push({ dur: 0.35, frame() {} });
  perf.push(restMove(perf, side, 0.6));
}
