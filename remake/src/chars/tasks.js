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
/** onde fica o centro do leque (m): acima do tampo, à frente do tronco, para a esquerda */
export const FAN_BOX = { y: [0.13, 0.24], z: [0.17, 0.3], x: [-0.01, 0.1] };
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
  // folga da mesa medida no maior leque que a mão vai segurar (perf.fanClear: { n, spread }; padrão 5 cartas)
  const lay = perf.fanClear ? fanLayout(perf.fanClear.n, perf.fanClear.spread) : fanLayout(5);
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
    // (perf.fanFace = ângulo da face acima da horizontal, virada para o corpo: o jogo deixa o leque mais em pé para o
    // oponente ver os versos; sem ele, a face aponta para os olhos)
    const fc = P(center, g), n = nrm0.clone().applyQuaternion(g.q);
    const toEye = perf.fanFace == null ? eye.clone().sub(fc).normalize() : V3(0, Math.sin(perf.fanFace), -Math.cos(perf.fanFace));
    c += W.view * Math.acos(clamp(n.dot(toEye), -1, 1)) ** 2;
    // em pé, abrindo para o meio (−X é a direita do personagem)
    const u = up0.clone().applyQuaternion(g.q);
    c += W.upright * (Math.max(0, 0.6 - u.y) ** 2 + Math.max(0, u.x - 0.05) ** 2 + Math.max(0, -0.4 - u.x) ** 2);
    // lugar: na frente do peito, um pouco à esquerda, acima da mesa (ou na altura do peito sem mesa)
    // (perf.fanBox muda a caixa: { y: [acima do tampo], z: [à frente do tronco], x } em m; o jogo baixa o leque
    // para a câmera do jogador vê-lo)
    const bx = perf.fanBox ?? FAN_BOX;
    const yLo = tb ? tb.top + bx.y[0] : eye.y - 0.5, yHi = tb ? tb.top + bx.y[1] : eye.y - 0.3;
    c += W.place * (box(fc.z, front + bx.z[0], front + bx.z[1], 0.03) + box(fc.x, bx.x[0], bx.x[1], 0.03) + box(fc.y, yLo, yHi, 0.03));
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
  // ψ de 11,25° em 11,25°: com 22,5° as pegadas confortáveis da mão feminina (ψ −112°, −90°) encostavam na carta
  // (15–16 pontos) e saíam do filtro; sobrava ψ −67°, que dobra o punho 61° para tirar a carta do leque (12/12/2026)
  for (const flip of [1, -1]) for (let k = -12; k <= 12; k++) {
    const psi = k * 11.25 * D;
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

/**
 * Varredura nas juntas sem passar pela mesa. Num movimento interpolado nas juntas o giro do cotovelo vai em linha reta
 * (φ0 → φ1). Com o braço dobrado (logo depois de tirar a carta do leque, a mão perto do peito) o círculo do cotovelo
 * é grande e, girando cedo, o cotovelo passa rente ao tampo (no jogo: 2 cm abaixo da borda por 2 quadros, levando a
 * carta para a casa do meio). Simula a varredura e, se o cotovelo ou o antebraço passam a menos de 4,2 cm do tampo
 * sobre a mesa (a folga do IK), procura, nesta ordem: girar o cotovelo mais tarde (quando o braço já esticou para a
 * casa), subir mais o caminho, e trazer a postura de chegada para o lado de φ0 (o IK refaz o punho para a mesma
 * pinça). Devolve { J1, tw: [a, b] (trecho de s em que a postura gira), lift }; sem saída limpa, a de maior folga.
 */
function clearSweep(P, s, A, B, J0, J1, T0, T1, { lift = 0.04, up = false, tw = [0, 0.8] } = {}) {
  const tb = P.ch.stance.table, base = { J1, tw, lift };
  if (!tb || !J0 || !J1) return base;
  const other = s === 'L' ? 'R' : 'L';
  // folga mínima (m) do cotovelo e do antebraço ao tampo, sobre a mesa, ao longo da varredura
  const clearance = (o) => {
    let low = Infinity;
    for (const u of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      const p = pathPoint(A.p, B.p, u, { lift: o.lift, up }), kq = mj(seg(u, 0, 0.8)), kj = mj(seg(u, o.tw[0], o.tw[1]));
      const q = Q().slerpQuaternions(A.q, B.q, kq);
      const r = P.poseFor(trunkLerp(T0, T1, mj(seg(u, -0.08, 1.1))), { [s]: { grip: { p, q }, joint: postureLerp(J0, o.J1, kj) } }, { apply: false }).sol[s];
      if (!r?.E) continue;
      for (let i = 0; i < 4; i++) {
        const x = r.E.clone().lerp(r.W, i / 4);
        if (x.z > tb.edge - 0.03 && Math.abs(x.x) < tb.width / 2) low = Math.min(low, x.y - tb.top);
      }
    }
    return low;
  };
  const OK = 0.042;
  let best = { ...base, low: clearance(base) };
  if (best.low >= OK) return base;
  const opts = [];
  for (const t of [[0.3, 0.95], [0.45, 1]]) opts.push({ J1, tw: t, lift });
  for (const t of [tw, [0.3, 0.95], [0.45, 1]]) opts.push({ J1, tw: t, lift: lift + 0.04 });
  const keep = P.eff[s].phi;
  for (let k = 1; k <= 3; k++) {
    P.eff[s].phi = J1.phi + ((J0.phi - J1.phi) * k) / 6;
    const r = P.poseFor(T1, { [s]: { grip: B }, [other]: P.effTarget(other) }, { mode: 'local', apply: false }).sol[s];
    if (r.err < 3 * D) for (const t of [tw, [0.3, 0.95]]) opts.push({ J1: armPosture(r), tw: t, lift });
  }
  P.eff[s].phi = keep;
  for (const o of opts) {
    const low = clearance(o);
    if (low > best.low) best = { ...o, low };
    if (low >= OK) break;
  }
  if (globalThis.__CHAR_DEBUG__) console.warn('varredura', 'φ', Math.round(J0.phi / D), '→', Math.round(J1.phi / D), 'folga', Math.round(clearance(base) * 1000), 'mm →', Math.round(best.low * 1000), 'mm', 'giro em', best.tw.join('–'), 'subida', Math.round(best.lift * 100), 'cm', best.J1 === J1 ? '' : `φ1 ${Math.round(best.J1.phi / D)}`);
  return best;
}

/**
 * Onde a mão solta a carta jogada (espaço de root): a pinça (não a carta) 8 cm acima do tampo, quase sobre a casa —
 * 3 cm antes dela, na fileira de perto o braço fica quase estendido (cotovelo ~70°) — e de lado só até 8 cm para
 * fora / 20 cm para dentro do ombro (o cotovelo fica do lado do corpo, não cruza o peito; a carta voa o resto).
 * A mão: palma para baixo virada para dentro (meia pronação, a pegada de quem dá cartas), dedos para a frente
 * levemente para baixo, punho alinhado ao antebraço. Medido no rival novo com o tronco reto: cotovelo 64–72°,
 * punho 14–46° de pronação e ≤ 24° de flexão, cotovelo debaixo do ombro (sonda de 12/12/2026).
 */
export function tossPose(perf, place) {
  const ch = perf.ch, J = ch.J, tb = ch.stance.table, S = J.pos(J.bones.UpperArmR), reach = ch.rig.arms.R.reach;
  const p = V3(clamp(place.p.x, S.x - 0.08, S.x + 0.22), tb.top + 0.08, Math.max(tb.edge + 0.05, place.p.z - 0.03));
  // a pinça fica ~10 cm além do punho: o punho no máximo a 92% do alcance
  const d = p.clone().sub(S), lim = 0.92 * reach + 0.1;
  if (d.length() > lim) p.copy(S).addScaledVector(d, lim / d.length());
  const dir = V3(p.x - S.x, 0, p.z - S.z).normalize();
  const q = J.handQuat('R', dir.setY(-0.2).normalize(), V3(1, -0.5, 0).normalize()).multiply(ch.hands.R.grip.q);
  return { p, q };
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
 * Pose de mostrar a carta ao oponente (espaço de root): na frente do corpo, um pouco para o lado da mão que joga,
 * acima da mesa. A face fica entre "para cima" (α = 0) e "de pé, virada para o oponente" (α = 90°), com o topo para
 * longe dele (quem olha lê a carta direito). Mostrar de pé pede virar a mão ~180° em relação a como ela tirou a
 * carta do leque (a face estava virada para quem segura): cardPlay escolhe α com a pegada — o quanto der.
 * Devolve também αt, o α em que a face aponta para os olhos do oponente (no jogo, a câmera do jogador).
 */
export function showCardPose(perf, alpha = null, out = { p: V3(), q: Q() }) {
  const tb = perf.ch.stance.table;
  if (tb) out.p.set(-0.06, tb.top + 0.16, tb.edge + 0.2);
  else out.p.set(-0.06, perf.eyes().y - 0.4, perf.front + 0.32);
  const to = perf.opponentGaze().sub(out.p), dir = V3(to.x, 0, to.z).normalize();
  out.at = Math.PI / 2 - Math.atan2(to.y, Math.hypot(to.x, to.z));
  const a = alpha ?? out.at;
  const n = V3(0, Math.cos(a), 0).addScaledVector(dir, Math.sin(a));
  const up = V3(0, Math.sin(a), 0).addScaledVector(dir, -Math.cos(a)), x = V3().crossVectors(up, n);
  out.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, n));
  return out;
}

/**
 * Jogada de uma carta com a mão direita — o caso geral, que o estúdio (playCard, abaixo) e o jogo (rival.js) usam:
 * alcança a carta onde ela estiver, pega pela borda de cima, tira (do leque), [mostra ao oponente], leva, pousa e
 * solta (ela cai deitada), e a mão volta ao descanso.
 *   cardNow()  pose da carta agora ({p, q}, espaço de root) — a mão vai buscá-la ali (ela pode se mexer)
 *   card       Object3D que a mão passa a mover depois de pegar (filho de ch.props: position/quaternion = root)
 *   place      {p, q} onde a carta fica deitada na mesa (root), ou null: a carta fica na mão (mostrando) até
 *              hold() devolver false, e então some da mão (o chamador a esconde) e a mão volta
 *   show       segundos mostrando a carta (0 = não mostra; sem place, mostra sempre)
 *   speed      multiplica a velocidade (o jogo acelera); a queda da carta é física e não acelera
 *   on         eventos: taken (presa na pinça), showing (chegou à pose de mostrar), shown (acabou de mostrar),
 *              released (abriu a mão), landed (deitou na mesa), done (a mão voltou ao descanso)
 *   fanItem    item de perf.eff.L.held que sai do leque quando a carta é pega
 * Devolve { grip, gripPlace } (as pegadas escolhidas) ou null se não há mesa.
 */
export function cardPlay(perf, { cardNow, card, place = null, show = 0, speed = 1, on = {}, hold = () => false, fanItem = null } = {}) {
  const ch = perf.ch, J = ch.J, tb = ch.stance.table;
  if (!tb) return null;
  const T = (d) => d / Math.max(0.05, speed);
  const showing = !place || show > 0;
  // a carta está no leque da mão esquerda? Então a esquerda OFERECE a carta: o leque para de seguir o tronco (senão
  // ele foge quando o tronco gira para alcançá-lo) e vai para a pegada de oferecer (perf.fanPick, referencial do
  // peito: o leque inclinado para trás, a face para quem segura, que é como a outra mão tira uma carta). A carta é
  // seguida pela pinça esquerda de verdade (cardLive), não pelo que o chamador diz (o jogo interpola as cartas).
  const raw0 = cardNow();
  const gL0 = perf.fan && perf.fanHold ? ch.hands.L.gripNow() : null;
  const fromFan = !!gL0 && raw0.p.distanceTo(gL0.p) < 0.15;
  let rel = null, pinG = null;
  if (fromFan) {
    const qi = gL0.q.clone().invert();
    rel = { p: raw0.p.clone().sub(gL0.p).applyQuaternion(qi), q: qi.multiply(raw0.q.clone()) };
    pinG = perf.fanPick ? perf.fromChest(perf.fanPick) : perf.fanGrip();
  }
  const onGrip = (g) => ({ p: rel.p.clone().applyQuaternion(g.q).add(g.p), q: g.q.clone().multiply(rel.q) });
  const cardLive = fromFan ? () => onGrip(ch.hands.L.gripNow()) : cardNow;
  const pinW = (w) => { if (fromFan) perf.fanPin = { g: pinG, w }; };
  const ALPHAS = [90, 60, 40, 20, 0].map((a) => a * D);
  const shw = showing ? showCardPose(perf) : null;
  // ── escolha da pegada: pontos da mão × conforto ao pegar, [mostrar] e pousar ──
  // A carta pode girar entre o polegar e o indicador (pivô no eixo da pinça) no caminho — é o que a mão faz para
  // tirar a carta do leque de um jeito e pousá-la de outro. Então a pegada de pegar (ψg) e a de pousar (ψp) são
  // escolhidas em par, com o mesmo lado da face (flip), custo de conforto de cada uma (efeito "end-state comfort",
  // Rosenbaum 1990) e um custo pelo tamanho do giro na pinça. Mostrando, o giro acontece antes de mostrar e a
  // pegada de mostrar é a de pousar.
  const pinch = SHAPES.pinchR ?? SHAPES.pinch;
  const pts = handPointsInGrip(ch, 'R', pinch);
  const all = gripCandidates(pts), minHits = Math.min(...all.map((c) => c.hits));
  // (hits conta pontos da mão a até 4 mm do plano da carta, dos dois lados: dedos rentes, não só atravessando. A mão
  // feminina tem 9–15 deles nas pegadas confortáveis, a masculina 6; o filtro antigo, +6, tirava as dela)
  const cands = all.filter((c) => c.hits <= minHits + 16);
  if (globalThis.__CHAR_DEBUG__) console.warn('pegadas', pts.length, all.map((c) => `${Math.round(c.psi / D)}/${c.flip}:${c.hits}`).join(' '));
  const c0 = fromFan ? onGrip(pinG) : raw0;    // onde a carta vai estar quando a mão chegar
  pinW(1);                                    // o planejamento vê a mão esquerda já oferecendo
  const t0 = trunkCopy(perf.trunk);
  // Jogar (o caso do jogo): a mão não leva a carta até a casa — tira do leque e a solta à frente do corpo, no
  // caminho da casa, ainda em movimento; a carta voa e desliza sozinha até o lugar (docs/REFERENCIAS_CARTEADO.md §5).
  // Mostrar antes de pousar (o estúdio) continua levando a carta até a casa.
  const toss = !!place && !shw;
  const rel0 = toss ? tossPose(perf, place) : null;
  // tronco que leva a mão até a casa (só a posição conta): as pegadas de pousar são medidas com ele — longe ou do
  // outro lado do corpo o braço sozinho não chega, e comparar pegadas com o tronco parado só compara erros de alcance
  // (jogando não precisa: a soltura é medida com o tronco reto)
  let tReach = t0;
  if (place && !toss) {
    const goal = place.p;
    const sh = J.pos(J.bones.UpperArmR), dir = V3(goal.x - sh.x, 0, goal.z - sh.z).normalize();
    const wReach = { p: V3(goal.x, tb.top + 0.07, goal.z).addScaledVector(dir, -0.08), q: J.handQuat('R', dir.clone().setY(-0.3).normalize(), V3(0.3, -1, 0).normalize()) };
    tReach = perf.solveKey({ R: { wrist: wReach, oriWeight: 0.05 }, L: perf.effTarget('L') }, t0).t;
  }
  // Pousar: ninguém encaixa a carta deitada no ar — a borda da frente encosta na mesa e a carta cai deitada. A carta
  // pode chegar inclinada β (bico para baixo, girando sobre a borda de longe), o que tira do punho a inclinação do
  // antebraço; β entra na escolha junto com a pegada.
  const TILTS = [0, 12 * D, 24 * D, 36 * D];
  const costOf = (t, g) => perf.poseFor(t, { R: { grip: g }, L: perf.effTarget('L') }, { mode: 'global', samples: 24, apply: false }).sol.R;
  // Jogar: a soltura é uma pose da MÃO, não da carta — palma para baixo virada um pouco para dentro (meia pronação,
  // a pegada de quem dá cartas), dedos para a casa levemente para baixo, punho alinhado ao antebraço e o braço
  // esticando à frente com o tronco reto. A carta sai como estiver na pinça e deita no voo.
  let relG = null;
  if (toss) {
    relG = { p: rel0.p.clone(), q: rel0.q.clone() };
    const r = costOf(trunkZero(), relG); relG.cost = r.cost; relG.ang = r.ang;
    if (globalThis.__CHAR_DEBUG__) console.warn('pegada soltura', 'custo', r.cost.toFixed(2), fmtA(r.ang));
  }
  const evs = cands.map((c) => {
    const rG = costOf(t0, gripForCard(c0.p, c0.q, c));
    // mostrar: o α (inclinação da face) mais perto de "para os olhos" que a mão alcança com conforto
    let cs = 0, alpha = null;
    if (shw) {
      cs = Infinity;
      for (const a of ALPHAS) {
        const sp = showCardPose(perf, Math.min(a, shw.at));
        const k = costOf(t0, gripForCard(sp.p, sp.q, c)).cost + 3 * (shw.at - Math.min(a, shw.at)) ** 2;
        if (k < cs) { cs = k; alpha = Math.min(a, shw.at); }
      }
    }
    let bp = { cp: 0, beta: 0, lift: 0, ang: null };
    if (toss) {
      // a mão da soltura já está decidida (relG); a pegada só muda para onde a carta aponta. A carta vira no voo
      // até deitar na casa — mas não de ponta-cabeça: a face sai no máximo ~70° da face da casa
      const n = V3(0, 0, 1).applyQuaternion(relG.q.clone().multiply(c.q)).dot(V3(0, 0, 1).applyQuaternion(place.q));
      bp = { cp: relG.cost + 3 * Math.max(0, Math.acos(clamp(n, -1, 1)) - 70 * D) ** 2, beta: 0, lift: 0, ang: relG.ang };
    } else if (place) {
      bp = null;
      for (const beta of TILTS) {
        const pl = tiltedPlace(place.p, place.q, beta);
        // a mão não entra na mesa: sobe a soltura o que for preciso para o ponto mais baixo da mão ficar 8 mm acima
        // do tampo (com o polegar por cima, os outros dedos ficam abaixo da pinça); a carta cai o resto
        const g0 = gripForCard(pl.p, pl.q, c);
        let low = Infinity; for (const v of pts) low = Math.min(low, v.clone().applyQuaternion(g0.q).y + g0.p.y);
        const lift = Math.max(0, tb.top + 0.008 - low);
        const rP = costOf(tReach, gripForCard(pl.p.clone().add(V3(0, lift + 0.02, 0)), pl.q, c));
        const cp = rP.cost + 0.6 * beta * beta + 40 * lift * lift;
        if (!bp || cp < bp.cp) bp = { cp, beta, lift, ang: rP.ang };
      }
    }
    if (globalThis.__CHAR_DEBUG__) console.warn('pegada', Math.round(c.psi / D), c.flip, 'hits', c.hits, 'pegar', rG.cost.toFixed(2), fmtA(rG.ang), 'mostrar', cs.toFixed(2), 'pousar', bp.cp.toFixed(2), 'β', Math.round(bp.beta / D), bp.ang ? fmtA(bp.ang) : '');
    // punho dobrado ao tirar a carta do leque: o conforto do IK pesa pouco a flexão (ψ −67° com 61° custava quase o
    // mesmo que ψ −112° com 41°); o mesmo critério da soltura — até 15° de flexão e 10° de desvio sem custo
    const wg = rG.ang.wrist, bend = 12 * (Math.max(0, Math.abs(wg.flex ?? 0) - 15 * D) ** 2 + Math.max(0, Math.abs(wg.dev ?? 0) - 10 * D) ** 2);
    return { c, cg: rG.cost + bend + 0.1 * c.hits, cp: bp.cp + cs + 0.1 * c.hits, beta: bp.beta, lift: bp.lift, alpha };
  });
  const PIVOT = 0.08; // custo por rad² de giro da carta na pinça
  let best = null;
  for (const a of evs) for (const b of evs) {
    if (a.c.flip !== b.c.flip) continue;
    const cost = a.cg + b.cp + PIVOT * (a.c.psi - b.c.psi) ** 2;
    if (!best || cost < best.cost) best = { cost, g: a.c, p: b.c, beta: b.beta, lift: b.lift, alpha: b.alpha };
  }
  if (globalThis.__CHAR_DEBUG__) console.warn('escolha', 'pegar ψ', Math.round(best.g.psi / D), 'pousar ψ', Math.round(best.p.psi / D), 'β', Math.round(best.beta / D), 'soltura +', (best.lift * 100).toFixed(1), 'cm', 'flip', best.g.flip, 'α', best.alpha == null ? '-' : Math.round(best.alpha / D), 'custo', best.cost.toFixed(2));
  pinW(0);
  perf.render(); // devolve o corpo à pose do quadro
  const grip = best.g, gripP = best.p;
  const graspPose = (k = cardLive()) => gripForCard(k.p, k.q, grip);
  // pré-pegada: a pinça `d` acima da borda de cima da carta, ao longo dela
  const pre = (pose, d, k = cardLive()) => ({ p: pose.p.clone().addScaledVector(V3(0, 1, 0).applyQuaternion(k.q), d), q: pose.q.clone() });
  const relCard = (g) => { const q = relG.q.clone().multiply(g.q); return { p: relG.p.clone().add(g.p.clone().applyQuaternion(q)), q }; };
  const release = toss ? relCard(gripP) : place ? tiltedPlace(place.p, place.q, best.beta) : null;
  if (release) release.p.y += best.lift;
  if (toss) {
    // nenhum canto da carta abaixo de 1 cm do tampo na soltura
    let low = Infinity;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) low = Math.min(low, V3(x * CARD.w / 2, y * CARD.h / 2, 0).applyQuaternion(release.q).y + release.p.y);
    release.p.y += Math.max(0, tb.top + 0.01 - low);
  }
  const placeGrip = release ? gripForCard(release.p, release.q, gripP) : null;
  const hoverGrip = placeGrip ? { p: placeGrip.p.clone().add(V3(0, 0.07, 0)), q: placeGrip.q.clone() } : null;
  const shwB = shw ? showCardPose(perf, best.alpha) : null;
  const showGrip = shwB ? gripForCard(shwB.p, shwB.q, gripP) : null;
  const moves = [];
  const e = perf.eff.R;
  /** gira a carta presa em volta do eixo da pinça: de onde ela está até a pegada gp (ψ) */
  const pivotStart = (m) => { const h = e.held[0]; m.h0 = { p: h.p.clone(), q: h.q.clone() }; m.dpsi = gripP.psi - grip.psi; };
  const pivotFrame = (m, u) => { const r = Q().setFromAxisAngle(V3(0, 0, 1), m.dpsi * u), h = e.held[0]; h.p.copy(m.h0.p).applyQuaternion(r); h.q.copy(r).multiply(m.h0.q); };
  /** a mão vai até um quadro-chave da pinça: caminho em mínimo solavanco, giro pelas juntas, tronco do quadro-chave */
  const goTo = (dur, target, { lift = 0.04, look = null, pivot = false, up = false, done = null, unpin = false } = {}) => ({
    dur,
    start(P) {
      // parte da pinça de verdade (o IK pode ter ficado aquém do comando): sem salto no primeiro quadro
      this.A = ch.hands.R.gripNow(); e.p.copy(this.A.p); e.q.copy(this.A.q); this.T0 = trunkCopy(P.trunk);
      const key = P.solveKey({ R: { grip: target }, L: P.effTarget('L') }, P.trunk);
      this.T1 = key.t;
      // a mão gira no caminho pelas juntas: da postura de agora (giro do cotovelo, punho) até a do quadro-chave
      this.J0 = armPosture(e.sol); this.J1 = armPosture(key.sol.R);
      const sw = clearSweep(P, 'R', this.A, target, this.J0, this.J1, this.T0, this.T1, { lift, up });
      this.J1 = sw.J1; this.tw = sw.tw; this.lift = sw.lift;
      if (look === 'opponent') P.opponentGaze(P.gaze.p); else if (look) P.gaze.p.copy(look);
      if (pivot) pivotStart(this);
    },
    frame(P, s) {
      pathPoint(this.A.p, target.p, s, { lift: this.lift, up }, e.p);
      const u = mj(seg(s, 0.0, 0.8));
      e.q.slerpQuaternions(this.A.q, target.q, u); // palpite (a orientação de verdade vem das juntas)
      if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, mj(seg(s, this.tw[0], this.tw[1])), e.joint ?? undefined);
      trunkLerp(this.T0, this.T1, mj(seg(s, -0.08, 1.1)), P.trunk);
      if (pivot) pivotFrame(this, mj(seg(s, 0.1, 0.75)));
      if (unpin) pinW(1 - mj(seg(s, 0, 0.7)));           // o leque volta a seguir o tronco (para o descanso)
    },
    end(P) { if (unpin && fromFan) P.fanPin = null; done?.(P); },
  });
  // 1. alcance até acima da borda da carta (abrindo a mão)
  moves.push({
    dur: T(toss ? 0.45 : 0.62), look: () => cardLive().p,
    start(P) {
      this.A = ch.hands.R.gripNow(); this.T0 = trunkCopy(P.trunk); this.S0 = shapeCopy(e.shape);
      // quadro-chave com a carta onde a mão esquerda vai oferecê-la
      pinW(1);
      const B1 = pre(graspPose(c0), 0.05, c0);
      const k = P.solveKey({ R: { grip: B1 }, L: P.effTarget('L') }, P.trunk); this.T1 = k.t;
      pinW(0);
      this.J0 = armPosture(e.sol); this.J1 = armPosture(k.sol.R);
      e.mode = 'grip'; P.gaze.p.copy(c0.p);
    },
    frame(P, s) {
      pinW(mj(seg(s, 0, 0.6)));                                                 // a esquerda oferece a carta
      const g = graspPose(), B = pre(g, 0.05), u = mj(seg(s, 0.2, 0.8));      // gira depois de sair da mesa
      pathPoint(this.A.p, B.p, s, { lift: 0.03, up: true, down: true }, e.p); e.q.slerpQuaternions(this.A.q, B.q, u);
      if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, u, e.joint ?? undefined);
      e.shape = s < 0.65 ? shapeLerp(this.S0, SHAPES.open, mj(s / 0.65)) : shapeLerp(SHAPES.open, SHAPES.open, 0);
      trunkLerp(this.T0, this.T1, mj(seg(s, -0.08, 1.1)), P.trunk);
      P.gaze.p.copy(cardLive().p);
    },
  });
  // 2. desce até a borda e fecha a pinça
  moves.push({
    dur: T(toss ? 0.16 : 0.24),
    start(P) { this.A = ch.hands.R.gripNow(); },
    frame(P, s) {
      const g = graspPose(); e.p.lerpVectors(this.A.p, g.p, mj(s)); e.q.slerpQuaternions(this.A.q, g.q, mj(s));
      e.shape = shapeLerp(SHAPES.open, pinch, mj(seg(s, 0.35, 1)));
    },
    end(P) {
      // prende a carta na pinça direita na pose em que ela está (sem salto) e tira do leque
      P.render();
      const k = cardLive(); card.position.copy(k.p); card.quaternion.copy(k.q);
      const gR = ch.hands.R.gripNow(), qi = gR.q.clone().invert();
      e.held = [{ obj: card, p: card.position.clone().sub(gR.p).applyQuaternion(qi), q: qi.multiply(card.quaternion.clone()) }];
      if (globalThis.__CHAR_DEBUG__) console.warn('pegou', 'erro da pinça', (e.held[0].p.distanceTo(grip.p) * 100).toFixed(1), 'cm', Math.round(2 * Math.acos(Math.min(1, Math.abs(e.held[0].q.dot(grip.q)))) / D), '°');
      const L = P.eff.L.held;
      if (fanItem && L) { const i = L.indexOf(fanItem); if (i >= 0) L.splice(i, 1); if (P.fan) P.fan.cards = L.map((h) => h.obj); }
      on.taken?.();
    },
  });
  // 3. puxa a carta para fora do leque, ao longo dela (jogando, o puxar é o começo do arremesso: ver abaixo)
  if (!toss) moves.push({
    dur: T(0.26),
    start(P) {
      this.A = ch.hands.R.gripNow(); e.q.copy(this.A.q);
      this.up = V3(0, 1, 0).applyQuaternion(e.held[0].obj.quaternion).multiplyScalar(0.075); this.rf = fanItem ? refan(P, T(0.35)) : null;
      // se a pinça pegou a carta um pouco fora do planejado, ela assenta na pegada planejada enquanto sai do leque
      // (as pegadas de mostrar e pousar contam com ela)
      const h = e.held[0]; this.h0 = { p: h.p.clone(), q: h.q.clone() };
    },
    frame(P, s) {
      e.p.copy(this.A.p).addScaledVector(this.up, mj(s)); this.rf?.frame(P, s);
      const h = e.held[0], u = mj(s); h.p.lerpVectors(this.h0.p, grip.p, u); h.q.slerpQuaternions(this.h0.q, grip.q, u);
    },
  });
  if (shw) {
    // 4. vira a carta para o oponente (a carta gira na pinça para a pegada de pousar no caminho); o olhar vai para ele
    moves.push(goTo(T(0.55), showGrip, { lift: 0.03, look: 'opponent', pivot: true, unpin: true, done: () => on.showing?.() }));
    // 5. mostra (parada, com um leve assentar)
    moves.push({
      dur: T(Math.max(0.08, show)),
      start() { this.A = e.p.clone(); },
      frame(P, s) { e.p.copy(this.A).add(V3(0, 0.008 * Math.sin(Math.PI * Math.min(1, s * 1.4)), 0)); },
      end() { on.shown?.(); },
    });
    // sem casa: segura mostrando até o chamador liberar (o jogo dissolve a carta na mão)
    if (!place) moves.push({ dur: T(0.1), until: () => !hold() });
  }
  if (toss) {
    // 3. puxa a carta do leque e já a joga, num gesto só, sem parar: a pinça sai ao longo da carta (tirando-a do
    // leque) e segue em curva até a soltura à frente do corpo, chegando lá ainda em movimento. O olhar vai para o
    // oponente (quem joga olha a mesa do outro, não a própria mão).
    const fling = (s) => s * s * (2 - s);            // parte parado e chega com velocidade (não freia na soltura)
    const dirT = V3();                               // direção do arremesso (horizontal), para o acompanhamento
    moves.push({
      dur: T(0.4),
      start(P) {
        this.A = ch.hands.R.gripNow(); e.p.copy(this.A.p); e.q.copy(this.A.q); this.T0 = trunkCopy(P.trunk);
        // ponto de controle da curva: ao longo da carta, para fora do leque (a saída é na direção da carta)
        this.C = this.A.p.clone().addScaledVector(V3(0, 1, 0).applyQuaternion(e.held[0].obj.quaternion), 0.09);
        // o tronco volta ao neutro (ele se inclinou para alcançar o leque) junto com a mão, no mesmo passo dela,
        // nunca antes: quem leva a carta é o braço, que estica para a frente (a soltura é medida com o tronco reto)
        this.T1 = trunkLerp(this.T0, trunkZero(), 1);
        const key = P.poseFor(this.T1, { R: { grip: placeGrip }, L: P.effTarget('L') }, { mode: 'global', samples: 24, apply: false });
        this.J0 = armPosture(e.sol); this.J1 = armPosture(key.sol.R);
        const sw = clearSweep(P, 'R', this.A, placeGrip, this.J0, this.J1, this.T0, this.T1, { lift: 0, tw: [0, 1] });
        this.J1 = sw.J1; this.tw = sw.tw;
        this.rf = fanItem ? refan(P, T(0.35)) : null;
        const h = e.held[0]; this.h0 = { p: h.p.clone(), q: h.q.clone() }; this.dpsi = gripP.psi - grip.psi;
        dirT.copy(placeGrip.p).sub(this.C).setY(0).normalize();
        P.opponentGaze(P.gaze.p);
      },
      frame(P, s) {
        const u = fling(s), a = 1 - u;
        e.p.copy(this.A.p).multiplyScalar(a * a).addScaledVector(this.C, 2 * u * a).addScaledVector(placeGrip.p, u * u);
        // o giro da mão e a postura do braço andam junto com a posição (não antes: senão o punho dobra parado e só
        // depois a mão sai)
        e.q.slerpQuaternions(this.A.q, placeGrip.q, u);
        if (this.J0 && this.J1) e.joint = postureLerp(this.J0, this.J1, clamp((u - this.tw[0]) / (this.tw[1] - this.tw[0]), 0, 1), e.joint ?? undefined);
        trunkLerp(this.T0, this.T1, u, P.trunk);
        this.rf?.frame(P, s);
        // a carta assenta na pegada planejada e gira na pinça até a pegada de soltar
        const h = e.held[0], st = mj(seg(s, 0, 0.3)), r = Q().setFromAxisAngle(V3(0, 0, 1), this.dpsi * u);
        h.p.lerpVectors(this.h0.p, grip.p, st).applyQuaternion(r);
        h.q.slerpQuaternions(this.h0.q, grip.q, st).premultiply(r);
        pinW(1 - mj(seg(s, 0, 0.6)));               // o leque volta a seguir o tronco
      },
      end(P) {
        if (fromFan) P.fanPin = null;
        // solta: a carta sai da mão e voa sozinha até a casa — cai (gravidade, sem subir) até encostar no tampo e
        // desliza o resto, freando; deita no ângulo da casa no ar. O voo tem o tempo do relógio (0,15–0,3 s pela
        // distância), um pouco mais curto quando o jogo acelera.
        P.render();
        e.held = null; on.released?.();
        const p0 = card.position.clone(), q0 = card.quaternion.clone();
        const dist = Math.hypot(place.p.x - p0.x, place.p.z - p0.z);
        const LAND = 0.7;                            // fração do voo em que ela encosta na mesa
        P.spawn({
          dur: clamp(0.12 + 0.5 * dist, 0.15, 0.3) / Math.max(1, speed) ** 0.35,
          frame(u) {
            const hz = 1 - (1 - u) ** 2, ul = Math.min(1, u / LAND);
            card.position.set(p0.x + (place.p.x - p0.x) * hz, p0.y + (place.p.y - p0.y) * ul * ul, p0.z + (place.p.z - p0.z) * hz);
            card.quaternion.slerpQuaternions(q0, place.q, 1 - (1 - ul) ** 2);
          },
          end() { card.position.copy(place.p); card.quaternion.copy(place.q); on.landed?.(); },
        });
      },
    });
    // 4. acompanhamento: a mão segue um pouco na direção do arremesso, abrindo, freia e fica aberta um instante
    moves.push({
      dur: T(0.16),
      start(P) { this.A = ch.hands.R.gripNow(); e.p.copy(this.A.p); e.q.copy(this.A.q); this.S0 = shapeCopy(e.shape); },
      frame(P, s) {
        const u = 1 - (1 - Math.min(1, s / 0.6)) ** 2;
        e.p.copy(this.A.p).addScaledVector(dirT, 0.035 * u); e.p.y += 0.01 * u;
        e.shape = shapeLerp(this.S0, SHAPES.open, mj(Math.min(1, s / 0.5)));
      },
    });
  } else if (place) {
    // 6. leva até acima da casa (o olhar vai antes para a casa; o tronco se ajusta)
    moves.push(goTo(T(shw ? 0.6 : 0.85), hoverGrip, { lift: shw ? 0.02 : 0.04, look: place.p, pivot: !shw, unpin: !shw }));
    // 7. pousa (desacelerando)
    moves.push({
      dur: T(0.32),
      start(P) { this.A = ch.hands.R.gripNow(); e.p.copy(this.A.p); e.q.copy(this.A.q); this.T0 = trunkCopy(P.trunk); this.T1 = P.solveKey({ R: { grip: placeGrip }, L: P.effTarget('L') }, P.trunk, { moveCost: 4 }).t; },
      frame(P, s) {
        const u = 1 - (1 - s) ** 2.2; // desaceleração longa no fim
        e.p.lerpVectors(this.A.p, placeGrip.p, mj(u)); e.q.slerpQuaternions(this.A.q, placeGrip.q, mj(u));
        trunkLerp(this.T0, this.T1, mj(s), P.trunk);
      },
    });
    // 8. solta: abre a mão; a carta cai (gravidade) com o bico na frente e deita na casa girando sobre a borda de
    // longe. A queda tem o tempo da física (não acelera com o jogo); a mão abre no ritmo do jogo.
    const fallT = Math.sqrt(2 * Math.max(0.004, best.lift + 0.004) / 9.81), flopT = 0.07 + 0.12 * best.beta;
    const open = T(0.12);
    moves.push({
      dur: Math.max(0.16 / Math.max(1, speed), 0.04 + fallT + flopT),
      start(P) {
        P.render();
        e.held = null; this.p0 = card.position.clone(); this.q0 = card.quaternion.clone();
        this.land = tiltedPlace(place.p, place.q, best.beta);            // a carta encosta a borda de longe na mesa
        on.released?.();
      },
      frame(P, s) {
        // solta abrindo só o necessário e subindo junto (abrir a mão estica os dedos para baixo)
        const tt = s * this.dur, so = clamp(tt / open, 0, 1);
        e.shape = shapeLerp(pinch, SHAPES.open, 0.6 * mj(so)); e.p.y = placeGrip.p.y + 0.03 * mj(clamp(tt / (open * 1.15), 0, 1));
        const tf = tt - 0.03;                                             // os dedos abrem um instante antes
        if (tf <= 0) return;
        if (tf < fallT) {                                                 // queda livre até encostar
          const u = (tf / fallT) ** 2;
          card.position.lerpVectors(this.p0, this.land.p, u); card.quaternion.slerpQuaternions(this.q0, this.land.q, u);
        } else {                                                          // deita sobre a borda (acelerando)
          const u = Math.min(1, (tf - fallT) / flopT) ** 2;
          card.position.lerpVectors(this.land.p, place.p, u); card.quaternion.slerpQuaternions(this.land.q, place.q, u);
        }
      },
      end() { card.position.copy(place.p); card.quaternion.copy(place.q); on.landed?.(); },
    });
  } else {
    // sem casa: a carta some da mão (o jogo a dissolve); a mão solta o que não há mais
    moves.push({
      dur: T(0.14),
      start() { e.held = null; on.released?.(); },
      frame(P, s) { e.shape = shapeLerp(pinch, SHAPES.open, 0.5 * mj(s)); },
      end() { on.landed?.(); },
    });
  }
  // 9. volta ao descanso
  const back = restMove(perf, 'R', T(toss ? 0.42 : 0.55), { lift: toss ? 0.03 : 0.05, look: 'opponent' });
  const backEnd = back.end;
  back.end = function (P) { backEnd.call(this, P); on.done?.(); };
  moves.push(back);
  for (const m of moves) perf.push(m);
  return { grip, gripPlace: gripP };
}

/**
 * Estúdio: joga a carta `index` do leque na casa `slot` da mesa (pegada escolhida pelo conforto da postura final).
 * show > 0: mostra a carta ao oponente antes de pousar.
 */
export function playCard(perf, { index = null, slot, faceUp = false, readable = 'opponent', show = 0, speed = 1, on = {} } = {}) {
  const ch = perf.ch, tb = ch.stance.table;
  if (!tb || !perf.fan?.cards.length) return null;
  const held = perf.eff.L.held;
  const k = index ?? Math.floor((held.length - 1) / 2);
  const item = held[k], S = tb.slots[slot];
  // pose final da carta na casa
  const yc = V3(0, 0, readable === 'self' ? 1 : -1), zc = V3(0, faceUp ? 1 : -1, 0), xc = V3().crossVectors(yc, zc);
  const place = { p: V3(S.x, tb.top + CARD_THICK, S.z), q: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xc, yc, zc)) };
  // pose da carta no leque agora (espaço de root)
  const cardNow = () => { const g = ch.hands.L.gripNow(); return { p: item.p.clone().applyQuaternion(g.q).add(g.p), q: g.q.clone().multiply(item.q) }; };
  return cardPlay(perf, { cardNow, card: item.obj, place, show, speed, on, fanItem: item });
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
      if (look === 'opponent') P.opponentGaze(P.gaze.p);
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

/**
 * Gesto da mão direita (falas do rival, 15/12/2026): 'point' aponta o indicador para o oponente; 'fist' ergue o punho
 * cerrado ao lado da cabeça. Vai (0,45 s), segura `hold` s com um tremor de ênfase e volta ao descanso.
 */
export function gesture(perf, kind, { hold = 0.9 } = {}) {
  const ch = perf.ch, J = ch.J, s = 'R', e = perf.eff[s], sh = J.pos(J.bones.UpperArmR);
  const point = kind === 'point';
  // (o personagem olha para +Z; a direita dele fica em -X)
  // apontar: braço quase esticado na altura do ombro, o dedo mirando os olhos do oponente (a câmera do jogador)
  let goal;
  if (point) {
    const p = V3(sh.x - 0.2, sh.y + 0.1, sh.z + 0.36), eye = perf.opponentGaze(V3());
    const fingers = eye.sub(p).normalize(), palm = V3(0, -1, 0).addScaledVector(fingers, -fingers.y).normalize();
    goal = { p: p.addScaledVector(fingers, -0.08), q: J.handQuat(s, fingers, palm) };
  } else goal = { p: V3(sh.x * 1.3, sh.y + 0.2, sh.z + 0.12), q: J.handQuat(s, V3(0.1, 1, 0.2).normalize(), V3(0, 0.1, 1).normalize()) };
  const shape = point ? SHAPES.point : SHAPES.fist, w = V3();
  perf.push({
    dur: 0.45,
    start(P) {
      this.A = { p: J.pos(ch.hands[s].wrist), q: J.world(ch.hands[s].wrist) }; this.T0 = trunkCopy(P.trunk);
      this.T1 = P.solveKey({ [s]: { wrist: goal }, L: P.effTarget('L') }, P.trunk).t;
      e.mode = 'wrist'; e.joint = null; this.S0 = shapeCopy(e.shape); P.opponentGaze(P.gaze.p);
    },
    frame(P, u) {
      pathPoint(this.A.p, goal.p, u, { lift: 0.06, up: true }, e.p); e.q.slerpQuaternions(this.A.q, goal.q, mj(u));
      e.shape = shapeLerp(this.S0, shape, mj(u)); trunkLerp(this.T0, this.T1, mj(u), P.trunk);
    },
  });
  // ênfase: o dedo cutuca o ar, o punho sacode
  perf.push({ dur: hold, frame(P, u) { const k = Math.sin(u * Math.PI * 4) * 0.025 * (1 - u); e.p.copy(goal.p).add(w.set(0, point ? 0 : k, point ? k : 0)); } });
  perf.push(restMove(perf, s, 0.6));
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
