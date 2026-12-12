// Cinemática inversa: braço (analítico, 7 graus), pernas (dois ossos) e o tronco por sinergias.
//
// Braço — a solução analítica de Tolani, Goswami & Badler (2000) / Kallmann (2008): com o ombro S e o punho W
// fixos, o cotovelo só pode estar num círculo em volta do eixo S→W (o ângulo do cotovelo sai da distância, pela lei
// dos cossenos). O ângulo nesse círculo é o "giro" φ (swivel): φ = 0 com o cotovelo para baixo, φ > 0 com ele para
// fora. Para cada φ o resto é conta fechada: o braço aponta para o cotovelo com o eixo da dobra no plano do braço,
// o antebraço dobra, e o que falta para a mão chegar na orientação pedida vira pronação + flexão + desvio do punho,
// cortados na amplitude. Entre todos os φ, fica o de menor custo: desconforto das articulações (anatomy.js),
// passar do limite, erro de orientação da mão, cotovelo/antebraço entrando no corpo ou na mesa e, entre quadros,
// pular de φ. Nada de iteração numérica que pode divergir: o braço sempre chega no ponto (se alcança), e o que não
// dá para fazer sem quebrar o punho vira erro de orientação, não um punho torto.
import * as THREE from 'three';
import { alignPair, limit, comfort, qAngle } from './joints.js';
/** @typedef {import('./joints.js').Joints} Joints */
import { SCAPULOHUMERAL } from './anatomy.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const DOWN = V3(0, -1, 0), FWD = V3(0, 0, 1);
const _v1 = V3(), _v2 = V3(), _v3 = V3(), _q1 = Q();

/** distância de um ponto a um segmento */
function pointSeg(p, a, b) {
  const ab = _v1.subVectors(b, a), t = clamp(_v2.subVectors(p, a).dot(ab) / (ab.lengthSq() || 1), 0, 1);
  return _v3.copy(a).addScaledVector(ab, t).distanceTo(p);
}
/** distância entre dois segmentos (amostrada; basta para custo) */
function segSeg(a, b, c, d, n = 6) {
  let best = Infinity; const p = V3();
  for (let i = 0; i <= n; i++) { p.lerpVectors(a, b, i / n); best = Math.min(best, pointSeg(p, c, d)); }
  return best;
}

/** pesos do custo do braço (ver o comentário do topo) */
export const ARM_COST = {
  comfort: 1, limit: 40, ori: 6, clearBody: 300, clearTable: 300, continuity: 0.6, elbowUp: 0.4, elbowIn: 4, elbowOut: 1.5,
  bodyMargin: 0.025, tableMargin: 0.012,
};

/** braço de um lado: constantes medidas no bind e o solver */
export class ArmIK {
  /** @param {Joints} J @param {'L'|'R'} side @param {any} [body] corpo de body.js (ossos de torção, cápsulas) */
  constructor(J, side, body = null) {
    this.J = J; this.side = side; this.body = body;
    const B = J.bones, bp = (n) => J.bind.get(B[n + side]).p;
    this.clav = J.byId[`clavicle${side}`]; this.sh = J.byId[`shoulder${side}`]; this.el = J.byId[`elbow${side}`]; this.wr = J.byId[`wrist${side}`];
    this.L1 = bp('UpperArm').distanceTo(bp('LowerArm'));
    this.L2 = bp('LowerArm').distanceTo(bp('Wrist'));
    const ua = this.sh.bone;
    // eixo do braço e da dobra do cotovelo no referencial do osso do braço
    this.segUA = bp('LowerArm').clone().sub(bp('UpperArm')).applyQuaternion(J.bind.get(ua).q.clone().invert()).normalize();
    this.hinge = this.el.axes.flex.clone();
    this.sgn = side === 'L' ? 1 : -1;
    this.twist = body?.twist?.[side] ?? null;
    this.lastPhi = 0.3;
  }
  get reach() { return this.L1 + this.L2; }

  /**
   * Resolve o braço para um φ. ctx: { qClav, S, qHand (orientação pedida do osso da mão, espaço de root) ou null,
   * W (punho), frame: {down, lat} (referência do giro), obst } — devolve a pose e o custo.
   */
  evalPhi(ctx, phi, out = {}) {
    const { S, W } = ctx;
    const n = V3().subVectors(W, S); let d = n.length(); n.divideScalar(d || 1);
    d = clamp(d, Math.abs(this.L1 - this.L2) + 1e-4, this.reach - 1e-5);
    const c = (this.L1 * this.L1 - this.L2 * this.L2 + d * d) / (2 * d), r = Math.sqrt(Math.max(0, this.L1 * this.L1 - c * c));
    // referência do giro: "para baixo" e "para fora" do tronco, tirando a parte ao longo de S→W
    const u = V3().copy(ctx.frame.down).addScaledVector(n, -n.dot(ctx.frame.down));
    if (u.lengthSq() < 1e-6) u.copy(ctx.frame.fwd).addScaledVector(n, -n.dot(ctx.frame.fwd));
    u.normalize();
    const v = V3().crossVectors(n, u).multiplyScalar(this.sgn);           // +φ = cotovelo para fora
    const e = u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(v, Math.sin(phi));
    const Wr = S.clone().addScaledVector(n, d);                            // o punho de verdade (se não alcança, na reta)
    const E = S.clone().addScaledVector(n, c).addScaledVector(e, r);
    const d1 = V3().subVectors(E, S).normalize(), d2 = V3().subVectors(Wr, E).normalize();
    const hingeW = V3().crossVectors(e, n).normalize();
    const qUA = alignPair(this.segUA, this.hinge, d1, hingeW, Q());
    const theta = Math.acos(clamp(d1.dot(d2), -1, 1));
    const J = this.J;
    const qFA = J.childWorld(this.el, qUA, { flex: theta }, Q());
    const shA = J.angles(this.sh, J.delta(this.sh, ctx.qClav, qUA, Q()));
    // punho: o que falta da orientação do antebraço até a da mão pedida
    let wrA, qHand, err = 0, over = 0;
    if (ctx.qHand) {
      wrA = J.angles(this.wr, J.delta(this.wr, qFA, ctx.qHand, Q()));
      over = limit(this.wr, wrA, true);
      qHand = J.childWorld(this.wr, qFA, wrA, Q());
      err = qAngle(qHand, ctx.qHand);
    } else {
      wrA = { ...(ctx.wristDefault ?? { pron: 0, flex: -0.15, dev: -0.05 }) };
      qHand = J.childWorld(this.wr, qFA, wrA, Q());
    }
    const elA = { flex: theta };
    // custo
    const K = ctx.cost ?? ARM_COST;
    let cost = K.comfort * (comfort(this.sh, shA) + comfort(this.el, elA) + comfort(this.wr, wrA));
    const shOver = limit(this.sh, { ...shA });
    cost += K.limit * (shOver * shOver + over * over) + K.ori * err * err * (ctx.oriWeight ?? 1);
    // cotovelo para cima custa (segurar o braço levantado cansa): altura do cotovelo acima do "pendurado"
    cost += K.elbowUp * Math.max(0, (E.y - (S.y - this.L1)) / this.L1) ** 2;
    // cotovelo para dentro, à frente do peito, custa: o cotovelo fica do lado do corpo (mais de 5 cm para dentro do
    // ombro já é o braço cruzando o peito, a pose de "braço quebrado")
    const inward = -this.sgn * (E.x - S.x);
    cost += (K.elbowIn ?? 0) * Math.max(0, (inward - 0.05) / 0.1) ** 2;
    // e para fora também: o cotovelo aberto em asa (mais de 6 cm para fora do ombro) é o braço "de galinha". Sem
    // isto o IK tem dois vales quase empatados para a mesma mão — cotovelo debaixo do ombro com o antebraço pronado,
    // ou cotovelo aberto e alto com o antebraço supinado — e caía no segundo (sonda da soltura, 12/12/2026)
    cost += (K.elbowOut ?? 0) * Math.max(0, (-inward - 0.06) / 0.1) ** 2;
    const o = ctx.obst;
    let pen = 0;
    if (o?.torso) for (const cap of o.torso) {
      // cotovelo e antebraço fora das cápsulas do tronco (com folga)
      const m = cap.r + K.bodyMargin;
      const dE = pointSeg(E, cap.a, cap.b), dF = segSeg(E, Wr, cap.a, cap.b, 4);
      pen += K.clearBody * (Math.max(0, m - dE) ** 2 + Math.max(0, m - dF) ** 2) / (m * m) * 0.01;
    }
    if (o?.table) {
      // cotovelo e antebraço acima do tampo quando estão sobre a mesa
      const t = o.table, P = V3();
      for (let i = 0; i <= 4; i++) {
        P.lerpVectors(E, Wr, i / 4);
        if (P.z > t.edge - 0.03 && Math.abs(P.x) < t.width / 2) {
          const below = t.top + K.tableMargin + (i === 4 ? 0 : 0.03) - P.y;
          if (below > 0) pen += K.clearTable * below * below;
        }
      }
    }
    cost += pen;
    if (ctx.phiHint !== undefined) { const dp = Math.atan2(Math.sin(phi - ctx.phiHint), Math.cos(phi - ctx.phiHint)); cost += K.continuity * (ctx.phiWeight ?? 1) * dp * dp; }
    Object.assign(out, { phi, E, W: Wr, qUA, qFA, qHand, theta, ang: { shoulder: shA, elbow: elA, wrist: wrA }, err, over: shOver + over, pen, cost });
    return out;
  }

  /**
   * Procura o melhor φ. mode 'global': amostra o círculo todo e refina; 'local': só perto de ctx.phiHint.
   */
  solve(ctx, { mode = 'global', samples = 36, window = 0.45 } = {}) {
    let best = null;
    const tryPhi = (phi) => { const s = this.evalPhi(ctx, phi); if (!best || s.cost < best.cost) best = s; return s.cost; };
    let lo, hi;
    if (mode === 'global' || ctx.phiHint === undefined) {
      // faixa útil do giro (Kallmann 2008 procura em −15°..130°; aqui um pouco mais larga, o custo decide)
      const A = -40 * Math.PI / 180, B = 165 * Math.PI / 180, st = (B - A) / (samples - 1);
      for (let i = 0; i < samples; i++) tryPhi(A + st * i);
      lo = best.phi - st; hi = best.phi + st;
    } else {
      const n = 9; for (let i = 0; i < n; i++) tryPhi(ctx.phiHint - window + (2 * window * i) / (n - 1));
      lo = best.phi - window / 4; hi = best.phi + window / 4;
    }
    // seção áurea
    const g = (Math.sqrt(5) - 1) / 2;
    let a = hi - g * (hi - lo), b = lo + g * (hi - lo), fa = tryPhi(a), fb = tryPhi(b);
    for (let i = 0; i < 14; i++) {
      if (fa < fb) { hi = b; b = a; fb = fa; a = hi - g * (hi - lo); fa = tryPhi(a); } else { lo = a; a = b; fa = fb; b = lo + g * (hi - lo); fb = tryPhi(b); }
    }
    this.lastPhi = best.phi;
    return best;
  }

  /** escreve a solução nos ossos (braço, antebraço, mão e ossos de torção) */
  apply(sol) {
    const J = this.J;
    J.setWorld(this.sh.bone, sol.qUA);
    J.setWorld(this.el.bone, sol.qFA);
    J.setWorld(this.wr.bone, sol.qHand);
    this.applyTwist(sol.ang.wrist.pron ?? 0, sol.ang.shoulder.rot ?? 0);
  }
  /** distribui a pronação pelo antebraço e desfaz parte da rotação do úmero no deltoide (ossos de body.js) */
  applyTwist(pron, humRot) {
    if (!this.twist) return;
    // o eixo de pronação no referencial do antebraço: o mesmo eixo do punho (pron) — o osso de torção tem a orientação do antebraço
    const ax = this.wr.axes.pron;
    for (const t of this.twist.fore) { t.bone.quaternion.setFromAxisAngle(ax, t.k * pron); t.bone.updateMatrixWorld(true); }
    const axU = this.sh.axes.rot.clone().applyQuaternion(this.sh.zeroRel.clone().invert()); // eixo do úmero no osso do braço
    for (const t of this.twist.upper) { t.bone.quaternion.setFromAxisAngle(axU, t.k * humRot); t.bone.updateMatrixWorld(true); }
  }
}

/**
 * Perna: dois ossos. O pé é filho da raiz (fica plantado sozinho); a perna tem de voltar até ele quando a pelve
 * se mexe. O osso do pé nasce perto do chão (não no tornozelo), então a conta é relativa à pose zero: o joelho
 * dobra o que a distância quadril→pé pede a mais que na pose zero, a coxa gira o mínimo para o pé cair no lugar e
 * depois gira em volta da reta quadril→pé para o joelho apontar para a frente da pelve.
 */
export class LegIK {
  constructor(J, side) {
    this.J = J; this.side = side;
    this.hip = J.byId[`hip${side}`]; this.knee = J.byId[`knee${side}`];
    this.foot = J.bones[`Foot${side}`];
  }
  /** com o corpo em zeroPose: mede a perna (comprimentos e o ponto do pé no referencial da canela) */
  captureZero() {
    const J = this.J, H = J.pos(this.hip.bone), K = J.pos(this.knee.bone), F = J.pos(this.foot);
    this.L1 = H.distanceTo(K); this.L2 = K.distanceTo(F);
    this.alpha0 = Math.acos(clamp(H.clone().sub(K).normalize().dot(F.clone().sub(K).normalize()), -1, 1));
    this.footLocal = this.knee.bone.worldToLocal(J.root.localToWorld(F.clone()));
    this.F0 = F;
  }
  footPoint() { return this.J.root.worldToLocal(this.knee.bone.localToWorld(this.footLocal.clone())); }
  /** resolve com o pé em F (espaço de root); `fwd` = para onde o joelho aponta */
  apply(F, fwd) {
    const J = this.J;
    J.write(this.hip, {});
    const H = J.pos(this.hip.bone);
    const d = Math.min(H.distanceTo(F), this.L1 + this.L2 - 1e-5);
    const alpha = Math.acos(clamp((this.L1 * this.L1 + this.L2 * this.L2 - d * d) / (2 * this.L1 * this.L2), -1, 1));
    J.write(this.knee, { flex: Math.max(0, this.alpha0 - alpha) });
    const qUL = J.world(this.hip.bone, Q());
    const toF = F.clone().sub(H).normalize();
    qUL.premultiply(_q1.setFromUnitVectors(this.footPoint().sub(H).normalize(), toF));
    J.setWorld(this.hip.bone, qUL);
    // giro em volta de quadril→pé: joelho para a frente
    const K = J.pos(this.knee.bone).sub(H), kp = K.addScaledVector(toF, -K.dot(toF));
    const fp = fwd.clone().addScaledVector(toF, -fwd.dot(toF));
    if (kp.lengthSq() > 1e-8 && fp.lengthSq() > 1e-8) {
      kp.normalize(); fp.normalize();
      const ang = Math.atan2(V3().crossVectors(kp, fp).dot(toF), kp.dot(fp));
      J.setWorld(this.hip.bone, qUL.premultiply(_q1.setFromAxisAngle(toF, ang)));
    }
  }
}

/**
 * Tronco por sinergias (não junta por junta): inclinação nos quadris (lean), curva da coluna (bend), giro (twist),
 * inclinação lateral (side), deslocamento da pelve (shift) e as clavículas. A coluna reparte cada sinergia pelas
 * vértebras numa proporção fixa — a rotação fica quase toda na torácica (~25° de T1 a L1 contra ~7° da lombar:
 * Fujimori 2012, Troke 2005), a flexão se espalha mais pela lombar.
 */
export const SPINE_SHARE = {
  flex: { lumbar: 0.45, thoracic: 0.35, chest: 0.2 },
  rot: { lumbar: 0.2, thoracic: 0.45, chest: 0.35 },
  lat: { lumbar: 0.4, thoracic: 0.35, chest: 0.25 },
};
export const trunkZero = () => ({ lean: 0, bend: 0, twist: 0, side: 0, pelvisYaw: 0, shift: V3(), clav: { L: { elev: 0, prot: 0 }, R: { elev: 0, prot: 0 } }, head: { yaw: 0, pitch: 0, roll: 0 } });

export class Body {
  /** @param {Joints} J */
  constructor(J, body = null) {
    this.J = J;
    this.arms = { L: new ArmIK(J, 'L', body), R: new ArmIK(J, 'R', body) };
    this.legs = { L: new LegIK(J, 'L'), R: new LegIK(J, 'R') };
    const B = J.bones, bp = (n) => J.bind.get(B[n]).p;
    this.body0 = B.Body.position.clone();                                    // Body (local) na pose zero
    this.hipC = bp('UpperLegL').clone().add(bp('UpperLegR')).multiplyScalar(0.5); // centro das cabeças do fêmur
    this.ankle = { L: null, R: null };
    this.capsules = body?.capsules ?? [];
    /** sentado: { drop (quanto a pelve desce), feet {L,R} (onde ficam os ossos Foot) } — null = em pé */
    this.seat = null;
  }
  /** guarda a pose zero (chamar com o corpo em zeroPose) */
  captureZero() {
    const J = this.J;
    this.body0.copy(J.bones.Body.position);
    this.hipC0 = J.pos(J.bones.UpperLegL).add(J.pos(J.bones.UpperLegR)).multiplyScalar(0.5);
    this.bodyPos0 = J.pos(J.bones.Body);
    this.hip0 = { L: J.pos(J.bones.UpperLegL), R: J.pos(J.bones.UpperLegR) };
    for (const s of ['L', 'R']) { this.legs[s].captureZero(); this.ankle[s] = this.legs[s].F0.clone(); }
  }
  /**
   * Sentar (chamar com o corpo na pose zero, depois de captureZero). A cadeira é a de uma pessoa bem sentada: assento
   * na altura da dobra do joelho, coxas quase na horizontal (`thigh` abaixo dela), canela um pouco à frente da
   * vertical (`shin`; joelho ~80° dobrado, o jeito relaxado) e os pés no chão, afastados na largura do quadril.
   * O tronco continua o mesmo: a pelve só desce (drop) e as sinergias passam a girar em volta dos quadris sentados.
   * Devolve { drop, feet, knee: {L,R} } ou null (em pé).
   */
  sit(on = true, { thigh = 4 * Math.PI / 180, shin = 8 * Math.PI / 180, splay = 0.025 } = {}) {
    this.seat = null;
    if (!on) return null;
    const lg = this.legs, L1 = (lg.L.L1 + lg.R.L1) / 2, L2 = (lg.L.L2 + lg.R.L2) / 2;
    const floor = (lg.L.F0.y + lg.R.F0.y) / 2;
    const drop = V3(0, floor + L2 * Math.cos(shin) + L1 * Math.sin(thigh) - this.hipC0.y, 0);
    const feet = {}, knee = {};
    for (const s of ['L', 'R']) {
      const H = this.hip0[s].clone().add(drop), sx = Math.sign(H.x - this.hipC0.x) || 1;
      const K = H.clone().add(V3(sx * splay, -lg[s].L1 * Math.sin(thigh), lg[s].L1 * Math.cos(thigh)));
      const F = K.clone().add(V3(sx * splay * 0.4, -lg[s].L2 * Math.cos(shin), lg[s].L2 * Math.sin(shin)));
      F.y = lg[s].F0.y; // no chão
      feet[s] = F; knee[s] = K;
    }
    this.seat = { drop, feet, knee };
    return this.seat;
  }
  /**
   * Põe o tronco (do Body até a cabeça e as clavículas) e as pernas. A pelve gira em volta do centro dos quadris
   * (não da origem do osso Body), e as pernas voltam para os tornozelos por IK.
   */
  setTrunk(t) {
    const J = this.J, B = J.bones;
    const pel = { flex: t.lean, lat: t.side * 0.3, rot: t.pelvisYaw };
    // Body: rotação pela articulação 'pelvis' (pai = Root) e posição para o centro dos quadris ficar no lugar (+ shift)
    const jp = J.byId.pelvis;
    const qRoot = J.world(jp.parent, Q());
    const qBody = J.childWorld(jp, qRoot, pel, Q());
    const qBody0 = J.childWorld(jp, qRoot, {}, Q());
    // ponto do Body que fica fixo: o centro dos quadris; posição nova do Body = C + R·(Body0 − C) + shift
    const R = qBody.clone().multiply(qBody0.clone().invert());
    const p = this.bodyPos0.clone().sub(this.hipC0).applyQuaternion(R).add(this.hipC0).add(t.shift);
    if (this.seat) p.add(this.seat.drop);
    J.setWorld(B.Body, qBody);
    const parent = B.Body.parent; parent.updateMatrixWorld(true);
    B.Body.position.copy(parent.worldToLocal(J.root.localToWorld(p.clone())));
    B.Body.updateMatrixWorld(true);
    // coluna
    for (const [id, sh] of [['lumbar', 0], ['thoracic', 1], ['chest', 2]]) {
      const k = ['lumbar', 'thoracic', 'chest'][sh];
      J.write(id, { flex: t.bend * SPINE_SHARE.flex[k], rot: t.twist * SPINE_SHARE.rot[k], lat: t.side * 0.7 * SPINE_SHARE.lat[k] });
    }
    // pescoço e cabeça (o olhar reparte 40/60)
    J.write('neck', { flex: t.head.pitch * 0.4, rot: t.head.yaw * 0.4, lat: t.head.roll * 0.5 });
    J.write('head', { flex: t.head.pitch * 0.6, rot: t.head.yaw * 0.6, lat: t.head.roll * 0.5 });
    for (const s of ['L', 'R']) J.write(`clavicle${s}`, t.clav[s]);
    // pernas: em pé, o joelho aponta para a frente da pelve e os pés ficam onde estão; sentado, os pés ficam à
    // frente (os ossos Foot são filhos da raiz: é só pô-los lá) e as coxas ficam no assento (joelho para a frente)
    if (this.seat) {
      const rootB = B.Root;
      for (const s of ['L', 'R']) {
        const f = B[`Foot${s}`];
        f.position.copy(rootB.worldToLocal(J.root.localToWorld(this.seat.feet[s].clone()))); f.updateMatrixWorld(true);
        this.legs[s].apply(this.seat.feet[s], FWD);
      }
    } else {
      const fwd = FWD.clone().applyQuaternion(qBody);
      for (const s of ['L', 'R']) this.legs[s].apply(this.ankle[s], fwd);
    }
  }
  /** referência do giro do cotovelo: "para baixo" e "para a frente" do peito */
  armFrame() {
    const q = this.J.world(this.J.bones.Chest, Q()).multiply(this.J.zeroWorld(this.J.bones.Chest).clone().invert());
    return { down: DOWN.clone().applyQuaternion(q), fwd: FWD.clone().applyQuaternion(q) };
  }
  /** cápsulas do tronco no espaço de root, na pose atual */
  torsoCapsules() {
    const out = [];
    for (const c of this.capsules) {
      if (!/Hips|Abdomen|Torso|Chest|Neck|Head|Body/.test(c.bone.name)) continue;
      const a = this.J.root.worldToLocal(c.a.clone().applyMatrix4(c.bone.matrixWorld));
      const b = this.J.root.worldToLocal(c.b.clone().applyMatrix4(c.bone.matrixWorld));
      out.push({ a, b, r: c.r, name: c.name });
    }
    return out;
  }
  /**
   * Ritmo escapuloumeral (Inman 1944): acima de ~30° de elevação do braço, ~1/3 dela é da escápula; a clavícula
   * sobe junto. Alcançar para a frente / cruzando o corpo protrai a escápula. Devolve { elev, prot } da clavícula
   * para o punho em W.
   */
  clavicleFor(side, W) {
    const J = this.J, S = J.pos(J.bones[`UpperArm${side}`]), arm = this.arms[side];
    const toW = W.clone().sub(S), dist = toW.length(); toW.normalize();
    const frame = this.armFrame();
    const elevArm = Math.acos(clamp(toW.dot(frame.down), -1, 1));                 // 0 = braço para baixo
    const elev = SCAPULOHUMERAL.clavicleShare * SCAPULOHUMERAL.share * Math.max(0, elevArm - SCAPULOHUMERAL.onset);
    const fwd = toW.dot(frame.fwd) * dist, lat = V3().crossVectors(frame.down, frame.fwd);
    const across = -toW.dot(lat) * dist * (side === 'L' ? 1 : -1);               // > 0: cruzando para o outro lado
    const prot = 0.35 * Math.max(0, fwd / arm.reach - 0.55) + 0.5 * Math.max(0, across / arm.reach);
    return { elev: clamp(elev, -0.1, 0.5), prot: clamp(prot, -0.2, 0.4) };
  }
}
