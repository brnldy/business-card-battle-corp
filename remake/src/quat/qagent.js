// Agente: liga a animação pronta (Quaternius) a alvos do mundo do jeito que a Unreal faz (Animation Blueprint +
// Montage + IK + socket), sem coreografia por caso e sem pose de mão inventada (docs/PERSONAGENS.md §10).
//
// Por quadro, nesta ordem:
//   1. animação base no corpo todo (mixer: sentado, respirando)
//   2. camada por braço ("Layered Blend per Bone"): a mão e os dedos (ou o braço todo) tocam outro clipe por cima da
//      base, num tempo que o comportamento controla — é a montage: pegar = o trecho do clipe em que a mão abre e
//      fecha; soltar = o mesmo trecho de trás para a frente. A forma da mão e dos dedos é sempre a do animador.
//   3. efetor de cada mão (o ponto de pegada, ou o objeto que ela segura) segue um alvo por uma trajetória gerada na
//      hora (jerk mínimo, duração pela distância, arco, passa por cima da borda da mesa), com um peso que entra e sai
//      (a "curva de alpha" do IK). Sem alvo, o braço é o da animação.
//   4. tronco ajuda quando o alvo passa do alcance confortável; 5. cabeça olha para o ponto de atenção
//   6. IK de dois ossos leva o efetor ao alvo. O punho fica como o clipe pôs; o antebraço gira (pronação/supinação)
//      só o necessário para um eixo da mão ficar na direção pedida — na pegada, o eixo polegar–indicador de través à
//      carta — e o punho corrige o resto, até um limite. Um segundo eixo (opcional, com peso) diz o giro da mão em
//      torno do primeiro: com os dois, a mão tem uma orientação pedida, e o cotovelo vai para onde o punho fica
//      neutro com ela (atrás dos dedos), misturado com o cotovelo caído por gravidade; o punho faz o que sobra
//      (desvio, até um limite).
// Segurar = prender ("socket"): quem usa guarda, no instante em que a mão fecha, a pose do objeto em relação à mão
// (handPose) e daí em diante o objeto segue a mão. Aqui não há nada de cartas: só alvos, clipes e a mão.
import * as THREE from 'three';
import { clamp, worldP, worldQ, rotateWorld, twoBone, lookAt, springV } from './qik.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const D = Math.PI / 180;
const _q = Q(), _q2 = Q(), _m = new THREE.Matrix4();
export const minjerk = (u) => { const t = clamp(u, 0, 1); return t * t * t * (10 - 15 * t + 6 * t * t); };
const FINGER = /^(thumb|index|middle|ring|pinky)_0[1-4](_leaf)?_([lr])$/;

export class QAgent {
  /** body = makeQBody(...); opts.table = { top, edge, width } no espaço do personagem (m), opcional */
  constructor(body, { table = null } = {}) {
    this.body = body; this.bones = body.bones; this.root = body.root;
    this.table = table;
    this.time = 0;
    const B = this.bones;
    this.allBones = Object.values(B);
    this.arms = {};
    for (const s of ['l', 'r']) {
      const hand = B[`hand_${s}`];
      const fingers = this.allBones.filter((b) => { const m = FINGER.exec(b.name); return m && m[3] === s; });
      this.arms[s] = {
        s, side: s === 'l' ? 1 : -1, clav: B[`clavicle_${s}`], upper: B[`upperarm_${s}`], lower: B[`lowerarm_${s}`], hand, fingers,
        lenUp: B[`lowerarm_${s}`].position.length(), lenLo: hand.position.length(),
        layer: null,                 // { clip, t, w, wT, part, loop, anim }
        eff: V3(), aimL: null,       // efetor (ponto) e eixo a alinhar, no espaço do osso da mão
        goal: V3(), aim: V3(0, 1, 0), aimSigned: false, aimW: 0,
        rollL: null, roll: V3(0, 1, 0), rollOn: false, rollW: 0, rollMax: 1, elbow: 1, // segundo eixo e o quanto ele manda
        fwdL: V3().copy(B[`middle_01_${s}`].position).normalize(), // para onde os dedos apontam (espaço da mão)
        motor: null, hold: null, w: 0, wT: 0,
        fkEff: V3(),                 // onde o efetor está na pose da animação (sem IK), espaço do personagem
      };
    }
    // frente da cabeça (+Z do personagem) no espaço do osso, na pose de repouso
    const now = this.allBones.map((b) => b.quaternion.clone());
    for (const b of this.allBones) b.quaternion.copy(b.userData.bind);
    body.root.updateMatrixWorld(true);
    this.headFwd = V3(0, 0, 1).applyQuaternion(worldQ(this.root)).applyQuaternion(worldQ(B.Head).invert()).normalize();
    this.allBones.forEach((b, i) => b.quaternion.copy(now[i]));
    body.root.updateMatrixWorld(true);
    this.look = { idle: V3(0, 1.5, 2), at: null };
    this.trunk = { dq: [Q(), Q(), Q()] };
    this.spine = [B.spine_01, B.spine_02, B.spine_03];
    this.extra = { lean: 0, head: null }; // derrota, gesto do duelo
  }

  // ───────── espaço do personagem (m) ↔ mundo ─────────
  toW(p, out = V3()) { return out.copy(p).applyMatrix4(this.root.matrixWorld); }
  toR(p, out = V3()) { return out.copy(p).applyMatrix4(_m.copy(this.root.matrixWorld).invert()); }
  // premultiply: `out` pode ser o próprio `q` (handPose passa o mesmo objeto)
  qToW(q, out = Q()) { return out.copy(q).premultiply(worldQ(this.root, _q2)); }
  qToR(q, out = Q()) { return out.copy(q).premultiply(worldQ(this.root, _q2).invert()); }
  dirToW(d, out = V3()) { return out.copy(d).applyQuaternion(worldQ(this.root, _q2)).normalize(); }
  dirToR(d, out = V3()) { return out.copy(d).applyQuaternion(worldQ(this.root, _q2).invert()).normalize(); }
  get S() { return this.root.getWorldScale(V3()).x; }

  /** pose do osso da mão no espaço do personagem (posição em m, rotação): é a base de um "socket" */
  handPose(s, out = { p: V3(), q: Q() }) {
    const h = this.arms[s].hand;
    this.toR(worldP(h, out.p), out.p);
    this.qToR(worldQ(h, out.q), out.q);
    return out;
  }
  /** um ponto/direção no espaço da mão → espaço do personagem */
  handToR(s, pL, out = V3()) { return this.toR(V3().copy(pL).applyMatrix4(this.arms[s].hand.matrixWorld), out); }
  effNow(s, out = V3()) { return this.handToR(s, this.arms[s].eff, out); }
  aimNow(s, out = V3()) { const a = this.arms[s]; return a.aimL ? this.dirToR(V3().copy(a.aimL).transformDirection(a.hand.matrixWorld), out) : out.set(0, 1, 0); }
  rollNow(s, out = V3()) { const a = this.arms[s]; return a.rollL ? this.dirToR(V3().copy(a.rollL).transformDirection(a.hand.matrixWorld), out) : out.set(0, 1, 0); }

  // ───────── o que a animação oferece (medido no próprio clipe) ─────────
  /** ponta do polegar e do indicador no espaço da mão, com os dedos como o clipe põe no instante t */
  fingertips(s, clip, t) {
    const a = this.arms[s], pose = this.body.sample(clip, t);
    const keep = a.fingers.map((b) => b.quaternion.clone());
    for (const b of a.fingers) if (pose[b.name]) b.quaternion.copy(pose[b.name]);
    a.hand.updateMatrixWorld(true);
    const inv = a.hand.matrixWorld.clone().invert();
    const L = (n) => worldP(this.bones[n], V3()).applyMatrix4(inv);
    const th = L(`thumb_04_leaf_${s}`), ix = L(`index_04_leaf_${s}`), ix2 = L(`index_02_${s}`);
    a.fingers.forEach((b, i) => b.quaternion.copy(keep[i]));
    a.hand.updateMatrixWorld(true);
    return { th, ix, ix2, d: th.distanceTo(ix) };
  }
  /**
   * Eixo de pegada da mão (espaço do osso): atravessa a palma (normal do plano dedos × mínimo→indicador), no sentido
   * do polegar para os dedos naquela pose. Um objeto fino (carta, leque) fica de través a ele: polegar de um lado,
   * dedos do outro.
   */
  graspAxis(s, tips) {
    const B = this.bones;
    const fwd = V3().copy(B[`middle_01_${s}`].position).normalize();
    const lat = V3().subVectors(B[`index_01_${s}`].position, B[`pinky_01_${s}`].position).normalize();
    const n = V3().crossVectors(lat, fwd).normalize();
    return n.multiplyScalar(V3().subVectors(tips.ix, tips.th).dot(n) >= 0 ? 1 : -1);
  }
  /**
   * Lê num clipe de pegar (mão que abre e fecha) os instantes e a geometria da pegada, sem nada escrito à mão:
   *   tOpen = fim da maior abertura do polegar–indicador; tShut = o fechamento logo depois; tGrip = 70% do caminho
   *   (a mão firme sem virar punho); axis = eixo de pegada na pose de pegar; point = entre o polegar e o indicador.
   */
  learnGrab(s, clip) {
    const dur = this.body.clips[clip].duration, N = Math.round(dur * 60);
    const d = []; for (let i = 0; i <= N; i++) d.push(this.fingertips(s, clip, i / 60).d);
    const mx = Math.max(...d);
    let iOpen = 0; for (let i = 0; i <= N; i++) if (d[i] >= mx - 1e-3) iOpen = i; else if (iOpen) break;
    let iShut = iOpen; while (iShut < N && d[iShut + 1] < d[iShut] - 1e-5) iShut++;
    const tOpen = iOpen / 60, tShut = iShut / 60, tGrip = tOpen + 0.7 * (tShut - tOpen);
    const g = this.fingertips(s, clip, tGrip);
    return { clip, tOpen, tShut, tGrip, axis: this.graspAxis(s, g), point: g.th.clone().add(g.ix).multiplyScalar(0.5) };
  }
  /** geometria de segurar numa pose fixa (ex.: as mãos no volante do Driving): ponto entre polegar e indicador, eixo */
  learnHold(s, clip, t = 0) {
    const g = this.fingertips(s, clip, t);
    return { clip, t, axis: this.graspAxis(s, g), point: g.th.clone().add(g.ix2).multiplyScalar(0.5) };
  }

  // ───────── comportamento ─────────
  /** camada de clipe por cima da base, num braço: part 'hand' (mão e dedos) ou 'arm' (do ombro aos dedos) */
  setLayer(s, { clip, t = 0, w = null, part = 'hand', loop = false, speed = 1 }) {
    const a = this.arms[s];
    const prevW = a.layer && a.layer.clip === clip ? a.layer.w : (a.layer ? a.layer.w : 0);
    a.layer?.anim?.resolve?.();
    a.layer = { clip, t, w: w ?? prevW, wT: 1, part, loop, speed, anim: null, pose: a.layer?.pose ?? {} };
    return a.layer;
  }
  clearLayer(s) { const L = this.arms[s].layer; if (L) L.wT = 0; }
  /** toca a camada do instante atual até t1 no tempo do clipe (para trás se t1 < t); promessa no fim */
  playLayer(s, t1, speed = 1) {
    const L = this.arms[s].layer; if (!L) return Promise.resolve();
    L.anim?.resolve?.();
    return new Promise((resolve) => { L.anim = { from: L.t, to: t1, T: Math.abs(t1 - L.t) / Math.max(0.05, speed), el: 0, resolve }; });
  }
  /** segura a mão num alvo (função () => {p, aim?, signed?}) com mola, sem trajetória; null = solta (animação) */
  setHold(s, fn) { const a = this.arms[s]; a.hold = fn; if (!a.motor) a.wT = fn ? 1 : 0; }
  setIdleLook(p) { this.look.idle.copy(p); }
  lookAt(at) { this.look.at = at; }

  /**
   * Leva o efetor de uma mão até um alvo (função () => {p, aim?, signed?}, pode estar andando) por uma trajetória
   * gerada: jerk mínimo, duração pela distância, arco, desvio da borda da mesa. Depois de chegar, fica preso ao alvo
   * até a próxima ordem. opts: speed, dur, lift, look (olhar o alvo), lookLead (s), eff/aimL (troca o efetor ou o eixo
   * antes de sair: a trajetória começa de onde o novo efetor está), rollL (o segundo eixo; null = solta o giro aos
   * poucos), roll (peso máximo do segundo eixo, 0–1: é preferência, não obrigação), elbow (0–1: o quanto o segundo
   * eixo leva o cotovelo), onU(u) (progresso, para casar a camada). roll e elbow, se omitidos, ficam como estavam.
   * O alvo pode pedir aim (direção do eixo) e roll (do segundo).
   */
  reach(s, target, { speed = 1, dur = null, lift = null, look = true, lookLead = 0.12, eff = null, aimL, rollL, roll, elbow, onU = null } = {}) {
    const a = this.arms[s];
    if (eff) a.eff.copy(eff);
    // troca de eixo: a direção pedida passa a ser a que o novo eixo já tem (nada pula; o motor gira dali)
    if (aimL !== undefined) { a.aimL = aimL ? aimL.clone() : null; if (a.aimL) { this.aimNow(s, a.aim); a.aimSigned = true; } }
    if (rollL !== undefined) { a.rollOn = !!rollL; if (rollL) { a.rollL = rollL.clone(); this.rollNow(s, a.roll); } }
    if (roll !== undefined) a.rollMax = roll;
    if (elbow !== undefined) a.elbow = elbow;
    const p0 = this.effNow(s), g1 = target(), dist = p0.distanceTo(g1.p);
    const sp = Math.max(0.05, speed);
    const T = (dur ?? clamp(0.28 + 0.8 * dist, 0.3, 0.9)) / sp;
    if (look) this.lookAt(() => target().p);
    a.motor?.resolve?.();
    if (a.w < 0.01) a.goal.copy(p0);
    return new Promise((resolve) => {
      a.motor = { target, p0, via: this.via(p0, g1.p), aim0: this.aimNow(s), roll0: this.rollNow(s), t: look ? -lookLead / sp : 0, T, lift: lift ?? clamp(0.25 * dist, 0.01, 0.08), onU, resolve, done: false };
      a.wT = 1;
    });
  }
  /**
   * Volta o braço para a animação: o punho vai até onde a animação o põe e o IK sai. O efetor passa a ser o punho
   * (a mão pode girar de volta para a pose do clipe sem arrastar o braço).
   */
  async release(s, { speed = 1, onU = null, eff = V3(), aimL } = {}) {
    const a = this.arms[s];
    const go = this.reach(s, () => ({ p: a.fkEff }), { speed, look: false, onU, eff, aimL, rollL: null }), mine = a.motor;
    await go;
    if (a.motor !== mine) return; // outra ordem chegou no meio: ela manda agora
    a.motor = null;
    a.wT = 0;
  }
  /** ponto de passagem por cima da borda da mesa, se o caminho reto passaria por baixo dela */
  via(p0, p1) {
    const t = this.table; if (!t) return null;
    const e = t.edge;
    if ((p0.z - e) * (p1.z - e) >= 0) return null;
    const k = (e - p0.z) / (p1.z - p0.z), y = p0.y + (p1.y - p0.y) * k;
    if (y > t.top + 0.05) return null;
    return V3(p0.x + (p1.x - p0.x) * 0.5, t.top + 0.07, e - 0.01);
  }

  // ───────── quadro ─────────
  update(dt) {
    this.time += dt; this.dt = dt;
    const root = this.root;
    this.body.mixer.update(dt);
    // o mixer só escreve num osso quando o valor da animação mudou: onde ele não escreveu, o osso ainda tem o
    // resultado do quadro anterior (com camadas e IK) e volta à pose da animação antes das camadas
    for (const b of this.allBones) {
      const u = b.userData;
      if (u.out && b.quaternion.equals(u.out)) b.quaternion.copy(u.fk); else (u.fk ??= Q()).copy(b.quaternion);
    }
    root.updateMatrixWorld(true);
    for (const a of Object.values(this.arms)) this.applyLayer(a, dt);
    for (const a of Object.values(this.arms)) { this.effNow(a.s, a.fkEff); this.stepArm(a, dt); }
    this.solveTrunk(dt);
    this.solveLook(dt);
    for (const a of Object.values(this.arms)) this.solveArm(a);
    for (const b of this.allBones) (b.userData.out ??= Q()).copy(b.quaternion);
  }

  applyLayer(a, dt) {
    const L = a.layer; if (!L) return;
    L.w += (L.wT - L.w) * (1 - Math.exp(-dt * 12));
    const dur = this.body.clips[L.clip].duration;
    if (L.anim) {
      const m = L.anim; m.el += dt;
      const u = m.T > 0 ? clamp(m.el / m.T, 0, 1) : 1;
      L.t = m.from + (m.to - m.from) * u;
      if (u >= 1) { L.anim = null; m.resolve(); }
    } else if (L.loop) L.t = (L.t + dt * L.speed) % dur;
    if (L.wT === 0 && L.w < 0.002) { L.anim?.resolve?.(); a.layer = null; return; }
    const pose = this.body.sample(L.clip, L.t, L.pose);
    const set = L.part === 'arm' ? [a.clav, a.upper, a.lower, a.hand, ...a.fingers] : [a.hand, ...a.fingers];
    for (const b of set) { const q = pose[b.name]; if (q) b.quaternion.slerp(q, L.w); }
    a.clav.updateMatrixWorld(true);
  }

  stepArm(a, dt) {
    a.w += (a.wT - a.w) * (1 - Math.exp(-dt * 10));
    const m = a.motor;
    let aimTo = null, signed = false, rollTo = null;
    if (m) {
      m.t += dt;
      const g = m.target();
      const u = clamp(m.t / m.T, 0, 1), s = minjerk(u);
      if (m.t <= 0) a.goal.copy(m.p0);
      else if (m.via) { // Bézier quadrática que passa pelo ponto de passagem no meio
        const c = V3().copy(m.via).multiplyScalar(2).addScaledVector(m.p0, -0.5).addScaledVector(g.p, -0.5);
        a.goal.copy(m.p0).multiplyScalar((1 - s) ** 2).addScaledVector(c, 2 * s * (1 - s)).addScaledVector(g.p, s * s);
      } else a.goal.lerpVectors(m.p0, g.p, s);
      if (!m.via) a.goal.y += m.lift * Math.sin(Math.PI * u);
      if (!m.done) m.onU?.(u); // depois de chegar, o motor só segura o alvo: não mexe mais na camada
      // curva de alpha do IK: entra pela própria trajetória e chega a 1 na metade (o efetor alcança o alvo de fato)
      if (a.wT === 1) a.w = Math.max(a.w, minjerk(u / 0.5));
      // o eixo vai da direção em que estava até a pedida, chegando um pouco antes da mão
      if (g.aim) {
        const want = V3().copy(g.aim).normalize(); if (!g.signed && want.dot(m.aim0) < 0) want.negate();
        aimTo = V3().copy(m.aim0).applyQuaternion(Q().slerpQuaternions(Q(), Q().setFromUnitVectors(m.aim0, want), minjerk(u / 0.8)));
        signed = true;
      }
      if (g.roll) rollTo = V3().copy(m.roll0).applyQuaternion(Q().slerpQuaternions(Q(), Q().setFromUnitVectors(m.roll0, V3().copy(g.roll).normalize()), minjerk(u / 0.8)));
      if (u >= 1 && !m.done) { m.done = true; const r = m.resolve; m.resolve = null; r?.(); }
      if (m.done) a.goal.copy(g.p);
    } else if (a.hold) {
      const g = a.hold();
      a.holdSt ??= { x: g.p.clone() };
      springV(a.holdSt, g.p, 9, dt);
      a.goal.copy(a.holdSt.x);
      if (g.aim) { aimTo = V3().copy(g.aim); signed = !!g.signed; }
      if (g.roll) rollTo = V3().copy(g.roll).normalize();
      a.wT = 1;
    }
    if (!m && !a.hold) a.goal.copy(a.fkEff); // soltou: o alvo acompanha a animação enquanto o peso do IK sai
    if (m || !a.hold) { a.holdSt ??= { x: V3() }; a.holdSt.x.copy(a.goal); a.holdSt.v?.set(0, 0, 0); }
    // eixo: peso entra e sai suave
    if (aimTo && a.aimL) { a.aim.copy(aimTo); a.aimSigned = signed; a.aimW += (1 - a.aimW) * (1 - Math.exp(-dt * 12)); }
    else a.aimW += (0 - a.aimW) * (1 - Math.exp(-dt * 8));
    if (rollTo && a.rollL && a.rollOn) { a.roll.copy(rollTo); a.rollW += (a.rollMax - a.rollW) * (1 - Math.exp(-dt * 12)); }
    else { a.rollW += (0 - a.rollW) * (1 - Math.exp(-dt * 8)); if (!a.rollOn && a.rollW < 0.002) a.rollL = null; }
    // mesa: o efetor não entra no tampo
    const t = this.table;
    if (t && a.goal.z > t.edge - 0.02 && Math.abs(a.goal.x) < t.width / 2) a.goal.y = Math.max(a.goal.y, t.top + 0.012);
  }

  solveTrunk(dt) {
    // deslocamento desejado de cada ombro (até o alcance confortável), pesado pelo IK
    const want = [];
    for (const a of Object.values(this.arms)) {
      if (a.w < 0.01) continue;
      const S = worldP(a.upper, V3()), G = this.toW(a.goal, V3());
      const L = (a.lenUp + a.lenLo) * this.S * 1.1, d = S.distanceTo(G), comfy = 0.65 * L;
      if (d > comfy) want.push({ a, to: V3().subVectors(G, S).normalize().multiplyScalar((d - comfy) * a.w).add(S) });
    }
    const shares = [0.3, 0.35, 0.35], maxA = [18 * D, 24 * D, 24 * D], id = Q();
    for (let j = 0; j < 3; j++) {
      const b = this.spine[j], P = worldP(b, V3()), dq = Q();
      if (want.length) {
        let n = 0;
        for (const { a, to } of want) {
          const S = worldP(a.upper, V3());
          const r = Q().setFromUnitVectors(V3().subVectors(S, P).normalize(), V3().subVectors(to, P).normalize());
          n++; dq.slerp(r, 1 / n);
        }
        const ang = 2 * Math.acos(clamp(Math.abs(dq.w), 0, 1));
        dq.slerpQuaternions(id, dq, Math.min(Math.min(1, shares[j] * 2.4), ang > 1e-6 ? maxA[j] / ang : 1));
      }
      const pw = worldQ(b.parent, Q()), loc = Q().copy(pw).invert().multiply(dq).multiply(pw);
      this.trunk.dq[j].slerp(loc, 1 - Math.exp(-dt * 12));
      let extra = id;
      if (this.extra.lean) { const ax = V3(1, 0, 0).applyQuaternion(worldQ(this.root, Q())); extra = Q().setFromAxisAngle(ax, this.extra.lean / 3); extra = Q().copy(pw).invert().multiply(extra).multiply(pw); }
      b.quaternion.premultiply(this.trunk.dq[j]).premultiply(extra);
      b.updateMatrixWorld(true);
    }
  }

  solveLook(dt) {
    const L = this.look, at = L.at;
    const tgt = at ? (typeof at === 'function' ? at() : at) : L.idle;
    L.st ??= { x: V3().copy(tgt) };
    springV(L.st, tgt, 11, dt);
    const B = this.bones;
    lookAt([{ bone: B.neck_01, share: 0.45 }, { bone: B.Head, share: 0.55 }], B.Head, this.headFwd, this.toW(L.st.x, V3()), { yaw: 1.0, up: 0.5, down: 0.75 });
    const e = this.extra.head;
    if (e) { const rq = worldQ(this.root, Q()); rotateWorld(B.Head, Q().setFromEuler(e).premultiply(rq).multiply(rq.invert())); }
  }

  /** direção do polo (espaço do personagem): o cotovelo cai por gravidade, um pouco para fora e para trás */
  poleR(a) { return V3(0.45 * a.side, -1, -0.25); }

  solveArm(a) {
    if (a.w < 0.002) { a.twist = 0; a.swivel = 0; return; }
    const anim = [a.clav, a.upper, a.lower, a.hand].map((b) => b.quaternion.clone());
    const G = this.toW(a.goal, V3());
    // ombro: a clavícula acompanha um pouco quando o alvo está longe
    const S0 = worldP(a.upper, V3());
    const reach = S0.distanceTo(G) / ((a.lenUp + a.lenLo) * this.S);
    if (reach > 0.7) {
      const C = worldP(a.clav, V3()), k = clamp((reach - 0.7) / 0.3, 0, 1) * 0.3;
      rotateWorld(a.clav, Q().slerpQuaternions(Q(), Q().setFromUnitVectors(V3().subVectors(S0, C).normalize(), V3().subVectors(G, C).normalize()), k));
    }
    const pole = this.elbowPole(a, G);
    // giro do antebraço: no máximo 110° para cada lado e a ~12 rad/s (pronação e supinação têm velocidade)
    const last = a.twist ?? 0, step = 12 * Math.max(this.dt ?? 1 / 60, 1 / 240);
    const tw = { sum: 0, wrist: 0, dev: 0, dir: null, rdir: null, first: true, lo: Math.max(-110 * D, last - step), hi: Math.min(110 * D, last + step) };
    for (let it = 0; it < 3; it++) {
      // o punho vai para onde põe o efetor no alvo (com a mão na rotação que ela tem agora)
      const E = V3().copy(a.eff).applyMatrix4(a.hand.matrixWorld);
      const W = worldP(a.hand, V3()).add(G).sub(E);
      const El = twoBone(a.upper, a.lower, a.hand, W, pole);
      const t = this.table;
      if (t) { // cotovelo dentro da mesa: gira em torno da linha ombro–punho até sair
        const Er = this.toR(El, V3());
        if (Er.z > t.edge - 0.03 && Er.y < t.top + 0.05) {
          pole.applyAxisAngle(V3().subVectors(W, worldP(a.upper, V3())).normalize(), 0.5 * a.side);
          twoBone(a.upper, a.lower, a.hand, W, pole);
        }
      }
      if (a.aimL && a.aimW > 0.001) this.alignAim(a, tw);
    }
    a.twist = tw.sum;
    // o alinhamento mexe o efetor (ele fica longe do eixo do antebraço): uma última passada só de posição
    // (cada passada gira um pouco a mão, e o efetor está longe do punho: repete até o erro ficar abaixo de 2 mm)
    for (let it = 0; it < 8; it++) {
      const E = V3().copy(a.eff).applyMatrix4(a.hand.matrixWorld);
      if (it > 0 && E.distanceTo(G) < 0.002 * this.S) break;
      twoBone(a.upper, a.lower, a.hand, worldP(a.hand, V3()).add(G).sub(E), pole);
    }
    if (a.w < 0.999) {
      [a.clav, a.upper, a.lower, a.hand].forEach((b, i) => { const q = b.quaternion.clone(); b.quaternion.copy(anim[i]).slerp(q, a.w); });
      a.clav.updateMatrixWorld(true);
    }
  }

  /**
   * Polo do cotovelo (mundo). O cotovelo gira em torno da linha ombro–punho procurando o punho neutro: o antebraço
   * no ângulo com o eixo pedido que a mão do clipe já tem com ele (aí só girar o antebraço alinha o eixo, sem dobrar
   * o punho) e, com o segundo eixo, o mesmo para a direção dos dedos. Entre
   * os giros que servem, prefere o caído por gravidade (poleR); nunca sobe acima do ombro nem entra no tampo. O giro
   * tem velocidade limitada (cotovelo não pula).
   */
  elbowPole(a, G) {
    const S = this.S, Sh = worldP(a.upper, V3()), rq = worldQ(this.root, Q());
    const grav = V3().copy(this.poleR(a)).applyQuaternion(rq).normalize();
    const wA = a.aimL ? a.aimW : 0, kR = a.aimL && a.rollL ? Math.min(a.aimW, a.rollW) * a.elbow : 0;
    const Rt = kR > 0.001 ? this.handTarget(a) : null;
    const E0 = V3().copy(a.eff).applyMatrix4(a.hand.matrixWorld);
    const W = Rt ? V3().copy(a.eff).applyQuaternion(Rt).multiplyScalar(-S).add(G) : worldP(a.hand, V3()).add(G).sub(E0);
    const n = V3().subVectors(W, Sh); const d = n.length(); n.normalize();
    const gp = V3().copy(grav).addScaledVector(n, -grav.dot(n));
    if (gp.lengthSq() < 1e-6) return grav;
    gp.normalize();
    let want = 0;
    if (wA > 0.001 || kR > 0.001) {
      // ângulos que a mão do clipe tem com o antebraço (a mão ainda está como o clipe pôs: o IK vem depois)
      const fc = V3().subVectors(worldP(a.hand, V3()), worldP(a.lower, V3())).normalize();
      const cA0 = fc.dot(V3().copy(a.aimL).transformDirection(a.hand.matrixWorld));
      const cF0 = fc.dot(V3().copy(a.fwdL).transformDirection(a.hand.matrixWorld));
      const A = this.dirToW(a.aim, V3());
      if (!a.aimSigned && V3().copy(a.aimL).transformDirection(a.hand.matrixWorld).dot(A) < 0) A.negate();
      const F = Rt ? V3().copy(a.fwdL).applyQuaternion(Rt) : null;
      const lu = a.lenUp * S, lo = a.lenLo * S, dd = clamp(d, Math.abs(lu - lo) + 1e-4, (lu + lo) * 0.999);
      const cA = clamp((lu * lu + dd * dd - lo * lo) / (2 * lu * dd), -1, 1), sA = Math.sqrt(1 - cA * cA);
      const shY = this.toR(Sh, V3()).y, t = this.table, E = V3(), Er = V3(), f = V3();
      let best = Infinity;
      for (let i = -20; i <= 20; i++) {
        const ph = i * 5 * D;
        E.copy(Sh).addScaledVector(n, lu * cA).addScaledVector(V3().copy(gp).applyAxisAngle(n, ph), lu * sA);
        this.toR(E, Er);
        if (Er.y > shY - 0.04) continue;                                            // acima do ombro
        if (t && Er.z > t.edge - 0.03 && Er.y < t.top + 0.05) continue;             // dentro do tampo
        f.subVectors(W, E).normalize();
        const c = wA * Math.abs(f.dot(A) - cA0) + (F ? kR * Math.abs(f.dot(F) - cF0) * 0.5 : 0) + 0.15 * (ph * ph);
        if (c < best) { best = c; want = ph; }
      }
    }
    // velocidade limitada (5 rad/s) e suave
    const dt = Math.max(this.dt ?? 1 / 60, 1 / 240), cur = a.swivel ?? 0;
    let dw = want - cur; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
    a.swivel = cur + clamp(dw * (1 - Math.exp(-dt * 10)), -5 * dt, 5 * dt);
    return gp.applyAxisAngle(n, a.swivel);
  }

  /** rotação (no mundo) que a mão teria com o eixo e o segundo eixo nas direções pedidas (sem peso), ou null */
  handTarget(a) {
    const A = this.dirToW(a.aim, V3());
    const ax = V3().copy(a.aimL).transformDirection(a.hand.matrixWorld);
    if (!a.aimSigned && ax.dot(A) < 0) A.negate();
    const B = this.dirToW(a.roll, V3()).addScaledVector(A, -this.dirToW(a.roll, V3()).dot(A));
    const b1 = V3().copy(a.rollL).addScaledVector(a.aimL, -a.rollL.dot(a.aimL));
    if (B.lengthSq() < 1e-4 || b1.lengthSq() < 1e-4) return null;
    B.normalize(); b1.normalize();
    const m1 = new THREE.Matrix4().makeBasis(V3().copy(a.aimL).normalize(), b1, V3().crossVectors(a.aimL, b1).normalize());
    const m2 = new THREE.Matrix4().makeBasis(A, B, V3().crossVectors(A, B));
    return Q().setFromRotationMatrix(m2.multiply(m1.transpose()));
  }

  /**
   * Gira o eixo aimL da mão para a direção pedida: primeiro o antebraço em torno do próprio eixo (pronação e
   * supinação, até 110° no total do quadro), depois o punho no que faltar (até 35° no total). O resto da rotação da
   * mão é o do clipe. A direção (com o peso aimW) é fixada na primeira passada do quadro; as outras só corrigem o
   * que o IK mexeu.
   */
  alignAim(a, tw) {
    const f = V3().subVectors(worldP(a.hand, V3()), worldP(a.lower, V3())).normalize();
    let ax = V3().copy(a.aimL).transformDirection(a.hand.matrixWorld);
    if (!tw.dir) {
      const want = this.dirToW(a.aim, V3());
      if (!a.aimSigned && ax.dot(want) < 0) want.negate();
      tw.dir = V3().copy(ax).applyQuaternion(Q().slerpQuaternions(Q(), Q().setFromUnitVectors(ax, want), a.aimW));
    }
    const want = tw.dir;
    const pa = V3().copy(ax).addScaledVector(f, -ax.dot(f)), pw = V3().copy(want).addScaledVector(f, -want.dot(f));
    if (pa.lengthSq() > 1e-6 && pw.lengthSq() > 1e-6) {
      let phi = Math.atan2(V3().crossVectors(pa, pw).dot(f), pa.dot(pw));
      // perto de meia volta o atan2 troca de lado: na primeira passada, fica do lado do giro do quadro anterior
      if (tw.first) { const last = a.twist ?? 0; if (Math.abs(phi - last) > Math.PI) phi += phi < last ? 2 * Math.PI : -2 * Math.PI; tw.first = false; }
      // eixo pedido quase ao longo do antebraço: girar o antebraço não ajuda (e o ângulo fica instável); o punho faz
      phi *= clamp(pw.length() / 0.35, 0, 1);
      const sum = clamp(tw.sum + phi, tw.lo, tw.hi);
      rotateWorld(a.lower, _q.setFromAxisAngle(f, sum - tw.sum));
      tw.sum = sum;
    }
    ax = V3().copy(a.aimL).transformDirection(a.hand.matrixWorld);
    const r = Q().setFromUnitVectors(ax, want), ang = 2 * Math.acos(clamp(Math.abs(r.w), 0, 1));
    const room = Math.max(0, 35 * D - tw.wrist);
    if (ang > 1e-4 && room > 0) { const k = Math.min(1, room / ang); rotateWorld(a.hand, r.slerp(Q(), 1 - k)); tw.wrist += ang * k; }
    // segundo eixo: a mão gira em torno do eixo de pegada (desvio do punho), até 30° no total do quadro
    if (a.rollL && a.rollW > 0.001) {
      ax = V3().copy(a.aimL).transformDirection(a.hand.matrixWorld).normalize();
      const rl = V3().copy(a.rollL).transformDirection(a.hand.matrixWorld);
      if (!tw.rdir) {
        const w = this.dirToW(a.roll, V3());
        tw.rdir = V3().copy(rl).applyQuaternion(Q().slerpQuaternions(Q(), Q().setFromUnitVectors(rl, w), a.rollW));
      }
      const pr = rl.addScaledVector(ax, -rl.dot(ax)), pt = V3().copy(tw.rdir).addScaledVector(ax, -tw.rdir.dot(ax));
      if (pr.lengthSq() > 1e-6 && pt.lengthSq() > 1e-6) {
        const psi = Math.atan2(V3().crossVectors(pr, pt).dot(ax), pr.dot(pt));
        const dev = clamp(tw.dev + psi, -30 * D, 30 * D);
        rotateWorld(a.hand, _q.setFromAxisAngle(ax, dev - tw.dev));
        tw.dev = dev;
      }
    }
  }
}
