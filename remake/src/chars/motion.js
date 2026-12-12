// Movimento: planejamento e execução das tarefas (pegar, levar e pousar cartas; alcançar; ficar à toa).
//
// Como uma pessoa faz (e como este módulo faz):
//  - Caminho da mão quase reto, com perfil de velocidade em sino: mínimo solavanco (Flash & Hogan 1985). Para não
//    raspar na mesa, a altura sobe e desce por cima (a mão chega na casa vindo de cima: a parte horizontal termina
//    antes da vertical) e o pouso desacelera mais (fase de desaceleração longa nos movimentos de precisão;
//    Marteniuk et al. 1987).
//  - A mão já gira no caminho: a orientação termina antes da posição (Desmurget et al. 1996).
//  - A abertura dos dedos chega ao máximo em ~60–70% do alcance e fecha no objeto (Jeannerod 1984).
//  - O olhar chega antes da mão e só sai quando a pegada/pouso terminou (Johansson et al. 2001; Land & Hayhoe).
//  - O tronco entra quando o alvo passa do alcance confortável do braço (~80% do comprimento) ou cruza o corpo: ele
//    começa junto/antes da mão e termina depois (Kaminski, Bock & Gentile 1995; Rossi et al. 2002). Aqui o tronco é
//    otimizado nos quadros-chave (o corpo inteiro mais confortável que alcança o alvo) e interpolado entre eles.
//  - A pegada da carta é escolhida pelo conforto da postura FINAL (efeito "end-state comfort", Rosenbaum et al.
//    1990): a mão aceita girar um pouco mais ao pegar para pousar a carta sem torcer o punho — é isso que resolve a
//    carta levada para a casa do outro lado do corpo.
import * as THREE from 'three';
import { trunkZero, SPINE_SHARE as SH } from './ik.js';
import { comfort } from './joints.js';
import { SHAPES, shapeCopy, shapeLerp } from './hand.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** mínimo solavanco: posição normalizada de 0 a 1 */
export const mj = (s) => (s <= 0 ? 0 : s >= 1 ? 1 : Math.min(1, s * s * s * (10 + s * (-15 + 6 * s)))); // (o arredondamento passaria de 1 perto do fim)
const seg = (s, a, b) => clamp((s - a) / (b - a), 0, 1);
const SIDES = ['L', 'R'];

// ── tronco: cópia, interpolação, custo ──
export function trunkCopy(t, o = trunkZero()) {
  o.lean = t.lean; o.bend = t.bend; o.twist = t.twist; o.side = t.side; o.pelvisYaw = t.pelvisYaw; o.shift.copy(t.shift);
  for (const s of SIDES) { o.clav[s].elev = t.clav[s].elev; o.clav[s].prot = t.clav[s].prot; }
  o.head.yaw = t.head.yaw; o.head.pitch = t.head.pitch; o.head.roll = t.head.roll;
  return o;
}
export function trunkLerp(a, b, u, o = trunkZero()) {
  const L = (x, y) => x + (y - x) * u;
  o.lean = L(a.lean, b.lean); o.bend = L(a.bend, b.bend); o.twist = L(a.twist, b.twist); o.side = L(a.side, b.side); o.pelvisYaw = L(a.pelvisYaw, b.pelvisYaw);
  o.shift.lerpVectors(a.shift, b.shift, u);
  for (const s of SIDES) { o.clav[s].elev = L(a.clav[s].elev, b.clav[s].elev); o.clav[s].prot = L(a.clav[s].prot, b.clav[s].prot); }
  o.head.yaw = L(a.head.yaw, b.head.yaw); o.head.pitch = L(a.head.pitch, b.head.pitch); o.head.roll = L(a.head.roll, b.head.roll);
  return o;
}
/** quanto do giro do tronco fica na coluna (o resto é a pelve girando): em pé a pelve gira com os pés; sentado ela
 * está presa no assento e quase todo o giro é da coluna torácica */
const TWIST_SPINE = { standing: 0.65, seated: 0.85 };
/** sinergias do tronco → parâmetros: a pelve acompanha parte do giro e, em pé, recua quando o tronco se inclina */
function synergy(x, base = trunkZero(), seated = false) {
  const t = trunkCopy(base);
  [t.lean, t.bend, t.twist, t.side] = x;
  const k = seated ? TWIST_SPINE.seated : TWIST_SPINE.standing;
  t.pelvisYaw = (1 - k) * t.twist;
  t.twist *= k;
  // equilíbrio em pé: o quadril recua quando o tronco vai para a frente (o centro de massa fica sobre os pés);
  // sentado o peso está no assento e a pelve só rola sobre os ísquios (gira em volta dos quadris, sem recuar)
  if (seated) t.shift.set(-0.012 * t.side, 0, 0);
  else t.shift.set(-0.02 * t.side, -0.01 * Math.max(0, t.lean) * 0.5, -0.12 * Math.sin(Math.max(0, t.lean)) - 0.05 * Math.sin(Math.max(0, t.bend)));
  return t;
}
/**
 * Esforço de manter o tronco fora do prumo: o peso da parte de cima do corpo faz torque nos quadris e na lombar
 * proporcional a sen(inclinação) — a pessoa só se inclina quando o braço sozinho não chega bem. Inclinar de lado e
 * torcer também custam (músculos do tronco), menos que dobrar o punho.
 */
export const TRUNK_EFFORT = { lean: 5, side: 3, twist: 0.8 };
function trunkEffort(x) {
  const [lean, bend, twist, side] = x;
  return TRUNK_EFFORT.lean * Math.sin(Math.max(0, lean + 0.6 * bend)) ** 2 + TRUNK_EFFORT.side * side * side + TRUNK_EFFORT.twist * twist * twist;
}

/**
 * Executor de movimentos de um personagem. ch = { J, rig (ik.Body), hands {L,R} (hand.Hand), H, stance }
 */
export class Performer {
  constructor(ch) {
    this.ch = ch;
    this.time = 0;
    this.trunk = trunkZero();
    this.idleT = 0;
    // efetores: o que cada mão está fazendo agora
    this.eff = {};
    for (const s of SIDES) this.eff[s] = { mode: 'rest', p: V3(), q: Q(), phi: 0.35, shape: shapeCopy(SHAPES.relax), held: null, err: 0 };
    this.gaze = { p: V3(0, 1.0, 0.7), w: 1 };
    this.moves = [];      // fila de movimentos (cada um: { dur, start(), frame(s), end() })
    this.cur = null;
    this.trail = { L: [], R: [] };
    this.cards = [];      // cartas (Object3D) que o personagem controla
  }

  // ─────────── quadro-chave: o tronco mais confortável para os alvos das mãos ───────────
  /**
   * Resolve o corpo inteiro para os alvos das mãos (pinça ou punho, espaço de root). Otimiza as sinergias do tronco
   * (busca por padrões, parte do tronco anterior) e devolve { trunk, sol: {L, R}, cost }.
   * targets[s] = { grip: {p, q}, oriWeight } | { wrist: {p, q} } | null (a mão fica onde o tronco a levar)
   */
  solveKey(targets, prevTrunk, { moveCost = 0.7 } = {}) {
    const ch = this.ch, rig = ch.rig;
    const bounds = [[-0.1, 0.6], [-0.05, 0.45], [-0.6, 0.6], [-0.25, 0.25]];
    const seated = this.seated;
    const x0 = [prevTrunk.lean, prevTrunk.bend, prevTrunk.twist / (seated ? TWIST_SPINE.seated : TWIST_SPINE.standing) || 0, prevTrunk.side];
    let best = null;
    const evalX = (x) => {
      const t = synergy(x, prevTrunk, seated);
      const r = this.poseFor(t, targets, { mode: 'global', samples: 24, apply: false });
      // conforto do tronco (anatomy.js): pelve + coluna nas parcelas da sinergia
      const J = ch.J;
      let c = r.cost;
      c += 3 * comfort(J.byId.pelvis, { flex: t.lean, lat: t.side * 0.3, rot: t.pelvisYaw });
      for (const k of ['lumbar', 'thoracic', 'chest']) c += 2 * comfort(J.byId[k], { flex: t.bend * SH.flex[k], rot: t.twist * SH.rot[k], lat: t.side * 0.7 * SH.lat[k] });
      c += trunkEffort(x);
      // mexer o tronco custa (só o necessário)
      for (let i = 0; i < 4; i++) c += moveCost * (x[i] - x0[i]) ** 2;
      if (!best || c < best.cost) best = { cost: c, x: x.slice(), t, sol: r.sol };
      return c;
    };
    let x = x0.slice(), fx = evalX(x), step = 0.16;
    while (step > 0.012) {
      let improved = false;
      for (let i = 0; i < 4; i++) for (const sg of [1, -1]) {
        const y = x.slice(); y[i] = clamp(y[i] + sg * step, ...bounds[i]);
        if (y[i] === x[i]) continue;
        const fy = evalX(y); if (fy < fx) { x = y; fx = fy; improved = true; }
      }
      if (!improved) step *= 0.5;
    }
    if (globalThis.__CHAR_DEBUG__) {
      const f = (v) => (v / D).toFixed(0), a = (o) => Object.entries(o).map(([k, v]) => `${k}${f(v)}`).join(',');
      console.warn('chave', 'x', best.x.map(f).join('/'), 'custo', best.cost.toFixed(3), ...Object.entries(best.sol).map(([s, r]) => `${s}: c${r.cost.toFixed(2)} err${f(r.err)} over${r.over.toFixed(2)} pen${r.pen.toFixed(2)} φ${f(r.phi)} sh[${a(r.ang.shoulder)}] el${f(r.ang.elbow.flex)} wr[${a(r.ang.wrist)}]`));
    }
    return best;
  }

  /**
   * Põe o tronco `t` e resolve os braços para os alvos. mode: 'global' (sem memória) ou 'local' (perto do φ atual).
   * Com apply = false, só mede (mas deixa o tronco posto).
   */
  poseFor(t, targets, { mode = 'local', samples = 36, apply = true } = {}) {
    const ch = this.ch, J = ch.J, rig = ch.rig;
    const tt = trunkCopy(t);
    rig.setTrunk(tt);
    // alvos presos ao peito (o leque) vão junto com o tronco: resolve agora, com o tronco posto
    const wr = {};
    for (const s of SIDES) {
      const tg = targets[s]; if (!tg) continue;
      wr[s] = tg.wrist ?? (() => { const g = this.gripOf(tg); return ch.hands[s].wristFor(g.p, g.q); })();
    }
    // clavículas pelo ritmo escapuloumeral, a partir de onde cada punho vai
    for (const s of SIDES) if (wr[s]) { const c = rig.clavicleFor(s, wr[s].p); tt.clav[s].elev += c.elev; tt.clav[s].prot += c.prot; }
    rig.setTrunk(tt);
    const frame = rig.armFrame(), torso = rig.torsoCapsules(), table = ch.stance.table;
    let cost = 0; const sol = {};
    for (const s of SIDES) {
      const tg = targets[s]; if (!tg) continue;
      const arm = rig.arms[s];
      const ctx = {
        S: J.pos(arm.sh.bone), W: wr[s].p.clone(), qClav: J.world(arm.clav.bone), qHand: wr[s].q, oriWeight: tg.oriWeight ?? 1,
        frame, obst: { torso, table }, phiHint: mode === 'local' ? this.eff[s].phi : undefined, phiWeight: tg.phiWeight ?? 1,
      };
      let r;
      if (tg.joint) {
        // interpolação nas juntas: a pinça (ou o punho) segue o caminho, o giro do cotovelo e o punho vêm de
        // tg.joint e a mão fica para onde eles a levam (a orientação sai da postura, não o contrário)
        ctx.qHand = null; ctx.wristDefault = tg.joint.wrist; ctx.phiHint = undefined;
        if (tg.grip) {
          const hand = ch.hands[s], gp = tg.frame === 'chest' ? this.gripOf(tg).p : tg.grip.p;
          let q = tg.grip.q;
          for (let it = 0; it < 3; it++) {
            ctx.W = hand.wristFor(gp, q).p;
            r = arm.evalPhi(ctx, tg.joint.phi);
            q = r.qHand.clone().multiply(hand.grip.q);
          }
        } else r = arm.evalPhi(ctx, tg.joint.phi);
      } else {
        // quadro a quadro (local) o giro do cotovelo só anda um pouco e paga por andar: o cotovelo desliza, não salta
        if (mode === 'local') ctx.phiWeight = (tg.phiWeight ?? 1) * 3;
        r = arm.solve(ctx, { mode, samples, window: 0.16 });
      }
      // a pinça cai certa mesmo com a mão cortada na amplitude: refaz o punho com a orientação que deu
      // (r.qHand é a orientação do osso da mão; a da pinça é r.qHand · grip.q)
      if (tg.grip && !tg.joint && r.err > 0.5 * D) {
        const hand = ch.hands[s], gp = tg.frame === 'chest' ? this.gripOf(tg).p : tg.grip.p;
        const w2 = hand.wristFor(gp, r.qHand.clone().multiply(hand.grip.q));
        ctx.W = w2.p; ctx.phiHint = r.phi; ctx.phiWeight = 2;
        r = arm.solve(ctx, { mode: 'local', window: 0.2 });
      }
      // alvo fora do alcance custa
      const miss = Math.max(0, ctx.S.distanceTo(ctx.W) - arm.reach * 0.97);
      r.cost += 400 * miss * miss + 30 * Math.max(0, ctx.S.distanceTo(ctx.W) / arm.reach - 0.9) ** 2;
      sol[s] = r; cost += r.cost * (tg.weight ?? 1);
      if (apply) arm.apply(r);
    }
    return { cost, sol, trunk: tt };
  }

  // ─────────── fila ───────────
  push(move) { this.moves.push(move); return move; }
  /**
   * tarefa que corre em paralelo à fila (não mexe no corpo): a carta que voa sozinha até a casa enquanto a mão
   * volta. { dur, frame(s), end() }; o tempo é o do relógio (não espera a fila).
   */
  spawn(task) { (this.fx ??= []).push(Object.assign(task, { t: 0 })); return task; }
  clear() { this.moves.length = 0; this.cur = null; }
  get busy() { return !!this.cur || this.moves.length > 0 || !!this.fx?.length; }

  /** um quadro: avança o movimento atual (ou o ocioso), põe o corpo e as mãos */
  update(dt) {
    this.time += dt; this.idleT += dt;
    if (!this.cur && this.moves.length) {
      // um movimento interpolado nas juntas acabou: o próximo parte da pose que a mão tem de fato
      for (const s of SIDES) {
        const e = this.eff[s]; if (!e.joint) continue;
        e.joint = null;
        if (e.mode === 'grip') this.ch.hands[s].gripNow(e);
        else if (e.mode === 'wrist') { this.ch.J.pos(this.ch.hands[s].wrist, e.p); this.ch.J.world(this.ch.hands[s].wrist, e.q); }
      }
      this.cur = this.moves.shift(); this.cur.t = 0; this.cur.start?.(this);
    }
    // trocas suaves do descanso (restBlend): o relógio delas anda à parte da fila de movimentos
    for (const sd of SIDES) {
      const x = this.xf?.[sd]; if (!x) continue;
      x.t += dt;
      if (x.S1) this.eff[sd].shape = shapeLerp(x.S0, x.S1, mj(clamp(x.t / x.dur, 0, 1)));
      if (x.t >= x.dur) this.xf[sd] = null;
    }
    let s = 1;
    if (this.cur) {
      this.cur.t += dt; s = clamp(this.cur.t / this.cur.dur, 0, 1);
      // um movimento com `until` (segurar até um sinal de fora) só acaba quando o sinal vem
      if (this.cur.until && !this.cur.until()) s = Math.min(s, 0.999);
      this.cur.frame?.(this, s);
    }
    this.render();
    if (this.cur && s >= 1) { const m = this.cur; this.cur = null; m.end?.(this); }
    if (this.fx?.length) {
      for (const f of this.fx.slice()) {
        f.t += dt; const u = clamp(f.t / Math.max(1e-3, f.dur), 0, 1);
        f.frame?.(u);
        if (u >= 1) { this.fx.splice(this.fx.indexOf(f), 1); f.end?.(); }
      }
    }
  }

  /** escreve a pose do quadro: tronco (com respiração), braços, dedos, olhar, cartas presas */
  render() {
    const ch = this.ch, J = ch.J;
    const t = trunkCopy(this.trunk);
    // respiração (~15/min): peito e ombros sobem um pouco; balanço lento do peso entre os pés
    const br = Math.sin(this.idleT * 2 * Math.PI * 0.25);
    t.bend -= 0.008 * br; t.clav.L.elev += 0.006 * br; t.clav.R.elev += 0.006 * br;
    t.shift.x += 0.006 * Math.sin(this.idleT * 2 * Math.PI / 9.0);
    t.side += 0.006 * Math.sin(this.idleT * 2 * Math.PI / 9.0 + 0.6);
    // desvio de fora (o jogo: derrota → o tronco cai para a frente)
    const tx = this.trunkExtra; if (tx) { t.lean += tx.lean ?? 0; t.bend += tx.bend ?? 0; t.twist += tx.twist ?? 0; t.side += tx.side ?? 0; }
    // olhar: cabeça e pescoço para o alvo (o olhar pesa conforme o movimento)
    this.aimHead(t);
    // o tronco deste quadro antes dos alvos: um alvo preso ao peito lido agora (restBlend) não pode sair do tronco
    // de teste que o start() de um movimento deixou no rig
    ch.rig.setTrunk(t);
    const targets = {};
    for (const s of SIDES) targets[s] = this.effTarget(s);
    const r = this.poseFor(t, targets, { mode: 'local' });
    for (const s of SIDES) {
      const e = this.eff[s];
      if (r.sol[s]) { e.phi = r.sol[s].phi; e.err = r.sol[s].err; e.sol = r.sol[s]; }
      ch.hands[s].set(e.shape);
    }
    // cartas presas na pinça
    for (const s of SIDES) {
      const e = this.eff[s]; if (!e.held) continue;
      const g = ch.hands[s].gripNow();
      for (const h of e.held) { const o = h.obj; o.position.copy(h.p).applyQuaternion(g.q).add(g.p); o.quaternion.copy(g.q).multiply(h.q); }
    }
    for (const s of SIDES) {
      const tr = this.trail[s]; const g = ch.hands[s].gripNow();
      tr.push(g.p.clone()); if (tr.length > 240) tr.shift();
    }
  }

  /** alvo de uma mão neste quadro */
  effTarget(s) {
    const e = this.eff[s];
    if (e.mode === 'rest') {
      const x = this.xf?.[s];
      if (!x) return this.restTarget(s);
      // troca suave: do punho de quando a troca começou até o descanso de agora, por cima da mesa
      const B = this.restWrist(s), u = clamp(x.t / x.dur, 0, 1);
      x.p ??= V3(); x.q ??= Q();
      pathPoint(x.A.p, B.p, u, { lift: x.lift, up: true, down: true }, x.p); x.q.slerpQuaternions(x.A.q, B.q, mj(u));
      return { wrist: { p: x.p, q: x.q }, oriWeight: 0.6 };
    }
    // 'wrist': e.p/e.q são do punho (volta ao descanso); 'grip': da pinça
    if (e.mode === 'wrist') return { wrist: { p: e.p, q: e.q }, oriWeight: e.oriWeight ?? 0.6, joint: e.joint ?? undefined };
    return { grip: { p: e.p, q: e.q }, oriWeight: e.oriWeight ?? 1, joint: e.joint ?? undefined };
  }

  /** sentado? (o rig tem a base sentada) */
  get seated() { return !!this.ch.rig.seat; }
  /** referencial do peito agora (espaço de root) */
  chestFrame(out = { p: V3(), q: Q() }) { const J = this.ch.J, b = J.bones.Chest; J.pos(b, out.p); J.world(b, out.q); return out; }
  /** pose no referencial do peito → espaço de root, com o tronco como está */
  fromChest(g, out = { p: V3(), q: Q() }) {
    const c = this.chestFrame();
    out.q.copy(c.q).multiply(g.q); out.p.copy(g.p).applyQuaternion(c.q).add(c.p);
    return out;
  }
  /** pose no espaço de root → referencial do peito */
  toChest(g, out = { p: V3(), q: Q() }) {
    const c = this.chestFrame(), qi = c.q.clone().invert();
    out.q.copy(qi).multiply(g.q); out.p.copy(g.p).sub(c.p).applyQuaternion(qi);
    return out;
  }
  /** olhos (ponto entre eles), espaço de root */
  eyes(out = V3()) { const J = this.ch.J; return J.pos(J.bones.Head, out).add(V3(0, 0.075, 0.085).applyQuaternion(J.world(J.bones.Head).multiply(J.zeroWorld(J.bones.Head).clone().invert()))); }

  /**
   * Mão de descanso. Com mesa: apoiada no tampo, relaxada, com o antebraço sobre a borda (sentado é o apoio natural:
   * o tampo fica na altura do cotovelo). Com o leque, a esquerda segura o leque na pose escolhida por
   * tasks.fanHold (no referencial do peito). Sem mesa: solta ao lado do corpo.
   */
  restTarget(s) {
    const ch = this.ch, tb = ch.stance.table, J = ch.J, sg = s === 'L' ? 1 : -1;
    if (s === 'L' && this.fan && this.fanHold) return { grip: this.fanHold, frame: 'chest', oriWeight: 1, pin: this.fanPin };
    if (tb) {
      // ponto sob o meio dos dedos: na frente do ombro, um palmo depois da borda; a altura sai da malha da mão
      // relaxada nessa orientação (o ponto mais baixo dela 2 mm acima do tampo: a mão pousa, não afunda nem flutua)
      const p = this.seated ? V3(sg * 0.15, 0, tb.edge + 0.18) : V3(sg * 0.17, 0, Math.max(tb.edge + 0.06, this.front + 0.22));
      // derrotado (slumped 0..1): as mãos escorregam para a frente e um pouco para fora
      if (this.slumped) p.add(V3(sg * 0.05 * this.slumped, 0, 0.13 * this.slumped));
      const fingers = V3(-sg * 0.35, -0.22, 1).normalize(), palm = V3(-sg * 0.25, -1, 0.1).normalize();
      const q = J.handQuat(s, fingers, palm), w = p.addScaledVector(V3(fingers.x, 0, fingers.z), -0.07);
      this.restLow ??= {};
      this.restLow[s] ??= Math.min(...ch.hands[s].pointsInWrist(SHAPES.relax, 1).map((v) => v.applyQuaternion(q).y));
      w.y = tb.top + 0.002 - this.restLow[s];
      return { wrist: { p: w, q }, oriWeight: 0.6 };
    }
    const p = V3(sg * 0.2, J.pos(J.bones[`UpperArm${s}`]).y - 0.58, 0.04);
    return { wrist: { p, q: J.handQuat(s, V3(0, -1, 0.15).normalize(), V3(-sg, 0, 0.1).normalize()) }, oriWeight: 0.3 };
  }

  /** frente do tronco (z) no espaço do personagem */
  get front() { const st = this.ch.stance; return st.table ? st.table.edge - st.standOff : 0.12; }

  /** onde a mão esquerda segura o leque agora (pinça, espaço de root) */
  fanGrip() { return this.fanHold ? this.gripOf({ grip: this.fanHold, frame: 'chest', pin: this.fanPin }) : null; }
  /**
   * Pinça de um alvo, no espaço de root e com o tronco de agora. Um alvo preso ao peito (o leque) pode ter `pin`
   * ({ g, w }: uma pinça fixa no espaço de root e o peso dela): numa jogada a mão do leque deixa de seguir o tronco e
   * oferece a carta (tasks.cardPlay) — senão o leque foge da outra mão quando o tronco gira para alcançá-lo.
   */
  gripOf(tg) {
    const g = tg.frame === 'chest' ? this.fromChest(tg.grip) : { p: tg.grip.p.clone(), q: tg.grip.q.clone() };
    const pin = tg.pin;
    if (pin && pin.w > 0) { g.p.lerp(pin.g.p, pin.w); g.q.slerp(pin.g.q, pin.w); }
    return g;
  }

  /** o descanso de agora como pose do punho (para as trocas suaves) */
  restWrist(s) {
    const r = this.restTarget(s);
    if (r.wrist) return r.wrist;
    const g = this.gripOf(r);
    return this.ch.hands[s].wristFor(g.p, g.q);
  }
  /**
   * Troca suave do descanso de uma mão (leque → mesa quando a última carta sai, mesa → leque quando chegam cartas,
   * derrota): por `dur` s o alvo vai do punho de agora até o descanso novo, por cima (mínimo solavanco), e a forma da
   * mão vai para `shape`. Independe da fila de movimentos: a outra mão pode estar no meio de uma jogada.
   */
  restBlend(s, dur = 0.45, shape = null, lift = 0.03) {
    const J = this.ch.J, w = this.ch.hands[s].wrist;
    this.xf ??= {};
    this.xf[s] = { t: 0, dur: Math.max(1e-3, dur), lift, A: { p: J.pos(w), q: J.world(w) }, S0: shapeCopy(this.eff[s].shape), S1: shape };
  }
  /** para onde a cabeça olha quando encara o oponente (espaço de root): o jogo põe aqui a câmera do jogador */
  opponentGaze(out = V3()) { return this.opponentEye ? out.copy(this.opponentEye) : out.set(0, this.eyes().y, 2.0); }

  /** cabeça e pescoço para o alvo do olhar, descontando o giro do tronco */
  aimHead(t) {
    const ch = this.ch, J = ch.J;
    const head = J.pos(J.bones.Head).add(V3(0, 0.08, 0.06));
    const d = this.gaze.p.clone().sub(head);
    const yaw = Math.atan2(d.x, d.z) - (t.twist + t.pelvisYaw);
    const pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z)) - (t.lean + t.bend);
    const w = this.gaze.w;
    // os olhos fazem parte do desvio: a cabeça leva ~75% na horizontal e ~60% na vertical
    t.head.yaw = clamp(0.75 * yaw * w, -1.1, 1.1); t.head.pitch = clamp(0.6 * pitch * w, -0.5, 0.7);
    // gesto por cima do olhar (o jogo: aceno, virar a cabeça, a cabeça caída na derrota), radianos
    const hx = this.headExtra; if (hx) { t.head.yaw += hx.yaw ?? 0; t.head.pitch += hx.pitch ?? 0; t.head.roll += hx.roll ?? 0; }
  }
}

// ─────────── caminhos ───────────
/**
 * Caminho da pinça de A até B: horizontal em mínimo solavanco; vertical com um arco de altura `lift` por cima e,
 * se `down`, a parte horizontal termina antes (chega vindo de cima); se `up`, começa depois (sai para cima).
 */
/** postura do braço para interpolar nas juntas: giro do cotovelo e ângulos do punho de uma solução do IK */
export const armPosture = (sol) => (sol ? { phi: sol.phi, wrist: { pron: sol.ang.wrist.pron ?? 0, flex: sol.ang.wrist.flex ?? 0, dev: sol.ang.wrist.dev ?? 0 } } : null);
export function postureLerp(a, b, u, out = { phi: 0, wrist: { pron: 0, flex: 0, dev: 0 } }) {
  out.phi = a.phi + (b.phi - a.phi) * u;
  for (const k of ['pron', 'flex', 'dev']) out.wrist[k] = a.wrist[k] + (b.wrist[k] - a.wrist[k]) * u;
  return out;
}

export function pathPoint(A, B, s, { lift = 0, up = false, down = false } = {}, out = V3()) {
  const a = up ? 0.18 : 0, b = down ? 0.78 : 1;
  const uh = mj(seg(s, a, b)), uv = mj(s);
  out.lerpVectors(A, B, uh);
  out.y = A.y + (B.y - A.y) * uv + lift * Math.max(0, Math.sin(Math.PI * mj(s))) ** 1.2; // (seno negativo ** 1,2 = NaN)
  return out;
}
