// Mão: dedos com eixos anatômicos, formas de mão em ângulos de articulação e a pinça que segura a carta.
//
// Cada dedo tem quatro ossos no rig: metacarpo (1), falange proximal (2), média (3) e distal (4). As juntas são
// MCP (entre 1 e 2: flexão + abdução), PIP (2–3) e DIP (3–4). O polegar tem três: metacarpo (CMC: adução para o
// indicador + oposição para a palma), falange proximal (MCP) e distal (IP). Os eixos saem da geometria na pose zero
// (mão pendurada, palma para a coxa): flexão = gira o osso para o lado da palma; abdução + = para o lado do polegar.
// Uma forma de mão é só um punhado de ângulos (radianos):
//   f: [[mcp, pip, dip] × indicador, médio, anelar, mínimo], abd: [4] (0 = dedos paralelos), cup (arco da palma),
//   t: [adução CMC, oposição CMC, MCP, IP] do polegar.
// Acoplamento: na mão relaxada e nas pegadas a DIP acompanha ~2/3 da PIP (o mesmo tendão flexor profundo passa
// pelas duas; Hahn et al. 1995) — as formas abaixo seguem essa razão.
//
// A carta vai numa pinça lateral ("key pinch"): a polpa do polegar aperta a carta contra o lado do indicador
// dobrado — é como se segura um cartão ou uma chave. O polegar é resolvido para cada corpo (o tamanho da mão muda),
// e a pinça vira um referencial preso ao osso da mão: origem no meio da carta, z = normal da carta (do polegar para
// o indicador), x = para onde os dedos apontam.
import * as THREE from 'three';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const _q1 = Q(), _q2 = Q(), _v1 = V3(), _m1 = new THREE.Matrix4();
export const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
export const CARD_THICK = 0.0006; // cartolina (m)

const shape = (f, abd, cup, t) => ({ f, abd, cup, t });
const dip = (mcp, pip) => [mcp, pip, pip * 2 / 3];
/** formas de mão */
export const SHAPES = {
  // esticada (pose zero com os dedos juntos)
  flat: shape([dip(0.02, 0.06), dip(0.02, 0.06), dip(0.03, 0.07), dip(0.04, 0.08)], [0.04, 0, -0.04, -0.08], 0, [0.1, -0.3, 0.05, 0.05]),
  // relaxada (postura de repouso: a cascata de flexão cresce do indicador para o mínimo)
  relax: shape([dip(0.22, 0.38), dip(0.28, 0.45), dip(0.34, 0.5), dip(0.4, 0.55)], [0.08, 0, -0.08, -0.16], 0.06, [0.15, 0.15, 0.15, 0.12]),
  // aberta para pegar (máxima abertura do "reach-to-grasp")
  open: shape([dip(0.08, 0.12), dip(0.1, 0.14), dip(0.12, 0.16), dip(0.14, 0.18)], [0.14, 0, -0.12, -0.24], 0, [-0.25, 0.05, 0.05, 0.05]),
  // pinça lateral: indicador dobrado (a falange média vira apoio), os outros fechados por baixo
  pinch: shape([dip(1.25, 1.15), dip(1.4, 1.35), dip(1.45, 1.4), dip(1.45, 1.4)], [0, 0, 0, 0], 0.12, [0.2, 0.3, 0.3, 0.24]),
  // segurando o leque: dedos atrás das cartas, polegar na frente
  fan: shape([dip(0.55, 0.45), dip(0.75, 0.6), dip(0.95, 0.75), dip(1.1, 0.85)], [0.05, 0, -0.05, -0.1], 0.1, [0.25, 0.45, 0.2, 0.15]),
  // gestos do rival (falas, 15/12/2026): indicador esticado apontando; punho cerrado
  point: shape([dip(0.02, 0.05), dip(1.45, 1.4), dip(1.5, 1.45), dip(1.5, 1.45)], [0.02, 0, 0, 0], 0.12, [0.35, 0.55, 0.45, 0.3]),
  fist: shape([dip(1.45, 1.4), dip(1.5, 1.45), dip(1.5, 1.45), dip(1.5, 1.45)], [0, 0, 0, 0], 0.15, [0.45, 0.65, 0.55, 0.35]),
};
export function shapeLerp(a, b, u, o = { f: [[], [], [], []], abd: [], cup: 0, t: [] }) {
  for (let i = 0; i < 4; i++) { for (let j = 0; j < 3; j++) o.f[i][j] = a.f[i][j] + (b.f[i][j] - a.f[i][j]) * u; o.abd[i] = a.abd[i] + (b.abd[i] - a.abd[i]) * u; }
  for (let j = 0; j < 4; j++) o.t[j] = a.t[j] + (b.t[j] - a.t[j]) * u;
  o.cup = a.cup + (b.cup - a.cup) * u;
  return o;
}
export const shapeCopy = (a) => shapeLerp(a, a, 0);

/** raio de um segmento da malha em volta da reta a→b (vértices com peso dominante no osso), percentil 70 */
function segmentRadius(root, bone, a, b) {
  const ab = b.clone().sub(a), L2 = ab.lengthSq(), ds = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const idx = m.skeleton.bones.indexOf(bone); if (idx < 0) return;
    const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes;
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === idx) w += sw.getComponent(i, k);
      if (w < 0.6) continue;
      m.getVertexPosition(i, _v1).applyMatrix4(m.matrixWorld);
      const t = _v1.clone().sub(a).dot(ab) / L2; if (t < 0.15 || t > 0.85) continue;
      ds.push(_v1.distanceTo(a.clone().addScaledVector(ab, t)));
    }
  });
  ds.sort((x, y) => x - y);
  return ds.length ? ds[Math.floor(ds.length * 0.7)] : 0.01;
}

export class Hand {
  /**
   * Com o corpo na pose zero. @param {import('./joints.js').Joints} J @param {'L'|'R'} side
   */
  constructor(J, side) {
    this.J = J; this.side = side;
    const B = J.bones, W = (b) => J.root.worldToLocal(b.getWorldPosition(V3()));
    J.root.updateMatrixWorld(true);
    const n = V3(side === 'R' ? 1 : -1, 0, 0), r = V3(0, 0, 1); // palma e lado do polegar, na pose zero
    this.n0 = n; this.r0 = r;
    const toLocal = (b, ax) => ax.clone().applyQuaternion(J.zeroWorld(b).clone().invert()).normalize();
    const zeroLocal = (b) => J.zeroWorld(b.parent).clone().invert().multiply(J.zeroWorld(b));
    this.wrist = B[`Wrist${side}`];
    // dedos
    this.fingers = FINGERS.map((f) => {
      const bs = [1, 2, 3, 4].map((k) => B[`${f}${k}${side}`]); if (bs.some((b) => !b)) return null;
      const dir = (k) => (k < 3 ? W(bs[k + 1]).sub(W(bs[k])) : W(bs[3]).sub(W(bs[2]))).normalize();
      const flexAx = (k) => V3().crossVectors(dir(k), n).normalize();
      return {
        name: f, bones: bs, z: bs.map(zeroLocal),
        meta: toLocal(bs[0], flexAx(0)),
        flex: [1, 2, 3].map((k) => toLocal(bs[k], flexAx(k))),
        abd: toLocal(bs[1], V3(-1, 0, 0)), // + = para o lado do polegar (mesmo sentido nos dois lados)
        dir: dir(1),
      };
    });
    // abdução que deixa cada dedo paralelo ao médio (o T-pose do arquivo abre os dedos em leque)
    const flat = (v) => v.clone().addScaledVector(n, -v.dot(n)).normalize();
    const vm = flat(this.fingers[1].dir), radial = V3(-1, 0, 0);
    for (const F of this.fingers) { const v = flat(F.dir); F.par = -Math.atan2(V3().crossVectors(vm, v).dot(radial), v.dot(vm)); }
    // polegar
    const tb = [1, 2, 3].map((k) => B[`Thumb${k}${side}`]);
    if (tb.every(Boolean)) {
      const tdir = (k) => (k < 2 ? W(tb[k + 1]).sub(W(tb[k])) : W(tb[2]).sub(W(tb[1]))).normalize();
      const IN = n.clone().addScaledVector(r, -0.8).normalize(); // para a palma e para o indicador
      this.thumb = {
        bones: tb, z: tb.map(zeroLocal),
        add: toLocal(tb[0], V3().crossVectors(tdir(0), r.clone().negate()).normalize()),
        opp: toLocal(tb[0], V3().crossVectors(tdir(0), n).normalize()),
        flex: tb.map((b, k) => toLocal(b, V3().crossVectors(tdir(k), IN).normalize())),
        inLocal: toLocal(tb[2], IN), dirLocal: toLocal(tb[2], tdir(2)),
      };
    }
    this.grip = null;
    this.cur = shapeCopy(SHAPES.relax);
  }

  /** escreve uma forma de mão nos ossos (os dedos ficam em relação à mão, então vale com o braço em qualquer pose) */
  set(s) {
    this.cur = s;
    const meta = [0, 0, s.cup * 0.5, s.cup];
    this.fingers.forEach((F, i) => {
      if (!F) return;
      const [b0, b1, b2, b3] = F.bones;
      b0.quaternion.copy(F.z[0]).multiply(_q1.setFromAxisAngle(F.meta, meta[i]));
      b1.quaternion.copy(F.z[1]).multiply(_q1.setFromAxisAngle(F.abd, F.par + s.abd[i])).multiply(_q2.setFromAxisAngle(F.flex[0], s.f[i][0]));
      b2.quaternion.copy(F.z[2]).multiply(_q1.setFromAxisAngle(F.flex[1], s.f[i][1]));
      b3.quaternion.copy(F.z[3]).multiply(_q1.setFromAxisAngle(F.flex[2], s.f[i][2]));
    });
    const T = this.thumb;
    if (T) {
      const [a, b, c] = T.bones, t = s.t;
      a.quaternion.copy(T.z[0]).multiply(_q1.setFromAxisAngle(T.add, t[0])).multiply(_q2.setFromAxisAngle(T.opp, t[1]));
      b.quaternion.copy(T.z[1]).multiply(_q1.setFromAxisAngle(T.flex[1], t[2]));
      c.quaternion.copy(T.z[2]).multiply(_q1.setFromAxisAngle(T.flex[2], t[3]));
    }
    this.wrist.updateMatrixWorld(true);
  }

  /**
   * Monta a pinça lateral deste corpo: fecha o indicador como em SHAPES.pinch, procura o polegar (adução,
   * oposição, MCP; IP = 0,8·MCP) que leva a polpa dele ao lado do indicador com a carta no meio, e guarda a pinça
   * no referencial do osso da mão. Chamar com o corpo montado (body.js) e na pose zero.
   */
  buildGrip() {
    const J = this.J, B = J.bones, s = this.side, W = (b) => J.root.worldToLocal(b.getWorldPosition(V3()));
    const i2 = B[`Index2${s}`], i3 = B[`Index3${s}`], i4 = B[`Index4${s}`], t2 = this.thumb.bones[1], t3 = this.thumb.bones[2];
    const hp = shapeCopy(SHAPES.pinch);
    this.set(hp);
    // espessuras medidas na malha
    const rIndex = segmentRadius(J.root, i3, i3.getWorldPosition(V3()), i4.getWorldPosition(V3()));
    const rThumb = segmentRadius(J.root, t3, t3.getWorldPosition(V3()), t3.getWorldPosition(V3()).add(this.thumb.dirLocal.clone().applyQuaternion(t3.getWorldQuaternion(Q())).multiplyScalar(W(t2).distanceTo(W(t3)))));
    const sc = J.root.getWorldScale(V3()).x;
    this.rIndex = rIndex / sc; this.rThumb = rThumb / sc;
    // alvo: o lado do indicador (lado do polegar) na falange média, mais a espessura da carta
    const qi3 = J.world(i3, Q());
    const idir = W(i4).sub(W(i3)).normalize();
    const radial = V3(0, 0, 1).applyQuaternion(qi3.clone().multiply(J.zeroWorld(i3).clone().invert()));
    radial.addScaledVector(idir, -idir.dot(radial)).normalize();
    const contact = W(i3).lerp(W(i4), 0.4).addScaledVector(radial, this.rIndex);
    const goal = contact.clone().addScaledVector(radial, CARD_THICK);
    const pad = () => {
      const q = J.world(t3, Q()), base = W(t3), L = W(t2).distanceTo(base);
      return base.addScaledVector(this.thumb.dirLocal.clone().applyQuaternion(q), 0.55 * L).addScaledVector(this.thumb.inLocal.clone().applyQuaternion(q), this.rThumb);
    };
    const LO = [-0.6, -0.6, 0], HI = [1.2, 1.4, 1.4];
    const f = (p) => { hp.t = [p[0], p[1], p[2], p[2] * 0.8]; this.set(hp); J.root.updateMatrixWorld(true); return pad().distanceToSquared(goal); };
    let p = [0.2, 0.3, 0.3], best = f(p), step = 0.3;
    for (let it = 0; it < 300 && step > 0.001; it++) {
      let better = false;
      for (let d = 0; d < 3; d++) for (const sg of [1, -1]) {
        const c = p.slice(); c[d] = THREE.MathUtils.clamp(c[d] + sg * step, LO[d], HI[d]);
        const v = f(c); if (v < best) { best = v; p = c; better = true; }
      }
      if (!better) step *= 0.5;
    }
    f(p);
    SHAPES[`pinch${s}`] = shapeCopy(hp);
    // referencial da pinça: origem no plano do meio da carta; z = do polegar para o indicador; x = dedos
    const origin = contact.clone().addScaledVector(radial, CARD_THICK / 2);
    const z = radial.clone().negate(), x = W(B[`Middle2${s}`]).sub(W(this.wrist)); x.addScaledVector(z, -z.dot(x)).normalize();
    const qG = Q().setFromRotationMatrix(_m1.makeBasis(x, V3().crossVectors(z, x), z));
    const qW = J.world(this.wrist, Q()), pW = W(this.wrist);
    this.grip = { p: origin.sub(pW).applyQuaternion(qW.clone().invert()), q: qW.clone().invert().multiply(qG), error: Math.sqrt(best) };
    return this.grip;
  }
  /** pinça agora (espaço de root) */
  gripNow(out = { p: V3(), q: Q() }) {
    const J = this.J, qW = J.world(this.wrist, Q());
    out.q.copy(qW).multiply(this.grip.q);
    out.p.copy(this.grip.p).applyQuaternion(qW).add(J.pos(this.wrist));
    return out;
  }
  /**
   * Pontos da malha da mão (vértices com peso nos ossos da mão, um a cada `step`) no referencial do osso do punho,
   * com a mão na forma `shape` — para medir folgas (mão × mesa, mão × carta) sem depender de números fixos.
   */
  pointsInWrist(shape, step = 2) {
    const J = this.J, keep = this.cur, s = this.side;
    this.set(shape); J.root.updateMatrixWorld(true);
    const qi = J.world(this.wrist, Q()).invert(), w0 = J.pos(this.wrist), pts = [];
    const hit = /^(Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d)/;
    const v = V3();
    J.root.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes, ok = m.skeleton.bones.map((b) => hit.test(b.name) && b.name.endsWith(s));
      if (!ok.includes(true)) return;
      m.skeleton.update();
      for (let i = 0; i < pos.count; i += step) {
        let w = 0; for (let k = 0; k < 4; k++) if (ok[si.getComponent(i, k)]) w += sw.getComponent(i, k);
        if (w < 0.5) continue;
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); J.root.worldToLocal(v);
        pts.push(v.sub(w0).applyQuaternion(qi).clone());
      }
    });
    this.set(keep);
    return pts;
  }
  /** onde o punho fica e como a mão gira para a pinça cair em (p, q) (espaço de root) */
  wristFor(p, q, out = { p: V3(), q: Q() }) {
    out.q.copy(q).multiply(_q1.copy(this.grip.q).invert());
    out.p.copy(this.grip.p).applyQuaternion(out.q);
    out.p.subVectors(p, out.p);
    return out;
  }
}
