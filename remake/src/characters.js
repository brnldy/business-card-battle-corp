// Personagens: os corpos de terno da Quaternius (CC0: Business Man e Formal Woman, mesmo esqueleto de 62 ossos)
// com um rig por cima, pronto para pose e animação:
//  - pose de base vinda das animações do próprio arquivo (Idle, Wave, Death…), por um AnimationMixer;
//  - braço por IK de dois ossos com a dobra do cotovelo no plano certo; a torção da mão se divide entre antebraço e
//    punho (como no corpo: quem gira é o antebraço) e o punho tem limite, então a mão nunca "quebra";
//  - dedos pelas juntas de verdade: o osso 1 de cada dedo é o metacarpo (fica dentro da palma), e os dedos dobram nos
//    ossos 2, 3 e 4 (base, meio e ponta); o polegar tem base (2 eixos), meio e ponta;
//  - "socket" de pinça em cada mão: o ponto entre a polpa do polegar e o lado do indicador onde uma carta fica presa.
//    O polegar da pinça é resolvido numericamente para encostar no indicador, e o socket é medido na mão já posada;
//  - tudo com peso, para misturar com a animação (ex.: numa cutscene, tirar as mãos da mesa e acenar).
// Os eixos de cada osso saem da pose de bind (T-pose) gravada no arquivo, então o mesmo código serve aos dois
// corpos e aos dois lados (o lado direito é o espelho do esquerdo, com os eixos locais invertidos).
import * as THREE from 'three';
import { model, clips } from './assets.js';
import { timeUniform } from './gfx.js';
import * as GR from './grime.js';
import { T } from './theme.js';
import { CARD } from './textures.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
// no espaço do modelo o personagem olha para +Z, com +Y para cima e o lado esquerdo dele em +X
const FWD = V3(0, 0, 1), UP = V3(0, 1, 0), DOWN = V3(0, -1, 0);
const SIDES = ['L', 'R'];
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const TWIST = 0.6;         // quanto da torção da mão (em torno do antebraço) o antebraço leva; o resto fica no punho
const WRIST_SWING = 1.25;  // o quanto o punho dobra, no máximo (radianos)
const WRIST_TWIST = 0.7;   // e o quanto de torção sobra para ele, no máximo
const SWIVEL_RATE = 1.5;   // rad/s: o cotovelo volta do giro de folga no máximo nessa velocidade (não salta)
const POLE_ALT = V3(0, -1, -0.4).normalize(); // cotovelo para baixo e para trás (o corpo olha para +Z)
const POLE_CROSS = V3(0, -1, 0.15).normalize(); // a mão do outro lado do corpo: cotovelo para baixo

const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _c1 = V3(), _c2 = V3();
const _q1 = Q(), _q2 = Q(), _q3 = Q(), _q4 = Q(), _q5 = Q(), _v1 = V3(), _v2 = V3(), _v3 = V3();
/** b sem a componente ao longo de a (a unitário), normalizado */
const ortho = (a, b) => b.clone().addScaledVector(a, -a.dot(b)).normalize();
/** rotação que leva o par ortonormal (a1, a2) em (b1, b2) */
function alignPair(a1, a2, b1, b2, out = Q()) {
  _m1.makeBasis(a1, a2, _c1.crossVectors(a1, a2));
  _m2.makeBasis(b1, b2, _c2.crossVectors(b1, b2));
  return out.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
}
/** a parte de q que gira em torno de axis (unitário): decomposição swing × twist */
function twistOf(q, axis, out) {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  out.set(axis.x * d, axis.y * d, axis.z * d, q.w);
  const l = out.length();
  return l < 1e-6 ? out.identity() : out.set(out.x / l, out.y / l, out.z / l, out.w / l);
}
const angleOf = (q) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
/** limita o ângulo do giro q a max; devolve quanto passou */
function clampRot(q, max) {
  const a = angleOf(q); if (a <= max) return 0;
  _q5.copy(q); q.identity().slerp(_q5, max / a); return a - max;
}
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// ───────── poses de mão ─────────
// f = dedos (indicador, médio, anelar, mínimo), cada um [base, meio, ponta] em radianos (positivo fecha);
// cup = metacarpos do anelar e do mínimo (a palma se curva); t = polegar [adução (para o indicador), oposição
// (para a palma), meio, ponta]
const handNew = () => ({ f: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], cup: 0, spread: 0, t: [0, 0, 0, 0] });
export function handLerp(a, b, u, o = handNew()) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) o.f[i][j] = a.f[i][j] + (b.f[i][j] - a.f[i][j]) * u;
  for (let j = 0; j < 4; j++) o.t[j] = a.t[j] + (b.t[j] - a.t[j]) * u;
  o.cup = a.cup + (b.cup - a.cup) * u;
  o.spread = (a.spread ?? 0) + ((b.spread ?? 0) - (a.spread ?? 0)) * u;
  return o;
}
const handCopy = (a, o = handNew()) => handLerp(a, a, 0, o);
export const HANDS = {
  // espalmada no tampo: dedos quase retos, polegar erguido até o plano da palma
  flat: { f: [[0.02, 0.1, 0.06], [0.02, 0.1, 0.06], [0.03, 0.12, 0.07], [0.04, 0.14, 0.08]], cup: 0, spread: 0.55, t: [0.1, -0.35, 0.05, 0.05] },
  // solta, no ar
  relax: { f: [[0.25, 0.4, 0.25], [0.3, 0.45, 0.28], [0.36, 0.5, 0.3], [0.42, 0.55, 0.32]], cup: 0.06, spread: 0.45, t: [0.15, 0.1, 0.15, 0.12] },
  // aberta, soltando a carta: o polegar se afasta
  open: { f: [[0.12, 0.2, 0.12], [0.18, 0.26, 0.15], [0.24, 0.32, 0.18], [0.3, 0.38, 0.2]], cup: 0, t: [-0.25, -0.05, 0.05, 0.05] },
  // pinça lateral (como quem segura um cartão ou uma chave): o indicador dobra e o polegar aperta o lado dele;
  // o polegar é resolvido pelo rig para cada corpo (o valor aqui é só o ponto de partida)
  pinch: { f: [[1.35, 1.2, 0.5], [1.35, 1.4, 0.75], [1.35, 1.45, 0.75], [1.35, 1.45, 0.75]], cup: 0.12, t: [0.2, 0.3, 0.3, 0.24] },
};
const R_INDEX = 0.012, R_THUMB = 0.014; // meia-espessura do indicador e do polegar (unidades do bind)
const CARD_HALF = 0.004;                // meia-espessura da carta (mundo)

// ───────── o rig ─────────
export class Rig {
  /** root = modelo clonado (model('business_man') ou model('business_woman')); body = nome do modelo (para as animações) */
  constructor(root, body) {
    this.root = root; this.body = body; this.bones = {};
    root.traverse((o) => { if (o.isBone && !this.bones[o.name]) this.bones[o.name] = o; });
    this.list = Object.values(this.bones);
    // pose-base: o que a animação deixou nos ossos no último quadro, antes das camadas (IK, dedos, cabeça).
    // Começa na pose "de descanso" (a dos nós do arquivo).
    this.base = this.list.map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    // orientação de cada osso na pose de bind, no espaço do modelo: (malha → modelo) × inversa(matriz de bind)
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    this.bind = new Map();
    root.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      const meshToRoot = inv.clone().multiply(m.matrixWorld);
      m.skeleton.bones.forEach((b, i) => {
        if (this.bind.has(b)) return;
        const Mb = meshToRoot.clone().multiply(_m1.copy(m.skeleton.boneInverses[i]).invert());
        const p = V3(), q = Q(), s = V3(); Mb.decompose(p, q, s);
        this.bind.set(b, { p, q });
      });
    });
    this.arms = { L: this.#arm('L'), R: this.#arm('R') };
    this.hands = { L: this.#hand('L'), R: this.#hand('R') };
    this.sockets = { L: null, R: null }; // pinça: feita por buildSockets(), depois do tamanho final das mãos
    this.grips = { L: null, R: null };
    // animações do arquivo, pelo nome curto ('Idle_Neutral', 'Wave', 'Death'…)
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = Object.fromEntries(clips(body).map((c) => [c.name.split('|').pop(), c]));
    this.action = null;
  }
  /** direção no espaço do modelo (pose de bind) → eixos locais do osso */
  local(b, dir) { return dir.clone().applyQuaternion(_q1.copy(this.bind.get(b).q).invert()).normalize(); }
  /** rotação local do osso na pose de bind (relativa ao pai) */
  bindLocal(b) { const pb = this.bind.get(b.parent); return pb ? pb.q.clone().invert().multiply(this.bind.get(b).q) : this.bind.get(b).q.clone(); }
  #arm(s) {
    const B = this.bones, up = B[`UpperArm${s}`], lo = B[`LowerArm${s}`], wr = B[`Wrist${s}`], tip = B[`Middle2${s}`];
    if (!up || !lo || !wr || !tip) return null;
    const P = (b) => this.bind.get(b).p;
    const upDir = P(lo).clone().sub(P(up)).normalize(), loDir = P(wr).clone().sub(P(lo)).normalize();
    // normal do plano de dobra do cotovelo: na T-pose o antebraço dobra para a frente do corpo
    const n = V3().crossVectors(upDir, FWD).normalize();
    const axes = (b, y, z) => { const ly = this.local(b, y); return { b, y: ly, z: ortho(ly, this.local(b, z)) }; };
    return {
      shoulder: B[`Shoulder${s}`],
      up: axes(up, upDir, n), lo: axes(lo, loDir, n),
      // mão: eixo dos dedos e normal da palma (na T-pose as palmas olham para baixo)
      wr: axes(wr, P(tip).clone().sub(P(wr)).normalize(), DOWN),
      wrBind: this.bindLocal(wr), // a mão em relação ao antebraço, na pose de bind
    };
  }
  #hand(s) {
    const B = this.bones, P = (b) => this.bind.get(b).p, wr = B[`Wrist${s}`];
    if (!wr) return null;
    // uma junta: eixo do osso (y), a direção para onde ela dobra (d) e o eixo de giro que leva y para d
    const joint = (b, dirW, toward) => {
      const y = this.local(b, dirW), d = ortho(y, this.local(b, toward));
      return { b, base: this.bindLocal(b), y, d, ax: V3().crossVectors(y, d).normalize() };
    };
    const fingers = FINGERS.map((f) => {
      const bs = [1, 2, 3, 4].map((k) => B[`${f}${k}${s}`]); if (bs.some((b) => !b)) return null;
      // o osso 4 é a ponta (não tem filho): a direção dele é a do osso 3 → 4
      const dir = (k) => (k < 3 ? P(bs[k + 1]).clone().sub(P(bs[k])) : P(bs[k]).clone().sub(P(bs[k - 1]))).normalize();
      return { meta: joint(bs[0], dir(0), DOWN), joints: [1, 2, 3].map((k) => joint(bs[k], dir(k), DOWN)), v: dir(1) };
    });
    // abertura: na T-pose os dedos saem abertos em leque; spr = o giro (em torno da normal da palma, na junta da base)
    // que deixa cada dedo paralelo ao médio (spread 1 = juntos, 0 = como no modelo)
    const flatOf = (v) => v.clone().addScaledVector(DOWN, -v.dot(DOWN)).normalize();
    if (fingers[1]) {
      const vm = flatOf(fingers[1].v);
      for (const F of fingers) if (F) { const v = flatOf(F.v); F.spr = Math.atan2(V3().crossVectors(v, vm).dot(DOWN), v.dot(vm)); }
    }
    const tb = [1, 2, 3].map((k) => B[`Thumb${k}${s}`]);
    let thumb = null;
    if (tb.every(Boolean)) {
      const tdir = (k) => (k < 2 ? P(tb[k + 1]).clone().sub(P(tb[k])) : P(tb[2]).clone().sub(P(tb[1]))).normalize();
      // na T-pose (palmas para baixo) o polegar aponta para a frente; ele dobra para baixo (palma) e para trás (indicador)
      const IN = V3(0, -1, -0.8).normalize();
      thumb = tb.map((b, k) => joint(b, tdir(k), IN));
      thumb[0].abd = joint(tb[0], tdir(0), V3(0, 0, -1)).ax; // base: aproxima do indicador, no plano da palma
      thumb[0].opp = joint(tb[0], tdir(0), DOWN).ax;         // base: desce para a palma
    }
    return { wrist: wr, fingers, thumb };
  }

  // ── animação ──
  /** toca uma animação do arquivo, com transição. Sem nome: fica só na pose de descanso + camadas. */
  play(name, { fade = 0.35, loop = true, speed = 1, at = 0 } = {}) {
    const clip = this.clips[name]; if (!clip) return null;
    const a = this.mixer.clipAction(clip);
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = speed; a.time = at;
    a.play();
    if (this.action && this.action !== a) { if (fade > 0) this.action.crossFadeTo(a, fade, false); else this.action.stop(); }
    this.action = a;
    return a;
  }
  /**
   * Começo de cada quadro: tira as camadas do quadro anterior e aplica a animação.
   * O AnimationMixer do three só escreve num osso quando o valor mudou desde o quadro anterior; por isso cada quadro
   * volta à pose-base do quadro anterior (e não à de descanso), senão os canais parados da animação se perdem.
   */
  update(dt) {
    for (const [b, p, q, s] of this.base) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
    this.mixer.update(dt);
    for (const [b, p, q, s] of this.base) { p.copy(b.position); q.copy(b.quaternion); s.copy(b.scale); }
  }

  // ── camadas por cima da animação ──
  /** gira um osso no espaço do mundo (ex.: inclinar o tronco), com peso */
  turnWorld(b, qWorld, w = 1) {
    if (!b) return;
    b.parent.getWorldQuaternion(_q1);
    _q2.copy(_q1).invert().multiply(qWorld).multiply(_q1);
    if (w < 1) _q2.slerp(_q1.identity(), 1 - w);
    b.quaternion.premultiply(_q2); b.updateMatrixWorld(true);
  }
  /** orientação (no mundo) do osso da mão com os dedos para dir e a palma virada para palm */
  handQuat(s, dir, palm, out = Q()) {
    const A = this.arms[s], d = dir.clone().normalize();
    return alignPair(A.wr.y, A.wr.z, d, ortho(d, palm), out);
  }
  /**
   * Braço por IK. Tudo no mundo: target = onde fica o punho; pole = para onde o cotovelo aponta; a mão por quat
   * (orientação do osso da mão) ou por dir/palm (para onde apontam os dedos e a palma); w = peso sobre a animação.
   * A torção que a mão pede em torno do antebraço vai, em parte (twist), para o antebraço; o punho fica com o resto,
   * limitado a WRIST_SWING de dobra e WRIST_TWIST de torção.
   * clav: num alcance longo a clavícula acompanha (o ombro vai para a frente, na direção do alvo), até clav radianos.
   * clear(E, W): folga do braço (cotovelo E, punho W) para o que está em volta, negativa se bate; o plano do braço
   * gira em torno do eixo ombro→punho o mínimo para a folga ficar positiva (ex.: o cotovelo não entra na mesa).
   * poleAlt: para onde o cotovelo aponta quando o pole fica quase na linha do braço (a mão cruzou para o outro lado
   * do corpo e o pole perde o sentido): a troca é gradual, pela parte do pole que sobra fora da linha.
   * Devolve medidas (alongamento, quanto o punho cortou, giro do antebraço, da clavícula e do plano do braço).
   */
  reach(s, { target, quat = null, dir, palm, pole, poleAlt = POLE_ALT, w = 1, twist = TWIST, clav = 0, clear = null, hold = null, relax = 0 }) {
    const A = this.arms[s]; if (!A || w <= 0) return null;
    const up = A.up.b, lo = A.lo.b, wr = A.wr.b;
    up.updateMatrixWorld(true);
    const S = up.getWorldPosition(V3()), E0 = lo.getWorldPosition(V3()), W0 = wr.getWorldPosition(V3());
    const la = S.distanceTo(E0), lb = E0.distanceTo(W0);
    let clavA = 0;
    if (clav > 0 && A.shoulder) {
      // só no plano do chão (projeção para a frente); começa quando o alvo passa de metade do braço esticado
      const C = A.shoulder.getWorldPosition(V3()), a = S.clone().sub(C).setY(0), b = target.clone().sub(C).setY(0);
      const k = ease((target.distanceTo(S) / (la + lb) - 0.5) / 0.35);
      if (k > 0 && a.lengthSq() > 1e-8 && b.lengthSq() > 1e-8) {
        const qc = Q().setFromUnitVectors(a.normalize(), b.normalize()); clampRot(qc, clav * k * w); clavA = angleOf(qc);
        this.turnWorld(A.shoulder, qc); up.getWorldPosition(S);
      }
    }
    const to = _v1.copy(target).sub(S), want = to.length();
    const d = THREE.MathUtils.clamp(want, Math.abs(la - lb) + 1e-3, (la + lb) * 0.999), ax = to.normalize();
    // cotovelo pela lei dos cossenos, do lado do "pole"
    const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
    const side = V3().copy(pole).addScaledVector(ax, -ax.dot(pole)), m = ease((side.length() / pole.length() - 0.05) / 0.15);
    side.normalize().multiplyScalar(m).add(ortho(ax, poleAlt).multiplyScalar(1 - m)).normalize();
    const W = S.clone().addScaledVector(ax, d);
    let swivel = 0;
    if (clear && h > 1e-4) {
      // o cotovelo anda num círculo em volta do eixo ombro→punho: acha o menor giro (para um lado ou para o outro)
      // que dá folga; a fronteira é refinada por bisseção, então o cotovelo desliza sem degraus
      const C0 = S.clone().addScaledVector(ax, x), s2 = V3().crossVectors(ax, side), e = V3();
      const at = (phi) => clear(e.copy(C0).addScaledVector(side, h * Math.cos(phi)).addScaledVector(s2, h * Math.sin(phi)), W);
      if (at(0) < 0) {
        const N = 36, st = Math.PI / N;
        let best = 0, bestV = at(0), lo0 = 0, hi0 = 0;
        search: for (let i = 1; i <= N; i++) for (const sg of [1, -1]) {
          const v = at(sg * i * st);
          if (v >= 0) { lo0 = sg * (i - 1) * st; hi0 = sg * i * st; best = null; break search; }
          if (v > bestV) { best = sg * i * st; bestV = v; }
        }
        if (best === null) { for (let k = 0; k < 7; k++) { const m = (lo0 + hi0) / 2; if (at(m) >= 0) hi0 = m; else lo0 = m; } best = hi0; }
        swivel = best;
      }
      // hold = o giro do quadro anterior: quando a folga deixa de pedir giro, o cotovelo volta aos poucos (no máximo
      // `relax` radianos por quadro), enquanto o caminho continua com folga; se apertar, ele vai na hora
      if (hold !== null && relax > 0 && hold !== swivel) {
        const toward = hold + THREE.MathUtils.clamp(swivel - hold, -relax, relax);
        if (at(toward) >= 0) swivel = toward;
      }
      if (swivel) side.multiplyScalar(Math.cos(swivel)).addScaledVector(s2, Math.sin(swivel)).normalize();
    }
    const E = S.clone().addScaledVector(ax, x).addScaledVector(side, h);
    const uDir = E.clone().sub(S).normalize(), lDir = W.clone().sub(E).normalize();
    let n = V3().crossVectors(uDir, lDir);
    n = n.lengthSq() > 1e-8 ? n.normalize() : V3().crossVectors(ax, side).negate().normalize();
    // braço e antebraço: o eixo do osso na direção certa e a dobra no plano do cotovelo
    const qU = alignPair(A.up.y, A.up.z, uDir, n), qL = alignPair(A.lo.y, A.lo.z, lDir, n);
    const qH = quat ? _q3.copy(quat) : this.handQuat(s, dir, palm, _q3);
    // torção: a diferença entre a mão pedida e a mão "presa" ao antebraço (como no bind), em torno do antebraço
    const rigid = _q4.copy(qL).multiply(A.wrBind);
    const tw = twistOf(_q2.copy(qH).multiply(_q1.copy(rigid).invert()), lDir, _q2);
    qL.premultiply(_q1.identity().slerp(tw, twist));
    // o punho fica com o que sobra, dentro do limite (dobra e torção em torno do eixo dos dedos)
    rigid.copy(qL).multiply(A.wrBind);
    const D = _q1.copy(rigid).invert().multiply(qH), dTw = twistOf(D, A.wr.y, Q()), dSw = D.clone().multiply(dTw.clone().invert());
    const cutSw = clampRot(dSw, WRIST_SWING), cutTw = clampRot(dTw, WRIST_TWIST);
    const qHand = rigid.clone().multiply(dSw.multiply(dTw));
    up.parent.getWorldQuaternion(_q1);
    const lU = _q1.clone().invert().multiply(qU), lL = qU.clone().invert().multiply(qL), lH = qL.clone().invert().multiply(qHand);
    up.quaternion.slerp(lU, w); lo.quaternion.slerp(lL, w); wr.quaternion.slerp(lH, w);
    up.updateMatrixWorld(true);
    return { stretch: want / (la + lb), cutSw, cutTw, forearm: angleOf(tw) * twist, clav: clavA, swivel };
  }
  /** pose da mão (HANDS ou mistura delas), com peso sobre a animação */
  hand(s, hp, w = 1) {
    const H = this.hands[s]; if (!H || w <= 0) return;
    const rot = (j, a, o) => o.copy(j.base).multiply(_q1.setFromAxisAngle(j.ax, a));
    H.fingers.forEach((F, i) => {
      if (!F) return;
      F.meta.b.quaternion.slerp(rot(F.meta, i >= 2 ? hp.cup * (i - 1) * 0.5 : 0, _q2), w);
      F.joints.forEach((j, k) => {
        rot(j, hp.f[i][k], _q2);
        if (k === 0 && hp.spread && F.spr) _q2.copy(j.base).multiply(_q1.setFromAxisAngle(j.d, hp.spread * F.spr)).multiply(_q3.setFromAxisAngle(j.ax, hp.f[i][k]));
        j.b.quaternion.slerp(_q2, w);
      });
    });
    if (H.thumb) {
      const [a, b, c] = H.thumb, t = hp.t;
      _q2.copy(a.base).multiply(_q1.setFromAxisAngle(a.abd, t[0])).multiply(_q3.setFromAxisAngle(a.opp, t[1]));
      a.b.quaternion.slerp(_q2, w);
      b.b.quaternion.slerp(rot(b, t[2], _q2), w); c.b.quaternion.slerp(rot(c, t[3], _q2), w);
    }
    H.wrist.updateMatrixWorld(true);
  }
  /**
   * Monta a pinça de cada mão (chamar depois de handScale): fecha o indicador como em HANDS.pinch, resolve o
   * polegar para a polpa dele encostar no lado do indicador (com a espessura de uma carta no meio) e guarda o socket
   * no espaço do osso da mão: origem entre os dois, eixo z = do polegar para o indicador (a normal da carta presa),
   * eixo x = para onde os dedos apontam. Guarda também pontos da mão nesse espaço (para medir folgas sem posar o rig).
   */
  buildSockets() {
    const keep = this.list.map((b) => b.quaternion.clone());
    for (const s of SIDES) {
      const H = this.hands[s], B = this.bones; if (!H?.thumb || H.fingers.some((f) => !f)) continue;
      const i3 = B[`Index3${s}`], i4 = B[`Index4${s}`], [, t2, t3] = H.thumb, wr = H.wrist;
      const hp = handCopy(HANDS.pinch);
      this.hand(s, hp);
      const W = (b, o = V3()) => b.b ? b.b.getWorldPosition(o) : b.getWorldPosition(o);
      const k = W(i3).distanceTo(W(i4)) / this.bind.get(i3).p.distanceTo(this.bind.get(i4).p); // bind → mundo
      // alvo: o lado do indicador (o lado do polegar), na falange do meio, mais a espessura da carta
      const radial = this.local(i3, FWD).applyQuaternion(i3.getWorldQuaternion(Q()));
      const idir = W(i4).sub(W(i3)).normalize(); radial.addScaledVector(idir, -idir.dot(radial)).normalize();
      const contact = W(i3).lerp(W(i4), 0.4).addScaledVector(radial, R_INDEX * k);
      const goal = contact.clone().addScaledVector(radial, CARD_HALF * 2);
      // polpa do polegar: no meio da falange da ponta, do lado para onde ele dobra
      const pad = () => {
        const b = W(t3), L = W(t2).distanceTo(b), qw = t3.b.getWorldQuaternion(_q4);
        return b.addScaledVector(t3.y.clone().applyQuaternion(qw), 0.55 * L).addScaledVector(t3.d.clone().applyQuaternion(qw), R_THUMB * k);
      };
      const LO = [-0.6, -0.6, 0], HI = [1.2, 1.4, 1.4];
      const f = (p) => { hp.t = [p[0], p[1], p[2], p[2] * 0.8]; this.hand(s, hp); return pad().distanceToSquared(goal); };
      let p = [0.2, 0.3, 0.3], best = f(p), step = 0.3;
      for (let it = 0; it < 200 && step > 0.002; it++) {
        let better = false;
        for (let dd = 0; dd < 3; dd++) for (const sg of [1, -1]) {
          const q = p.slice(); q[dd] = THREE.MathUtils.clamp(q[dd] + sg * step, LO[dd], HI[dd]);
          const v = f(q); if (v < best) { best = v; p = q; better = true; }
        }
        if (!better) step *= 0.5;
      }
      f(p);
      this.grips[s] = { pinch: handCopy(hp), error: Math.sqrt(best) };
      // o socket
      const origin = contact.clone().addScaledVector(radial, CARD_HALF);
      const N = radial.clone().negate(), F = ortho(N, W(B[`Middle2${s}`]).sub(W(wr)));
      const qS = Q().setFromRotationMatrix(_m1.makeBasis(F, V3().crossVectors(N, F), N));
      const wq = wr.getWorldQuaternion(Q());
      // pontos da mão (vértices com peso nos ossos da mão), no espaço do socket
      const pts = [], hit = /^(Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d)/, qi = qS.clone().invert();
      this.root.updateMatrixWorld(true);
      this.root.traverse((m) => {
        if (!m.isSkinnedMesh) return;
        const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes, names = m.skeleton.bones.map((b) => b.name);
        const ok = names.map((n) => hit.test(n) && n.endsWith(s)); if (!ok.includes(true)) return;
        m.skeleton.update();
        for (let i = 0; i < pos.count; i += 2) {
          let ww = 0; for (let j = 0; j < 4; j++) if (ok[si.getComponent(i, j)]) ww += sw.getComponent(i, j);
          if (ww < 0.5) continue;
          m.getVertexPosition(i, _v1).applyMatrix4(m.matrixWorld).sub(origin).applyQuaternion(qi);
          pts.push(_v1.x, _v1.y, _v1.z);
        }
      });
      this.sockets[s] = { wrist: wr, p: wr.worldToLocal(origin.clone()), q: wq.invert().multiply(qS), pts: new Float32Array(pts) };
    }
    this.list.forEach((b, i) => b.quaternion.copy(keep[i]));
    this.root.updateMatrixWorld(true);
  }
  /** onde está a pinça da mão agora (no mundo): p = ponto, q = orientação (z = normal da carta, x = dedos) */
  socket(s, out = { p: V3(), q: Q() }) {
    const S = this.sockets[s]; S.wrist.updateMatrixWorld(true);
    out.p.copy(S.p).applyMatrix4(S.wrist.matrixWorld); S.wrist.getWorldQuaternion(out.q).multiply(S.q);
    return out;
  }
  /** onde o punho tem de ficar (p) e como a mão tem de girar (q) para a pinça cair em (sp, sq) */
  wristFor(s, sp, sq, out = { p: V3(), q: Q() }) {
    const S = this.sockets[s], k = S.wrist.getWorldScale(_v2).x;
    out.q.copy(sq).multiply(_q1.copy(S.q).invert());
    out.p.copy(S.p).multiplyScalar(k).applyQuaternion(out.q);
    out.p.subVectors(sp, out.p);
    return out;
  }
  /** o ponto mais baixo (y) da mão em pinça se a pinça estiver em (sp, sq) — sem posar nada */
  handLow(s, sp, sq) {
    const pts = this.sockets[s]?.pts; if (!pts) return sp.y;
    let min = Infinity;
    for (let i = 0; i < pts.length; i += 3) { _v1.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(sq); if (_v1.y < min) min = _v1.y; }
    return sp.y + min;
  }
  /**
   * Altura (y no mundo) do ponto mais baixo das partes do corpo cujos ossos casam com `match` (RegExp no nome do osso),
   * medida nos vértices da malha já deformada pela pose atual; `inside(v)` filtra os pontos (ex.: só o que está sobre
   * a mesa). Serve para apoiar mãos e tronco numa superfície sem atravessá-la. Infinity se nada casar.
   */
  lowest(match, inside = null) {
    this.root.updateMatrixWorld(true);
    let min = Infinity;
    this.root.traverse((m) => {
      if (!m.isSkinnedMesh || !m.visible) return;
      const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes, hit = m.skeleton.bones.map((b) => match.test(b.name));
      if (!hit.includes(true)) return;
      m.skeleton.update();
      for (let i = 0; i < pos.count; i++) {
        let w = 0; for (let k = 0; k < 4; k++) if (hit[si.getComponent(i, k)]) w += sw.getComponent(i, k);
        if (w < 0.5) continue;
        m.getVertexPosition(i, _v1).applyMatrix4(m.matrixWorld);
        if (_v1.y < min && (!inside || inside(_v1))) min = _v1.y;
      }
    });
    return min;
  }
  /** tamanho das mãos (a Quaternius desenha mãos grandes) */
  handScale(k) { slimHands(this.root, k); for (const r of this.base) if (/^Wrist[LR]$/.test(r[0].name)) r[3].copy(r[0].scale); }
}
/** mãos um pouco menores que as do modelo (as animações do arquivo não mexem na escala, então vale uma vez só) */
export function slimHands(root, k = HAND) { root.traverse((b) => { if (b.isBone && /^Wrist[LR]$/.test(b.name)) b.scale.multiplyScalar(k); }); return root; }

// ───────── os rivais da mesa ─────────
// A cada partida o rival é sorteado entre 8 "looks": o cabeça de monitor de sempre e 7 pessoas (3 homens, 3 mulheres,
// 1 idoso), todos com o mesmo terno escuro e o crachá da empresa rival. Os homens usam o corpo Business Man e as
// mulheres o Formal Woman. Barba, bigode, óculos e penteados extras são peças presas ao osso da cabeça.
export const RIVAL_LOOKS = {
  tv:      { body: 'business_man', tv: true },
  barba:   { body: 'business_man', skin: '#7a4a2a', hair: '#15110e', bald: true, beard: '#15110e' },                    // careca, barba preta, pele marrom
  loiro:   { body: 'business_man', skin: '#f0d2b6', hair: '#d8b25a' },                                    // cabelo curto loiro, sem barba, pele branca
  oculos:  { body: 'business_man', skin: '#c08a60', hair: '#17120e', glasses: '#0e0c0a' },                // cabelo curto preto, óculos, pele marrom clara
  chanel:  { body: 'business_woman', skin: '#f2d6be', hair: '#a8401c', style: 'bob' },                     // chanel ruivo, pele branca
  preso:   { body: 'business_woman', skin: '#7a4a2a', hair: '#141010', style: 'tied' },                    // cabelo preso preto, pele marrom
  longo:   { body: 'business_woman', skin: '#c08a60', hair: '#141010', style: 'long' },                    // cabelo longo preto, pele marrom clara
  idoso:   { body: 'business_man', skin: '#e2c48e', hair: '#e6e2d6', mustache: '#e6e2d6', old: true },    // pele amarela, cabelo e bigode brancos
};
export const LOOK_UP = -0.45; // quanto as pessoas levantam o rosto para encarar o jogador (radianos)
export const SUIT = '#1d2026', SHIRT = '#a9a5a0';
const HAND = 0.86;     // mãos um pouco menores que as do modelo
// o que pode encostar no tampo: as mãos e as mangas; e o tronco, quando o rival desaba
const ARMS_ON_TABLE = /^(Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d|LowerArm|UpperArm)[LR]$/;
const LEFT_ARM = /^(Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d|LowerArm|UpperArm)L$/;
const TRUNK = /^(Torso|Chest|Neck|Head|Shoulder[LR])$/;
const SLUMP_MAX = 0.32; // o máximo que o tronco cai a mais na derrota (radianos), se a mesa deixar
const GAP = 0.012;      // folga entre o corpo e o tampo
const BREATH = 0.012;   // a mais para o antebraço: com a respiração e a animação ele sobe e desce um pouco
const PALM = /^(Wrist|Index1|Middle1|Ring1|Pinky1|Thumb1)[LR]$/; // a palma inteira: punho e metacarpos
// carta de face para cima, com o topo para o lado do rival (é como o jogador lê as cartas dele)
const Q_FACEUP = Q().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2);

const mesh = (g, m) => new THREE.Mesh(g, m);
const cyl = (rt, rb, h, seg, m) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const M = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const shadow = (o) => { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); return o; };
export function tune(o, fn) { o.traverse((c) => { if (c.isMesh) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => fn(m, c)); }); return o; }

// paleta do Business Man: 8 faixas (terno, camisa, gravata, pele, cabelo, cabelo, …); troca só pele e cabelo
/**
 * Cor da pele como albedo: nenhum canal acima de 0,5 em linear. A pele clara de verdade reflete ~0,4–0,6 no vermelho;
 * as cores dos looks são cores de tela (#f2d6be ≈ 0,89 linear) e, sob a luminária que bate em cheio nas mãos sobre a
 * mesa, as peles claras saturavam para branco e ainda vazavam no bloom. Peles escuras não mudam.
 */
export function skinTone(hex) {
  if (!hex) return hex;
  const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b), CAP = 0.5;
  if (m > CAP) c.multiplyScalar(CAP / m);
  return '#' + c.getHexString();
}

/**
 * Realce contido na pele (como as cartas em gfx.js): a luminária bate em cheio nas mãos sobre a mesa e a pele clara
 * passava do branco e vazava no bloom. Acima de 0,3 (linear, antes do tone mapping) a luminância é comprimida até no
 * máximo ~0,75; o que está na penumbra (os rostos) fica igual. A matiz se mantém (escala os três canais juntos).
 */
export function softSkin(m, band = -1) {
  if (!m || m.userData.softSkin) return m;
  m.userData.softSkin = true;
  const prev = m.onBeforeCompile;
  // band ≥ 0: só a faixa da paleta (uv.x em oitavos) que é a pele — no homem a paleta inteira é um material só
  const only = band >= 0 ? `if (int(floor(vMapUv.x * 8.0)) == ${band})` : '';
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${only} {
        float sL = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), sT = 0.3, sM = 0.45;
        if (sL > sT) outgoingLight *= (sT + (sL - sT) / (1.0 + (sL - sT) / sM)) / sL;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `softSkin${band}`;
  m.needsUpdate = true;
  return m;
}

export function manPalette(srcMap, look) {
  const img = srcMap?.image, W = 32, H = 4, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); if (img) g.drawImage(img, 0, 0, W, H);
  const skin = skinTone(look.skin), hair = look.hair === 'skin' ? skin : look.hair;
  [[3, skin], [4, hair], [5, hair]].forEach(([k, col]) => { if (col) { g.fillStyle = col; g.fillRect(k * 4, 0, 4, H); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.flipY = false; t.generateMipmaps = false;
  return t;
}

/**
 * Monta um rival: corpo + rig + cabeça (TV ou pessoa) + crachá.
 *   place = { position: [x, y, z], scale } · table = { top, edge } (altura do tampo e z da borda do lado do rival)
 *   badgeMat = material do crachá (uma textura só, compartilhada)
 * Devolve o objeto que duel.js usa (group, head, face, tick, leque, jogar carta…) e o rig, para poses e cutscenes.
 */
export function createRival(scene, look, { place, table, badgeMat }) {
  const opp = new THREE.Group(); scene.add(opp);
  const S = place.scale, baseY = place.position[1];
  opp.position.set(...place.position);
  const man = model(look.body); man.scale.setScalar(S); opp.add(man);
  man.traverse((c) => { if (c.isSkinnedMesh) { c.frustumCulled = false; if (look.tv && /Head/.test(c.name)) c.visible = false; } });
  // roupa igual para todos (terno escuro); pele e cabelo de cada pessoa
  if (look.body === 'business_man' && !look.tv) { let pal = null; man.traverse((c) => { if (c.isMesh) { pal ??= manPalette(c.material.map, look); c.material.map = pal; } }); }
  // Formal Woman: "Red" é o cabelo (na cabeça) e o sapato (nos pés); "Brown" são sobrancelhas e olhos
  if (look.body === 'business_woman') {
    tune(man, (m, c) => { const col = { Skin: skinTone(look.skin), Red: /Head/.test(c.name) ? look.hair : '#141210', Brown: '#1c1512', LimeGreen: SUIT, Gold: SHIRT }[m.name]; if (col) m.color.set(col); });
    man.traverse((c) => { if (c.isSkinnedMesh && !/Head/.test(c.name) && c.material.name === 'Skin') sleeves(c); });
  }
  // peças da cabeça: pele e cabelo (no Business Man, pela faixa da paleta; na Formal Woman, pelo material)
  const headParts = []; man.traverse((c) => { if (c.isSkinnedMesh && /Head/.test(c.name)) headParts.push(c); });
  const band = (c) => Math.floor(c.geometry.attributes.uv.getX(0) * 8);
  const skinPart = headParts.find((c) => (look.body === 'business_woman' ? c.material.name === 'Skin' : band(c) === 3));
  const hairPart = headParts.find((c) => (look.body === 'business_woman' ? c.material.name === 'Red' : band(c) === 5));
  if (!look.tv && look.bald && hairPart) hairPart.visible = false;
  if (!look.tv && (look.style === 'bob' || look.style === 'tied') && hairPart && skinPart) cutHair(hairPart, skinPart, look.style);
  tune(man, (m) => { m.roughness = 0.9; m.metalness = 0; m.color.multiplyScalar(0.7); });

  const rig = new Rig(man, look.body), B = rig.bones;
  rig.handScale(HAND);
  rig.buildSockets();
  rig.play('Idle_Neutral', { fade: 0 });
  const CH = CARD.h;

  // Pose da mesa: em pé atrás dela, curvado para a frente. Cada mão tem um "alvo" por quadro (onde fica o punho,
  // como a mão gira, para onde aponta o cotovelo e a pose dos dedos), que sai de três camadas, nesta ordem:
  //  - mesa: espalmada no tampo, cotovelo para fora e para trás (a altura é medida por plant());
  //  - leque (só a esquerda, quando há cartas na mão): a pinça da mão segura as cartas pelo pé, e o leque inteiro
  //    fica preso a ela (as cartas seguem a mão, não o contrário);
  //  - ação (linha do tempo de quadros-chave da pinça): pegar a carta do leque, mostrar, levar, pousar e soltar.
  // Valores no espaço do mundo, para o lado esquerdo do rival (+x); o direito é o espelho em x.
  const pose = {
    lean: 0.2,                    // inclinação do tronco (radianos)
    slump: SLUMP_MAX,             // quanto o tronco cai a mais quando o rival perde (plant() limita pela mesa)
    hand: [1.45, table.top + 0.17, table.edge + 0.18], // punho na mesa (a altura é acertada por plant())
    deadLift: 0,                  // ajuste da altura das mãos na derrota (plant())
    deadPole: 0.8,                // na derrota o cotovelo sobe: o antebraço deita no tampo junto com a mão
    pole: [1.0, -0.35, -0.7],     // cotovelo aponta para fora, para trás e um pouco para baixo
    dir: [-0.35, 0.09, 1.0],      // dedos para a frente e um pouco para dentro; o pé da palma e os nós dos dedos no tampo (a curva dos dedos sai de plant())
    palm: [-0.08, -1, 0.1],       // palma no tampo, apoiada um pouco mais do lado do mínimo (como a mão relaxada)
    // leque: grip = a pinça da mão esquerda, no pé do leque; r = do pé ao centro de cada carta; tilt = o leque deita
    // para trás (o jogador vê os versos de cima); fingers/pole = para onde apontam os dedos e o cotovelo
    grip: [0.3, table.top + 0.62, table.edge + 0.5],
    fan: { r: CH * 0.95 / 2 - 0.03, step: 0.16, arc: 1.1, tilt: -0.3, scale: 0.95, fingers: [-0.6, 1, 0.1], pole: [1.0, -0.5, -0.55] },
    // ações: cotovelo ao pegar do leque, ao mostrar e ao pousar
    act: { pluck: [1.0, -0.45, -0.35], show: [1.0, -0.3, -0.5], place: [1.0, -0.2, -0.6], showAt: [0.3, table.top + 0.45, table.edge + 1.75], showTilt: 0.75,
      dropTilt: 0.45 },        // a carta, ao ser solta, fica no máximo tão inclinada (radianos); o resto, ela cai
    // o tronco acompanha a mão que vai longe: gira (yaw) e só depois se inclina (lean) a mais, além de "free" de
    // distância; a clavícula leva o ombro para a frente (clav, radianos no máximo)
    reach: { yaw: 0.6, lean: 0.2, free: 1.8, maxYaw: 0.6, maxLean: 0.3, clav: 0.35 },
    // folga do braço para a mesa: o cotovelo (em cima do tampo; dobrado, a ponta dele desce até uns 0.36 abaixo da junta)
    // e o antebraço onde ele cruza a borda
    elbowGap: 0.37, edgeGap: 0.13,
    torso: [1.15, 1.1],           // meia-largura e meia-fundura do tronco, mais o raio do cotovelo (folga do braço)
    // a mão do leque abre caminho quando a outra leva uma carta para o lado dela: sobe e recua para o ombro
    fanYield: [0.35, 0.45, -0.35],
    w: 1,                         // peso da pose da mesa sobre a animação (0 = só a animação)
  };
  const P = pose, st = { cards: 0, hold: 0, slump: 0, yieldK: 0 };
  // a mão que descansa na mesa, por lado: a curva de cada dedo e do polegar é medida por plant() para as pontas
  // encostarem no tampo (parte de HANDS.flat)
  const restHand = { L: handCopy(HANDS.flat), R: handCopy(HANDS.flat) };
  const sxOf = (s) => (s === 'L' ? 1 : -1);
  const vec = (a, sx) => V3(a[0] * sx, a[1], a[2]);
  const mkGoal = () => ({ p: V3(), q: Q(), pole: V3(), hand: handNew() });
  const goal = { L: mkGoal(), R: mkGoal() }, gFan = mkGoal(), home = { L: mkGoal(), R: mkGoal() };
  const copyGoal = (a, o) => { o.p.copy(a.p); o.q.copy(a.q); o.pole.copy(a.pole); handCopy(a.hand, o.hand); return o; };
  const mixGoal = (a, b, u) => { a.p.lerp(b.p, u); a.q.slerp(b.q, u); a.pole.lerp(b.pole, u); handLerp(a.hand, b.hand, u, a.hand); return a; };
  const tmp = V3(), tq = Q(), mBasis = new THREE.Matrix4();

  // mesa; derrotado (k = 0..1), o rival desaba: o tronco cai sobre a mesa e as mãos escorregam para a frente
  const tableGoal = (s, k, g) => {
    const sx = sxOf(s);
    g.p.copy(vec(P.hand, sx)).add(tmp.set(-sx * 0.15 * k, P.deadLift * k, 0.45 * k));
    g.pole.copy(vec(P.pole, sx)); g.pole.y += P.deadPole * k;
    rig.handQuat(s, vec(P.dir, sx), vec(P.palm, sx), g.q); handCopy(restHand[s], g.hand);
    return g;
  };
  // leque: a carta do meio (de costas para o jogador, deitada para trás) e a pinça que segura o pé dele
  const qFan = Q().setFromEuler(new THREE.Euler(P.fan.tilt, Math.PI, 0));
  /** o frame de uma pinça que segura uma carta de orientação cq: z = do polegar para o indicador (o polegar fica na
   *  face da carta), x = os dedos, o mais perto possível de `hint` */
  const pinchFrame = (cq, hint, out = Q()) => {
    const N = V3(0, 0, 1).applyQuaternion(cq).negate(), F = ortho(N, hint);
    return out.setFromRotationMatrix(mBasis.makeBasis(F, V3().crossVectors(N, F), N));
  };
  const fanPlan = { p: V3(), q: Q() };
  const fanGoal = (g) => {
    fanPlan.p.copy(vec(P.grip, 1)); pinchFrame(qFan, vec(P.fan.fingers, 1), fanPlan.q);
    rig.wristFor('L', fanPlan.p, fanPlan.q, g); g.pole.copy(vec(P.fan.pole, 1)); handCopy(rig.grips.L?.pinch ?? HANDS.relax, g.hand);
    return g;
  };
  const baseGoals = (k) => {
    for (const s of SIDES) tableGoal(s, k, goal[s]);
    const hw = st.hold * (1 - k); if (hw > 0.001) mixGoal(goal.L, fanGoal(gFan), hw);
  };

  // ── ações: linha do tempo da pinça ──
  // Uma ação é uma lista de quadros-chave: { dur, sock: () => {p, q} (onde a pinça tem de estar; sem sock = a pose
  // de descanso do momento), hand, pole, arc (o caminho sobe no meio: a mão chega por cima), lead (> 1: o giro da mão
  // termina antes do caminho), rel (como a carta presa fica na pinça ao fim da chave), at() (evento ao chegar) }. A mão vai de chave em chave (posição em linha com
  // suavização, giro por slerp), e a carta presa segue a pinça medida depois do IK: ela nunca sai da mão.
  const acts = { L: null, R: null }, chain = { L: Promise.resolve(), R: Promise.resolve() };
  const diag = { L: null, R: null };
  const sockOfGoal = (s, g, out) => {
    const So = rig.sockets[s], k = So.wrist.getWorldScale(tmp).x;
    out.q.copy(g.q).multiply(So.q); out.p.copy(So.p).multiplyScalar(k).applyQuaternion(g.q).add(g.p); return out;
  };
  const sp = V3(), sq = Q(), sNow = { p: V3(), q: Q() };
  const stepAct = (a, dt) => {
    const s = a.s, g = goal[s], hm = copyGoal(g, home[s]); // o descanso deste quadro (as chaves sem alvo voltam a ele)
    a.homeP = hm.p;
    if (!a.from) { a.from = sockOfGoal(s, hm, { p: V3(), q: Q() }); a.fromHand = handCopy(hm.hand); a.fromPole = hm.pole.clone(); }
    const target = (k) => (k.sock ? k.sock() : sockOfGoal(s, hm, sNow));
    a.t += dt * a.speed;
    while (a.i < a.keys.length && a.t >= a.keys[a.i].dur) {
      const k = a.keys[a.i], to = target(k);
      a.from.p.copy(to.p); a.from.q.copy(to.q); handCopy(k.hand ?? hm.hand, a.fromHand); a.fromPole.copy(k.pole ?? hm.pole);
      if (a.card && k.rel) a.card.rel0.copy(k.rel);
      a.t -= k.dur; a.i++; k.at?.();
    }
    if (a.i >= a.keys.length) return false;
    const k = a.keys[a.i], u = ease(a.t / k.dur), to = target(k);
    sp.copy(a.from.p).lerp(to.p, u); if (k.arc) sp.y += k.arc * 4 * u * (1 - u);
    sq.copy(a.from.q).slerp(to.q, ease(a.t / k.dur * (k.lead ?? 1))); // lead > 1: a mão gira antes de chegar
    rig.wristFor(s, sp, sq, g);
    g.pole.copy(a.fromPole).lerp(k.pole ?? hm.pole, u);
    handLerp(a.fromHand, k.hand ?? hm.hand, u, g.hand);
    if (a.card) { a.card.u = u; a.card.relTo = k.rel ?? null; }
    return true;
  };
  // a carta presa: segue a pinça (medida depois do IK); solta, ela cai pela borda que encosta no tampo até deitar
  const cardStep = (a, dt) => {
    const c = a.card; if (!c || c.done) return;
    if (c.held) {
      rig.socket(a.s, sNow);
      tq.copy(c.rel0); if (c.relTo) tq.slerp(c.relTo, c.u);
      c.quat.copy(sNow.q).multiply(tq);
      c.offK = Math.max(0, c.offK - dt * a.speed * 3.5); // o encaixe na pinça se ajusta logo depois de pegar
      const top = tmp.copy(c.off).multiplyScalar(c.offK).applyQuaternion(sNow.q).add(sNow.p);
      c.scale += (1 - c.scale) * Math.min(1, dt * 2.5);
      c.pos.set(0, -CH / 2 * c.scale, 0).applyQuaternion(c.quat).add(top);
    } else if (c.fall) {
      const f = c.fall; f.t += dt * a.speed;
      const u = Math.min(1, f.t / f.dur), e = u * u; // cai acelerando
      c.quat.copy(f.q0).slerp(f.q1, e);
      c.pos.copy(f.contact).sub(tmp.set(0, -CH / 2, 0).applyQuaternion(c.quat)).addScaledVector(f.slip, 1 - e);
      c.scale += (1 - c.scale) * Math.min(1, dt * 8);
      if (u >= 1) { c.done = true; c.pos.copy(f.endPos); c.quat.copy(f.q1); c.scale = 1; c.landed(); }
    }
  };
  /**
   * Joga uma carta do leque com a mão direita.
   *   card() = pose atual da carta no leque { pos, quat, scale } (a mão vai buscá-la onde ela estiver)
   *   to = { pos, quat } onde ela fica na mesa, ou null (efeito que some: a carta fica na mão até letGo())
   *   faceUp: a carta é revelada no caminho (mostrada ao jogador, inclinada para a câmera, por `show` segundos) e
   *   pousada de face para cima; senão vai de face para baixo, sem nunca mostrar a face (armadilha)
   *   speed: velocidade do jogo (os tempos das chaves abaixo são os de speed 1: uns 2,9 s do leque até a mão voltar)
   * Devolve { pose(pos, quat) → escala da carta enquanto a mão cuida dela (0 = não cuida), e as promessas taken (saiu
   * do leque), showing (chegou à pose de mostrar), shown (acabou de mostrar), released, landed, done (a mão voltou);
   * letGo() solta a carta onde ela está (sem destino, ela é solta sozinha logo depois de mostrar) }.
   */
  const playCard = ({ card, to = null, faceUp = true, show = 0.55, speed = 1, side = 'R' }) => {
    const s = side, sx = sxOf(s);
    const res = {}; const ev = (n) => new Promise((r) => { res[n] = r; });
    const h = { taken: ev('taken'), showing: ev('showing'), shown: ev('shown'), released: ev('released'), landed: ev('landed'), done: ev('done') };
    const c = { held: false, done: false, fall: null, pos: V3(), quat: Q(), scale: 1, rel0: Q(), relTo: null, u: 0, off: V3(), offK: 0, landed: () => res.landed() };
    const topOf = (pos, quat, sc) => V3(0, CH / 2 * sc, 0).applyQuaternion(quat).add(pos);
    const frameFor = (cq, top, hint) => ({ p: top, q: pinchFrame(cq, hint) });
    const relOf = (f, cq) => f.q.clone().invert().multiply(cq);
    const medial = V3(-sx * 0.85, -0.05, 0.5).normalize();
    // pegar: a pinça na borda de cima da carta do leque, palma para baixo, dedos para dentro (o polegar fica na face)
    const pluck = () => { const k = card(); return frameFor(k.quat, topOf(k.pos, k.quat, k.scale), medial); };
    const up = (f, x, y, z) => ({ p: f.p.clone().add(V3(x, y, z)), q: f.q });
    let grab = null; const lift = V3();
    // a mão a caminho: chega com a pinça meio formada e o polegar afastado; ao soltar, a pinça se desfaz (sem abrir
    // os dedos em leque)
    const pinchH = rig.grips[s].pinch, handIn = handLerp(HANDS.relax, pinchH, 0.45), handOut = handLerp(pinchH, HANDS.relax, 0.75);
    handIn.t[0] -= 0.2;
    // saindo de perto da carta: a mão sobe e recua girando a meio caminho da pose de descanso (não fica pendurada)
    const offS = { p: V3(), q: Q() };
    const offFrom = (f, x, y, z) => { sockOfGoal(s, home[s], offS); offS.q.slerp(f.q, 0.5); offS.p.copy(f.p).add(tmp.set(x, y, z)); return offS; };
    // A carta presa gira junto com a mão: o polegar fica sempre na face dela. Por isso as poses de mostrar e de pousar
    // são da mesma família: de face para cima, com o topo (a borda presa) para o lado do rival, só mais ou menos
    // inclinada (theta, em torno da borda de longe). Mostrar = bem inclinada para a câmera e no alto; pousar = quase
    // deitada, encostando a borda de longe no tampo. A armadilha vai de pé (face para o rival) e deita para trás.
    const qEnd = to ? to.quat.clone() : Q_FACEUP.clone();
    const pEnd = to ? to.pos.clone() : vec(P.act.showAt, sx).setY(table.top);
    const topDir = V3(0, 1, 0).applyQuaternion(qEnd), axis = V3().crossVectors(topDir, UP).normalize();
    const contact = V3(0, -CH / 2, 0).applyQuaternion(qEnd).add(pEnd);
    const along = (cq) => V3(0, -1, 0).applyQuaternion(cq); // da borda presa para o corpo da carta
    const tilted = (th, at = contact) => { const q = Q().setFromAxisAngle(axis, th).multiply(qEnd); return { q, pos: at.clone().sub(V3(0, -CH / 2, 0).applyQuaternion(q)) }; };
    // dedos: de face para cima, a meio caminho entre o comprimento da carta e a direção do ombro até a casa (a mão
    // não precisa entortar no punho para chegar longe); um só para a ação toda, então a carta não gira entre os dedos
    const reachH = V3(contact.x - shoulder0[s].x, 0, contact.z - shoulder0[s].z).normalize();
    const hintDir = faceUp ? along(qEnd).setY(0).normalize().add(reachH).normalize() : medial;
    const hintFor = () => hintDir;
    const pinchAt = (r) => frameFor(r.q, topOf(r.pos, r.q, 1), hintFor(r.q));
    // pousar: a carta quase deitada (no máximo P.act.dropTilt), a borda presa erguida o bastante para a mão (de lado, em
    // pinça) não encostar no tampo; se nem assim dá, a mão solta a carta um pouco acima e ela cai deitando — medido
    // nos pontos da mão
    let th = faceUp ? 0.12 : 1.22, drop = 0;
    if (faceUp) {
      const need = table.top + GAP + 0.02, low = (t) => { const f = pinchAt(tilted(t)); return rig.handLow(s, f.p, f.q); };
      for (; th < P.act.dropTilt; th += 0.03) if (low(th) >= need) break;
      drop = Math.max(0, need - low(th));
    }
    const rr = tilted(th), rel = up(pinchAt(rr), 0, drop, 0), relRel = relOf(rel, rr.q);
    // mostrar: na frente do rival, a caminho da casa, bem inclinada para a câmera
    let shw = null, relShow = null;
    if (faceUp) {
      const c0 = vec(P.act.showAt, sx); if (sx * (pEnd.x - c0.x) > 0) c0.x += (pEnd.x - c0.x) * 0.35; // só puxa para o lado da mão
      const r = tilted(P.act.showTilt, c0); shw = pinchAt(r); relShow = relOf(shw, r.q);
    }
    // cotovelo: o de cada fase vale para o lado da mão; quanto mais o alvo cruza para o outro lado do corpo, mais
    // ele aponta para baixo (o "para fora e para trás" ficaria na linha do braço e jogaria o cotovelo no peito)
    const pole = (a, x = null) => { const p = vec(a, sx); return x === null ? p : p.normalize().lerp(POLE_CROSS, ease((-sx * x + 0.1) / 0.8)).normalize(); };
    const xShow = shw ? shw.p.x : null, xEnd = pEnd.x;
    // pegar: chega de lado e um pouco acima da borda (do lado da mão, sem passar por cima do leque), fecha a pinça e
    // puxa a carta para fora ao longo dela
    const keys = [
      { dur: 0.34, sock: () => up(pluck(), sx * 0.16, 0.08, -0.02), hand: handIn, pole: pole(P.act.pluck), arc: 0.05, lead: 1.3 },
      { dur: 0.14, sock: pluck, hand: pinchH, pole: pole(P.act.pluck), at: () => {
        const k = card(); grab = pluck(); rig.socket(s, sNow);
        c.quat.copy(k.quat); c.pos.copy(k.pos); c.scale = k.scale;
        c.rel0.copy(sNow.q).invert().multiply(k.quat);
        c.off.copy(topOf(k.pos, k.quat, k.scale)).sub(sNow.p).applyQuaternion(tq.copy(sNow.q).invert()); c.offK = 1;
        lift.set(0, 0.28, 0).applyQuaternion(k.quat).add(tmp.set(sx * 0.08, 0, 0.05));
        c.held = true; c.taken = true; res.taken();
      } },
      { dur: 0.24, sock: () => ({ p: grab.p.clone().add(lift), q: grab.q }), hand: pinchH, pole: pole(P.act.pluck) },
    ];
    if (faceUp) keys.push(
      { dur: 0.4, sock: () => shw, rel: relShow, pole: pole(P.act.show, xShow), hand: pinchH, at: () => res.showing() },
      { dur: Math.max(0.05, show), sock: () => up(shw, 0, 0.03, 0), rel: relShow, pole: pole(P.act.show, xShow), hand: pinchH, at: () => res.shown() },
    ); else { res.showing(); res.shown(); }
    if (to) keys.push(
      { dur: 0.36, sock: () => up(rel, 0, 0.26, -0.04), rel: relRel, pole: pole(P.act.place, xEnd), hand: pinchH, arc: 0.06 },
      { dur: 0.24, sock: () => rel, rel: relRel, pole: pole(P.act.place, xEnd), hand: pinchH, at: () => {
        c.held = false;
        const slip = c.pos.clone().sub(contact.clone().sub(V3(0, -CH / 2, 0).applyQuaternion(c.quat)));
        c.fall = { t: 0, dur: 0.14 + drop * 0.3, q0: c.quat.clone(), q1: qEnd, contact, slip, endPos: pEnd };
        res.released();
      } },
      { dur: 0.2, sock: () => offFrom(rel, 0, 0.22, -0.2), hand: handOut, pole: pole(P.act.place, xEnd) },
    ); else keys.push(
      { dur: 0.65, sock: () => up(shw, 0, 0.05, 0), rel: relShow, pole: pole(P.act.show, xShow), hand: pinchH, at: () => h.letGo() },
      { dur: 0.2, sock: () => offFrom(shw, 0, 0.12, -0.15), hand: handOut, pole: pole(P.act.show, xShow) },
    );
    keys.push({ dur: 0.45, arc: 0.25, lead: 1.6, at: () => res.done() });
    h.th = th; h.drop = drop; // (diagnóstico do laboratório)
    const a = { s, keys, i: 0, t: 0, speed, from: null, card: c, homeP: null };
    h.pose = (pos, quat) => { if (!c.held && !c.fall) return 0; pos.copy(c.pos); quat.copy(c.quat); return c.scale; };
    h.letGo = () => { if (!c.done) { c.done = true; c.held = false; c.fall = null; res.released(); res.landed(); } };
    // uma ação por mão: espera a anterior acabar
    chain[s] = chain[s].then(() => { acts[s] = a; return h.done; }).then(() => { if (acts[s] === a) acts[s] = null; });
    return h;
  };

  // tronco: inclinação, mais o quanto uma ação pede para alcançar (a diferença para o descanso da mão)
  const shoulder0 = { L: V3(), R: V3() };
  const need = (s, W) => {
    const S0 = shoulder0[s], dx = W.x - S0.x, dz = W.z - S0.z;
    return { yaw: P.reach.yaw * Math.atan2(dx, Math.max(0.3, dz)), lean: P.reach.lean * Math.max(0, Math.hypot(dx, dz) - P.reach.free) };
  };
  // folga do braço para a mesa (negativa = entra no tampo): o cotovelo, quando está em cima do tampo (perto da borda
  // a exigência cai aos poucos: atrás dela ele pode descer), e o antebraço no ponto em que cruza a borda
  // e do tronco: o cotovelo fica fora de uma elipse em volta do eixo quadril→pescoço (largura e fundura do corpo,
  // mais o raio do cotovelo), no referencial do tronco deste quadro (ele gira e se inclina)
  const cross = V3(), tA = V3(), tAx = V3(), tL = V3(), tF = V3(), tD = V3(); let tLen = 0;
  const torsoFrame = () => {
    if (!B.Torso || !B.Neck || !B.ShoulderL || !B.ShoulderR) return;
    B.Torso.getWorldPosition(tA); tLen = B.Neck.getWorldPosition(tAx).sub(tA).length(); tAx.normalize();
    B.ShoulderL.getWorldPosition(tL).sub(B.ShoulderR.getWorldPosition(tD)); tL.addScaledVector(tAx, -tL.dot(tAx)).normalize();
    tF.crossVectors(tL, tAx);
  };
  const armClear = (E, W) => {
    let c = E.y - (table.top + P.elbowGap - 1.5 * (1 - ease((E.z - table.edge + 1.0) / 0.55)));
    if ((E.z - table.edge) * (W.z - table.edge) < 0) c = Math.min(c, cross.copy(E).lerp(W, (table.edge - E.z) / (W.z - E.z)).y - table.top - P.edgeGap);
    if (tLen > 0) {
      const d = tD.subVectors(E, tA), hh = d.dot(tAx);
      if (hh > 0 && hh < tLen + 0.3) c = Math.min(c, (Math.hypot(d.dot(tL) / P.torso[0], d.dot(tF) / P.torso[1]) - 1) * P.torso[1]);
    }
    return c;
  };
  const qLean = Q(), qYaw = Q(), right = V3(), qOpp = Q();
  const solve = (t = 0, k = 0, dt = 0) => {
    let yaw = 0, extra = 0;
    for (const s of SIDES) {
      const a = acts[s]; if (!a?.homeP) continue;
      const n1 = need(s, goal[s].p), n0 = need(s, a.homeP); yaw += n1.yaw - n0.yaw; extra += Math.max(0, n1.lean - n0.lean);
    }
    yaw = THREE.MathUtils.clamp(yaw, -P.reach.maxYaw, P.reach.maxYaw) * (1 - k); extra = Math.min(P.reach.maxLean, extra) * (1 - k);
    const lean = P.lean + P.slump * k + extra;
    // a inclinação e o giro se dividem entre tronco e peito (em torno do eixo lateral do rival); respiração no peito
    opp.updateMatrixWorld(true); right.set(1, 0, 0).applyQuaternion(opp.getWorldQuaternion(qOpp));
    qYaw.setFromAxisAngle(UP, yaw * 0.5 * P.w);
    rig.turnWorld(B.Torso, qLean.setFromAxisAngle(right, lean * 0.5 * P.w).premultiply(qYaw));
    rig.turnWorld(B.Chest, qLean.setFromAxisAngle(right, (lean * 0.5 + Math.sin(t * 1.1) * 0.014 * (1 - k)) * P.w).premultiply(qYaw));
    torsoFrame();
    for (const s of SIDES) {
      const g = goal[s];
      diag[s] = rig.reach(s, { target: g.p, quat: g.q, pole: g.pole, w: P.w, clav: P.reach.clav * (1 - k), clear: k > 0.01 ? null : armClear, hold: dt > 0 ? diag[s]?.swivel ?? null : null, relax: dt * SWIVEL_RATE });
      rig.hand(s, g.hand, P.w);
    }
  };
  rig.update(0); baseGoals(0); solve();
  for (const s of SIDES) B[`UpperArm${s}`]?.getWorldPosition(shoulder0[s]);

  let head, faceU, headRest;
  const headBone = B.Head ?? B.Neck ?? null;
  // pivô invisível: duel.js gira este objeto (acenar, olhar); o tick passa o giro para o osso da cabeça
  const pivot = new THREE.Object3D();
  if (look.tv) {
    const tv = makeTvHead(); faceU = tv.face;
    opp.updateMatrixWorld(true);
    const hp = headBone ? headBone.getWorldPosition(V3()) : V3(0, 1.6, opp.position.z);
    tv.group.position.copy(opp.worldToLocal(hp.clone())); tv.group.position.y += 0.1;
    opp.add(tv.group); headRest = tv.group.position.clone();
    opp.updateMatrixWorld(true);
    headBone?.attach(tv.group); // a TV vai junto com o corpo
    head = pivot;
  } else {
    head = pivot;
    const v = (x) => ({ value: x });
    faceU = { uDead: v(0), uOn: v(1), uThink: v(0), uBlink: v(0), uLook: v(new THREE.Vector2()), uGlitch: v(0), uTalk: v(0), uMood: v(0) };
    opp.updateMatrixWorld(true);
    const hb = new THREE.Box3().expandByObject(skinPart ?? headParts[0], true);
    headRest = opp.worldToLocal(hb.getCenter(V3()));
    if (headBone && skinPart) dressHead(headBone, skinPart, hairPart, look);
  }
  // crachá preso no peito (vai junto com o corpo)
  const badge = mesh(new THREE.PlaneGeometry(0.4, 0.53), badgeMat);
  const cb = B.Chest ?? B.Torso; const cp = V3(); if (cb) cb.getWorldPosition(cp);
  badge.position.copy(opp.worldToLocal(cp.clone())).add(V3(-0.72, 0.55, 0.98)); badge.rotation.x = -0.22; opp.add(badge);
  opp.updateMatrixWorld(true);
  if (look.body === 'business_woman') { // o busto do corpo feminino é mais saliente: o crachá vem 10 cm para a frente e deita um pouco mais
    const wp = badge.getWorldPosition(V3()).add(V3(0, 0, 0.1)); badge.position.copy(opp.worldToLocal(wp)); badge.rotation.x -= 0.15;
    opp.updateMatrixWorld(true);
  }
  cb?.attach(badge);
  // cabeça: o pivô (que duel.js gira) passa para o osso. TV: o giro vai direto; pessoas: encaram o jogador e,
  // derrotadas, tombam para a frente. Numa ação, os olhos acompanham a mão (look = quanto, e para onde)
  const qh = Q(), eh = new THREE.Euler(), gaze = { w: 0, yaw: 0, pitch: 0 }, hpos = V3();
  const turnHead = (dead) => {
    if (!headBone) return;
    const r = head.rotation, w = gaze.w * (1 - dead);
    if (look.tv) eh.set(r.x + w * gaze.pitch * 0.6, r.y + w * gaze.yaw * 0.6, r.z);
    else eh.set(((r.x - 0.14) * 0.8 + LOOK_UP * (1 - dead)) * (1 - w) + w * gaze.pitch + dead * 0.55, r.y * 0.8 * (1 - w) + w * gaze.yaw, r.z * 0.8);
    headBone.quaternion.multiply(qh.setFromEuler(eh));
  };
  // Apoio na mesa, medido na malha deformada (sem chute):
  //  - vivo: a altura do punho que faz mãos e mangas encostarem no tampo sem atravessá-lo; e o leque alto o
  //    bastante para o braço esquerdo não encostar;
  //  - derrotado: quanto o tronco pode cair até encostar na borda (cada corpo tem o seu limite) e a altura das mãos.
  // A orientação das mãos é fixa no mundo, então uma medida por pose vale para sempre. Chamar de novo após mudar a pose.
  const over = (p) => p.z > table.edge; // só o que está em cima do tampo
  const tvLow = () => (look.tv ? new THREE.Box3().setFromObject(headBone ?? opp, true).min.y : Infinity);
  const at = (k) => { rig.update(0); baseGoals(k); solve(0, k); head.rotation.set(0.14, 0, 0); turnHead(k); opp.updateMatrixWorld(true); };
  const drop = (re = ARMS_ON_TABLE) => { const low = rig.lowest(re, over); return Number.isFinite(low) ? table.top + GAP - low : 0; };
  // a mão em repouso encosta de verdade: a palma (o pé da mão) no tampo; cada dedo dobra até a ponta encostar e o
  // polegar desce até deitar; o antebraço passa pela borda com a folga do punho da manga (o cotovelo sobe o que
  // precisar). Tudo por bisseção, medido nos vértices.
  const fingerRe = (f, s) => new RegExp(`^${f}[234]${s}$`), thumbRe = (s) => new RegExp(`^Thumb[123]${s}$`);
  const bisect = (lo, hi, set, low) => { // low(u) desce quando u cresce; acha u com low(u) = tampo + GAP
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; set(m); at(0); if (low() > table.top + GAP) lo = m; else hi = m; }
    set(lo); return lo;
  };
  const restFit = () => {
    for (const s of SIDES) handCopy(HANDS.flat, restHand[s]);
    at(0); pose.hand[1] += drop(PALM);
    // o punho da manga: a folga do antebraço na borda cresce até ele não encostar (o raio da manga, medido)
    for (let i = 0; i < 5; i++) {
      at(0); const cuff = rig.lowest(/^LowerArm[LR]$/, over);
      if (!(cuff < table.top + GAP + BREATH)) break;
      P.edgeGap += (table.top + GAP + BREATH - cuff) * 1.2;
    }
    at(0); pose.hand[1] += drop(PALM);
    FINGERS.forEach((f, i) => {
      for (const s of SIDES) {
        const b = HANDS.flat.f[i];
        bisect(-0.6, 1.4, (u) => { restHand[s].f[i] = [b[0] + u * 0.35, b[1] + u * 0.5, b[2] + u * 0.3]; }, () => rig.lowest(fingerRe(f, s), over));
      }
    });
    for (const s of SIDES) bisect(-0.7, 0.6, (u) => { restHand[s].t[1] = u; }, () => rig.lowest(thumbRe(s), over));
  };
  const plant = () => {
    const keep = st.hold; st.hold = 0;
    restFit();
    st.hold = 1; at(0); pose.grip[1] += Math.max(0, drop(LEFT_ARM)); st.hold = 0;
    let a = 0, b = SLUMP_MAX;
    for (let i = 0; i < 7; i++) {
      pose.slump = (a + b) / 2; at(1);
      if (Math.min(rig.lowest(TRUNK, over), tvLow()) >= table.top + GAP) a = pose.slump; else b = pose.slump;
    }
    pose.slump = a; at(1); pose.deadLift += drop();
    st.hold = keep;
    head.rotation.set(0, 0, 0); rig.update(0); baseGoals(0); solve();
  };
  plant();
  // o leque deste quadro: a pinça da mão esquerda agora e o quanto ela está fora do plano (as cartas vão com a mão)
  const fanNow = { p: V3(), q: Q(), dev: Q() };
  const fanTrack = () => { rig.socket('L', fanNow); fanGoal(gFan); fanNow.dev.copy(fanNow.q).multiply(qa.copy(fanPlan.q).invert()); };
  const qa = Q(), qb = Q(), ea = new THREE.Euler(), ZAX = V3(0, 0, 1), flat = V3();
  fanTrack();
  let last = null;
  return {
    group: opp, head, face: faceU, bones: B, rig, pose, plant, baseY, headRest, tv: !!look.tv, diag,
    fanScale: P.fan.scale,
    /** quantas cartas o rival tem na mão: com alguma, a mão esquerda segura o leque; sem nenhuma, volta ao tampo */
    holdCards(n) { st.cards = n; },
    /** Lugar (pos, quat no mundo) da carta i de n no leque que o rival segura. Na derrota as cartas caem na mesa. */
    fanSlot(i, n, pos, quat) {
      const f = P.fan, k = (n - 1) / 2 - i, step = n > 1 ? Math.min(f.step, f.arc / (n - 1)) : 0, phi = k * step;
      // giram em volta do pé do leque (a pinça), de costas para o jogador; o leque inteiro segue a mão. A última (a
      // mais nova) fica na ponta do lado da mão direita, que é a que tira as cartas
      quat.copy(fanNow.dev).multiply(qFan).multiply(qb.setFromAxisAngle(ZAX, phi));
      pos.set(0, f.r, 0).applyQuaternion(quat).add(fanNow.p); pos.z += i * 0.004;
      if (st.slump > 0.001) { // derrotado: o leque cai, de face para baixo, na frente dele
        const e = ease(st.slump * 1.4);
        flat.set(k * 0.22, table.top + 0.012 + i * 0.003, table.edge + 0.95 + Math.abs(k) * 0.03);
        pos.lerp(flat, e); quat.slerp(qa.setFromEuler(ea.set(Math.PI / 2, 0, -phi * 0.6)), e);
      }
      return pos;
    },
    playCard,
    /** alguma mão no meio de uma ação? */
    busy() { return !!(acts.L || acts.R); },
    // a cada quadro: animação de base, alvos das mãos (mesa, leque, ação), IK, cartas presas e a cabeça
    tick(t) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
      rig.update(dt);
      opp.updateMatrixWorld(true);
      st.slump += (faceU.uDead.value - st.slump) * Math.min(1, dt * 1.6);
      st.hold += ((st.cards > 0 ? 1 : 0) - st.hold) * Math.min(1, dt * 3);
      baseGoals(st.slump);
      for (const s of SIDES) if (acts[s] && !stepAct(acts[s], dt)) { acts[s].homeP = null; }
      // a mão direita, depois de pegar a carta, passa para o lado do leque: a esquerda sobe e recua até a direita voltar
      // (no pegar o leque fica onde está)
      const aR = acts.R, crossing = aR?.card?.taken ? ease((goal.R.p.x - P.grip[0] + 0.5) / 0.6) : 0;
      st.yieldK += (crossing - st.yieldK) * Math.min(1, dt * 4);
      if (st.yieldK > 0.001) goal.L.p.add(tmp.set(...P.fanYield).multiplyScalar(st.yieldK * st.hold * (1 - st.slump)));
      solve(t, st.slump, dt);
      for (const s of SIDES) if (acts[s]) cardStep(acts[s], dt);
      // o leque segue a pinça esquerda
      fanTrack();
      // os olhos acompanham a mão que age
      const a = acts.R ?? acts.L;
      if (a?.card && !a.card.done) {
        headBone?.getWorldPosition(hpos); rig.socket(a.s, sNow);
        const d = sNow.p.sub(hpos);
        gaze.yaw = Math.atan2(d.x, Math.max(0.2, d.z)) * 0.7; gaze.pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z)) * 0.75;
      }
      gaze.w += ((a?.card && !a.card.done ? 0.85 : 0) - gaze.w) * Math.min(1, dt * 4);
      turnHead(st.slump);
    },
  };
}

// mangas: o Formal Woman vem com os braços de fora. Os triângulos do braço (pelo peso dos ossos) ganham o tecido do
// terno, e a faixa perto do punho vira o punho da camisa; as mãos continuam de pele.
export function sleeves(part) {
  const g = part.geometry, idx = g.index, sI = g.attributes.skinIndex, sW = g.attributes.skinWeight, bones = part.skeleton.bones;
  if (!idx) return;
  const ARM = /^(UpperArm|LowerArm|Shoulder)[LR]$/, HAND = /^(Wrist|Thumb|Index|Middle|Ring|Pinky)\d?[LR]$/;
  const arm = new Float32Array(sI.count), hand = new Float32Array(sI.count);
  for (let i = 0; i < sI.count; i++) for (let k = 0; k < 4; k++) {
    const w = sW.getComponent(i, k), n = bones[sI.getComponent(i, k)]?.name ?? '';
    if (ARM.test(n)) arm[i] += w; else if (HAND.test(n)) hand[i] += w;
  }
  const groups = [[], [], []]; // pele, manga, punho
  for (let t = 0; t < idx.count; t += 3) {
    const v = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const a = (arm[v[0]] + arm[v[1]] + arm[v[2]]) / 3, h = Math.max(hand[v[0]], hand[v[1]], hand[v[2]]);
    groups[a + h < 0.5 ? 0 : h < 0.2 ? 1 : h < 0.55 ? 2 : 0].push(...v);
  }
  if (!groups[1].length) return;
  const geo = g.clone(); geo.setIndex(groups.flat()); geo.clearGroups();
  let at = 0; groups.forEach((gr, i) => { geo.addGroup(at, gr.length, i); at += gr.length; });
  const skin = part.material, cloth = (col) => { const m = skin.clone(); m.name = 'Sleeve'; m.color.set(col); return m; };
  part.geometry = geo; part.material = [skin, cloth(SUIT), cloth(SHIRT)];
}

// corta o cabelo longo da Formal Woman: tudo abaixo da linha de corte sobe até ela (chanel na altura do queixo;
// preso na altura das orelhas, mais rente à cabeça). Mexe numa cópia da malha, na pose de origem.
export function cutHair(hair, skin, style) {
  hair.updateMatrixWorld(true); skin.updateMatrixWorld(true);
  const v = V3(), sb = new THREE.Box3(), sp = skin.geometry.attributes.position;
  for (let i = 0; i < sp.count; i++) sb.expandByPoint(v.fromBufferAttribute(sp, i).applyMatrix4(skin.matrixWorld));
  const low = sb.min.y, H = sb.max.y - low, cc = sb.getCenter(V3());
  const cut = style === 'bob' ? low + H * 0.2 : low + H * 0.55;
  hair.geometry = hair.geometry.clone();
  const p = hair.geometry.attributes.position, Mw = hair.matrixWorld, Mi = Mw.clone().invert();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(Mw);
    if (v.y < cut) {
      v.y = cut + (v.y - cut) * 0.06;
      if (style === 'tied') { v.x = cc.x + (v.x - cc.x) * 0.88; v.z = cc.z + (v.z - cc.z) * 0.88; }
    }
    v.applyMatrix4(Mi); p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true; hair.geometry.computeVertexNormals(); hair.geometry.computeBoundingSphere();
}

// ───────── peças do rosto ─────────
// Barba, bigode, óculos e coque são montados no espaço do osso da cabeça (y para cima, z para a frente) e presos a
// ele: acompanham qualquer movimento. A barba e o bigode são cascas que seguem a superfície do rosto: raios
// lançados de fora para dentro contra a malha da pele acham o rosto, e a casca sai dele com espessura.
const U = 1e-4; // unidade do espaço do osso da cabeça (a cabeça tem ~21 U de largura e ~33 U de altura)
function faceProbe(skin, bone) {
  skin.updateMatrixWorld(true); bone.updateMatrixWorld(true);
  const pos = skin.geometry.attributes.position, arr = new Float32Array(pos.count * 3), v = V3(), toLocal = bone.matrixWorld.clone().invert();
  for (let i = 0; i < pos.count; i++) { skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld).applyMatrix4(toLocal); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); if (skin.geometry.index) geo.setIndex(skin.geometry.index);
  const probe = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); probe.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), R = 40 * U;
  return {
    /** ponto do rosto na direção θ (em torno do eixo vertical; 0 = frente, + = lado esquerdo dele) e altura y */
    around(theta, y) { ray.set(V3(Math.sin(theta) * R, y, Math.cos(theta) * R), V3(-Math.sin(theta), 0, -Math.cos(theta))); return ray.intersectObject(probe, false)[0]?.point ?? null; },
    /** ponto do rosto visto de frente, em (x, y) */
    front(x, y) { ray.set(V3(x, y, R), V3(0, 0, -1)); return ray.intersectObject(probe, false)[0]?.point ?? null; },
    dispose() { geo.dispose(); },
  };
}
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/**
 * Casca sobre o rosto: grade em θ × y; cover(θ, y) diz se o ponto tem pelo; thick(θ, y) a espessura (em U);
 * drop(θ, y) quanto a ponta cai (barba pendendo do queixo). Faces de cima e paredes nas bordas (fecha o volume).
 */
function faceShell(probe, { th, ys, cover, thick, drop = () => 0, color }) {
  const nT = th.length, nY = ys.length, P = [], cols = [];
  const pt = (i, j, out) => { const s = probe.around(th[i], ys[j]); if (!s) return null; const r = V3(s.x, 0, s.z).normalize(); return { in: s.clone().addScaledVector(r, -0.3 * U), out: s.clone().addScaledVector(r, (out ?? 1) * thick(th[i], ys[j]) * U).add(V3(0, -drop(th[i], ys[j]) * U, 0)) }; };
  const G = []; for (let i = 0; i < nT; i++) { G[i] = []; for (let j = 0; j < nY; j++) G[i][j] = pt(i, j); }
  const on = (i, j) => i >= 0 && j >= 0 && i < nT - 1 && j < nY - 1 && G[i][j] && G[i + 1][j] && G[i][j + 1] && G[i + 1][j + 1] && cover((th[i] + th[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
  const base = new THREE.Color(color), c = new THREE.Color();
  const quad = (a, b, cc, d, tone) => { P.push(a, b, cc, a, cc, d); c.copy(base).multiplyScalar(tone); for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b); };
  for (let i = 0; i < nT - 1; i++) for (let j = 0; j < nY - 1; j++) {
    if (!on(i, j)) continue;
    const a = G[i][j], b = G[i + 1][j], cc = G[i + 1][j + 1], d = G[i][j + 1], tone = 0.82 + 0.3 * Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1);
    quad(a.out, b.out, cc.out, d.out, tone);
    // paredes onde a casca acaba
    if (!on(i, j - 1)) quad(a.in, b.in, b.out, a.out, tone * 0.8);
    if (!on(i, j + 1)) quad(d.out, cc.out, cc.in, d.in, tone * 0.8);
    if (!on(i - 1, j)) quad(a.in, a.out, d.out, d.in, tone * 0.8);
    if (!on(i + 1, j)) quad(b.out, b.in, cc.in, cc.out, tone * 0.8);
  }
  if (!P.length) return null;
  const geo = new THREE.BufferGeometry().setFromPoints(P);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const m = mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })); m.castShadow = true;
  return m;
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * k / n);
const DEG = Math.PI / 180;

/** peças do rosto das pessoas: skin = malha da pele (para achar o rosto); hairPart = malha do cabelo */
export function dressHead(bone, skin, hairPart, look) {
  const parts = new THREE.Group(), probe = faceProbe(skin, bone);
  const dark = (col) => new THREE.Color(col).multiplyScalar(0.75);
  if (look.beard) { // barba cheia: queixo, maxilar, costeletas e bigode, com a boca aberta no meio
    const m = faceShell(probe, {
      th: steps(-96 * DEG, 96 * DEG, 16), ys: steps(-1.2 * U, 9 * U, 9),
      cover: (t, y) => {
        const a = Math.abs(t) / DEG;
        if (a < 17 && y > 2.6 * U && y < 3.7 * U) return false;          // boca
        if (y < 4.0 * U) return true;                                     // queixo e maxilar
        if (y < 5.2 * U) return a < 40 || a > 52;                         // bigode e bochechas
        return a > 62 && a < 86 && y < 9 * U;                             // costeletas (na frente das orelhas)
      },
      thick: (t, y) => 0.9 + 1.0 * smooth(4 * U, 0, y) + 0.3 * smooth(40 * DEG, 0, Math.abs(t)),
      drop: (t, y) => 1.4 * smooth(1.5 * U, -1.2 * U, y) * smooth(70 * DEG, 0, Math.abs(t)),
      color: dark(look.beard),
    });
    if (m) parts.add(m);
  }
  if (look.mustache) { // bigode cheio, caindo nas pontas
    const m = faceShell(probe, {
      th: steps(-44 * DEG, 44 * DEG, 10), ys: steps(2.4 * U, 5.4 * U, 5),
      cover: (t, y) => { const a = Math.abs(t) / DEG; return a < 40 && y > (a > 24 ? 2.4 * U : 3.7 * U); },
      thick: (t) => 1.3 - 0.5 * smooth(0, 40 * DEG, Math.abs(t)),
      color: dark(look.mustache),
    });
    if (m) parts.add(m);
  }
  if (look.glasses) { // armação retangular: aros, ponte e hastes até as orelhas
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.glasses), roughness: 0.35, metalness: 0.2 }), t = 0.6 * U, Zax = V3(0, 0, 1);
    const bar = (a, b) => {
      const g = mesh(new THREE.BoxGeometry(t, t, a.distanceTo(b) + t), mat);
      g.position.copy(a).add(b).multiplyScalar(0.5); g.quaternion.setFromUnitVectors(Zax, b.clone().sub(a).normalize()); g.castShadow = true; parts.add(g); return g;
    };
    const y = 11 * U, lw = 4.6 * U, lh = 2.6 * U, nose = probe.front(0, y), zF = Math.max(nose?.z ?? 12 * U, 12 * U) + 0.5 * U;
    for (const sx of [-1, 1]) {
      const cx = sx * 3.4 * U, x0 = cx - lw / 2, x1 = cx + lw / 2;
      const c = [V3(x0, y + lh / 2, zF), V3(x1, y + lh / 2, zF), V3(x1, y - lh / 2, zF), V3(x0, y - lh / 2, zF)];
      // o lado de fora do aro recua um pouco, acompanhando o rosto
      const outer = sx > 0 ? [1, 2] : [0, 3]; outer.forEach((k) => { c[k].z -= 1.0 * U; });
      for (let k = 0; k < 4; k++) bar(c[k], c[(k + 1) % 4]);
      // haste: do canto de fora até a orelha
      const hinge = c[outer[0]].clone(), ear = probe.around(sx * 88 * DEG, y + 0.5 * U) ?? V3(sx * 10.5 * U, y, 0);
      bar(hinge, V3(ear.x + sx * 0.5 * U, y + 0.6 * U, ear.z - 1.5 * U));
    }
    bar(V3(-1.1 * U, y + 0.5 * U, zF), V3(1.1 * U, y + 0.5 * U, zF)); // ponte
  }
  if (look.style === 'tied' && hairPart) { // coque alto atrás da cabeça
    const g = new THREE.IcosahedronGeometry(5.2 * U, 1), m = mesh(g, new THREE.MeshStandardMaterial({ color: dark(look.hair), flatShading: true, roughness: 0.9, metalness: 0 }));
    m.position.set(0, 21 * U, -14 * U); m.scale.set(1, 0.85, 0.9); m.castShadow = true; parts.add(m);
  }
  probe.dispose();
  bone.add(parts);
}

// ───────── a cabeça de TV ─────────
// tela (em unidades locais do modelo): centro x/y, largura, altura, z da frente
const TV = { key: 'Television_01', scale: 4.4, screen: [-0.062, 0.243, 0.372, 0.3, 0.2], bulge: 0.018 };
export function makeTvHead() {
  const H = TV, group = new THREE.Group();
  const tv = model(H.key); tv.scale.setScalar(H.scale); group.add(tv);
  tune(tv, (m) => { m.envMapIntensity = 0.6; m.color.multiplyScalar(0.9); });
  const [sx, sy, sw, shh, sz] = H.screen, faceMat = faceMaterial();
  const screen = mesh(bulged(sw * H.scale, shh * H.scale, H.bulge * H.scale), faceMat); screen.position.set(sx * H.scale, sy * H.scale, sz * H.scale);
  const glass = mesh(bulged(sw * H.scale, shh * H.scale, H.bulge * H.scale * 1.1), glassMaterial()); glass.position.copy(screen.position); glass.position.z += 0.01;
  group.add(screen, glass);
  const neck = cyl(0.26, 0.32, 0.5, 12, M(0x3a403c)); neck.position.y = -0.2; group.add(neck);
  const plateR = cyl(0.62, 0.72, 0.1, 18, M(0x2a2620)); plateR.position.y = 0.0; group.add(plateR);
  [[-0.5, 0x15181a], [0.42, 0x15181a], [0.08, 0x6d1410]].forEach(([x, c], i) => {
    const zb = -0.9 - i * 0.05, curve = new THREE.CatmullRomCurve3([V3(x, 0.9, zb), V3(x * 1.3, 0.2, zb - 0.45), V3(x * 0.9, -0.5, zb - 0.1), V3(x * 0.5, -1.0, -0.35)]);
    group.add(mesh(new THREE.TubeGeometry(curve, 14, 0.04, 6), M(c)));
  });
  shadow(group); screen.castShadow = false; glass.castShadow = false;
  return { group, face: faceMat.uniforms };
}
function bulged(w, h, depth) {
  const g = new THREE.PlaneGeometry(w, h, 18, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2); p.setZ(i, depth * (1 - x * x) * (1 - y * y)); }
  g.computeVertexNormals();
  return g;
}
function faceMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform, uGlitch: { value: 0 }, uMood: { value: 0 }, uTalk: { value: 0 }, uBlink: { value: 0 }, uThink: { value: 0 },
      uLook: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(...T.face) }, uOn: { value: 1 }, uDead: { value: 0 }, tDigits: { value: GR.digitAtlas() },
      uBase: { value: V3(0.012, 0.035, 0.018) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime, uGlitch, uMood, uTalk, uBlink, uOn, uDead, uThink; uniform vec2 uLook; uniform vec3 uColor, uBase; uniform sampler2D tDigits;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float bx(vec2 p, vec2 b){ vec2 d = abs(p) - b; return step(max(d.x, d.y), 0.0); }
      // "refinamento de dados": grade de dígitos que treme e incha perto de um foco móvel
      float digits(vec2 uv){
        vec2 gridN = vec2(12.0, 8.0), gp = uv * gridN, id = floor(gp), f = fract(gp);
        float h = hash(id * 1.37 + 3.1);
        vec2 off = vec2(sin(uTime * 1.7 + h * 40.0), cos(uTime * 1.3 + h * 23.0)) * 0.11;
        vec2 focus = vec2(0.5 + 0.32 * sin(uTime * 0.7), 0.5 + 0.26 * cos(uTime * 0.53)) * gridN;
        float bump = smoothstep(2.8, 0.0, distance(id + 0.5, focus));
        vec2 q = (f - 0.5 - off) / (0.78 + bump * 0.7) + 0.5;
        float d = floor(hash(id + floor(uTime * 0.3 + h * 4.0)) * 10.0);
        float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
        return texture2D(tDigits, vec2((d + clamp(q.x, 0.02, 0.98)) / 10.0, clamp(q.y, 0.0, 1.0))).r * inside * (0.5 + bump);
      }
      void main(){
        vec2 uv = vUv;
        float row = floor(uv.y * 48.0);
        uv.x += (hash(vec2(row, floor(uTime * 30.0))) - 0.5) * uGlitch * 0.35;
        uv.y += step(0.985, hash(vec2(floor(uTime * 9.0), 3.0))) * 0.03 * (1.0 + uGlitch * 3.0);
        vec2 g = vec2(72.0, 54.0), cell = fract(uv * g);
        vec2 p = (floor(uv * g) + 0.5) / g * 2.0 - 1.0; p.x *= 1.33;
        float v = 0.0, eh = mix(0.2, 0.02, uBlink);
        for (int i = 0; i < 2; i++) {
          float sx = i == 0 ? -1.0 : 1.0;
          vec2 q = p - vec2(sx * 0.52, 0.2);
          float cut = q.y - 0.17 + (sx * q.x) * uMood * 1.1 + max(uMood, 0.0) * 0.13;
          float eye = bx(q, vec2(0.22, eh)) * step(cut, 0.0);
          float pupil = bx(q - uLook * vec2(0.1, 0.07), vec2(0.075, min(eh, 0.1)));
          if (uDead > 0.5) { eye = step(abs(abs(q.x) - abs(q.y)), 0.045) * bx(q, vec2(0.2)); pupil = 0.0; }
          v = max(v, eye * (1.0 - pupil));
        }
        float curve = -uMood * 0.35 * (p.x * p.x) + sin(p.x * 11.0 + uTime * 22.0) * 0.07 * uTalk;
        float my = -0.48 + curve + max(uMood, 0.0) * 0.06;
        v = max(v, step(abs(p.y - my), 0.035 + 0.07 * uTalk) * step(abs(p.x), 0.42));
        v = mix(v, digits(uv), uThink * (1.0 - uDead));
        vec2 a = abs(p) - vec2(1.12, 0.84);
        float corner = step(abs(a.x), 0.015) * step(-0.16, a.y) * step(a.y, 0.0) + step(abs(a.y), 0.015) * step(-0.16, a.x) * step(a.x, 0.0);
        v = max(v, corner * 0.6);
        v = max(v, bx(p - vec2(-1.02, -0.72), vec2(0.035, 0.05)) * step(0.5, fract(uTime * 1.2)) * 0.8);
        float dotMask = smoothstep(0.08, 0.3, cell.x) * smoothstep(0.08, 0.3, cell.y);
        vec3 col = uBase + uColor * v * (0.55 + 0.45 * dotMask);
        col = mix(col, uBase + vec3(1.0, 0.3, 0.2) * v * (0.55 + 0.45 * dotMask), clamp(uMood, 0.0, 1.0) * 0.85 * (1.0 - uThink));
        col *= 0.86 + 0.14 * sin(vUv.y * 260.0 + uTime * 5.0);
        col += hash(vUv * 240.0 + uTime) * 0.04 * (1.0 + uGlitch * 8.0);
        vec2 e = abs(vUv - 0.5) * 2.0; float corners = 1.0 - smoothstep(0.86, 1.0, max(e.x, e.y)) * 0.0 - smoothstep(1.25, 1.42, length(e * e)) ;
        col *= (smoothstep(0.95, 0.25, length(vUv - 0.5)) * 0.5 + 0.6) * clamp(corners, 0.0, 1.0);
        gl_FragColor = vec4(col * uOn * 2.3, 1.0);
      }`,
  });
}
function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; void main(){
      float streak = smoothstep(0.12, 0.0, abs(vUv.x * 0.8 + vUv.y - 1.25)) * 0.14 + smoothstep(0.05, 0.0, abs(vUv.x * 0.8 + vUv.y - 1.42)) * 0.09;
      gl_FragColor = vec4(vec3(0.85, 1.0, 0.95) * streak, 1.0); }`,
  });
}
