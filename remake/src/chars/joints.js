// Modelo anatômico das articulações.
//
// O rig do arquivo só tem ossos com rotações livres. Este módulo dá a cada articulação o que ela é no corpo: os
// graus de liberdade com nome (flexão, abdução, rotação, pronação…), os eixos de cada um (presos ao segmento de
// cima, como na anatomia), a pose anatômica zero (de pé, braços ao lado do corpo, palmas para as coxas, dedos
// esticados) e as amplitudes (normais e confortáveis, em anatomy.js). Com isso:
//   - read(j) lê os ângulos anatômicos de uma articulação a partir dos ossos;
//   - write(j, ângulos) escreve os ossos a partir dos ângulos;
//   - limit/comfort dizem se uma pose é possível e o quanto ela é confortável (o IK escolhe com isso).
// Interpolar poses em ângulos anatômicos (e não em posições do mundo) é o que impede o punho de "quebrar" no meio
// de um movimento: a amplitude é convexa, então o caminho entre duas poses possíveis também é possível.
//
// Convenções (espaço do personagem: Y para cima, olha para +Z, a esquerda dele é +X). Os eixos são escritos para o
// lado ESQUERDO; o direito é o espelho (x → −x): uma direção espelhada vira (−x, y, z) e um eixo de rotação vira
// (x, −y, −z). Assim "flexão positiva" quer dizer a mesma coisa dos dois lados.
// Decomposição swing–twist (Baerlocher & Boulic 2001): a rotação da articulação, no referencial do segmento de cima,
// é Δ = S·T — T gira em torno do eixo do segmento (rotação axial), S inclina o eixo (flexão/abdução, como vetor de
// rotação perpendicular ao eixo). No punho a ordem é Δ = T·S: o antebraço prona primeiro e o punho dobra em torno
// de eixos que giraram junto (o rádio leva a mão com ele).
import * as THREE from 'three';
import { ROM } from './anatomy.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const _q1 = Q(), _q2 = Q(), _q3 = Q(), _v1 = V3(), _v2 = V3();
export const mirrorAxis = (a, side) => (side === 'R' ? [a[0], -a[1], -a[2]] : a);
export const mirrorDir = (a, side) => (side === 'R' ? [-a[0], a[1], a[2]] : a);

/** ângulo de giro (com sinal) de q em torno do eixo unitário `ax`; em `out`, o giro puro (a parte twist) */
export function twistAbout(q, ax, out = Q()) {
  const d = q.x * ax.x + q.y * ax.y + q.z * ax.z;
  out.set(ax.x * d, ax.y * d, ax.z * d, q.w);
  const n = Math.hypot(out.x, out.y, out.z, out.w);
  if (n < 1e-9) { out.set(0, 0, 0, 1); return Math.PI; }
  out.x /= n; out.y /= n; out.z /= n; out.w /= n;
  if (out.w < 0) { out.x = -out.x; out.y = -out.y; out.z = -out.z; out.w = -out.w; }
  return 2 * Math.atan2(out.x * ax.x + out.y * ax.y + out.z * ax.z, out.w);
}
/** vetor de rotação (eixo × ângulo) de q, com o ângulo em [0, π] */
export function logQ(q, out = V3()) {
  let { x, y, z, w } = q; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z); if (s < 1e-9) return out.set(0, 0, 0);
  const a = 2 * Math.atan2(s, w); return out.set(x / s * a, y / s * a, z / s * a);
}
/** quaternion a partir de um vetor de rotação */
export function expQ(v, out = Q()) {
  const a = v.length(); if (a < 1e-9) return out.set(0, 0, 0, 1);
  return out.setFromAxisAngle(_v2.copy(v).divideScalar(a), a);
}
/** ângulo (rad) entre duas orientações */
export const qAngle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b))));
const _ma = new THREE.Matrix4(), _mb = new THREE.Matrix4(), _x = V3(), _y = V3(), _z = V3();
/** rotação que leva os vetores (a1, a2) a (b1, b2): a1 → b1 exatamente, a2 o mais perto possível de b2 */
export function alignPair(a1, a2, b1, b2, out = Q()) {
  const frame = (p, q, m) => {
    _x.copy(p).normalize(); _y.copy(q).addScaledVector(_x, -_x.dot(q)).normalize(); _z.crossVectors(_x, _y);
    return m.makeBasis(_x, _y, _z);
  };
  frame(a1, a2, _ma); frame(b1, b2, _mb);
  return out.setFromRotationMatrix(_mb.multiply(_ma.transpose()));
}

// ── as articulações (lado esquerdo; '$' no nome = lado) ──
// type: 'ball' (Δ = S·T), 'wrist' (Δ = T·S), 'hinge' (um eixo), 'swing' (só inclina, sem giro axial)
// seg: direção do segmento (o osso de baixo da articulação) na pose zero; dofs: { id: eixo na pose zero }. O sinal
// do eixo define o sentido positivo (ver ROM em anatomy.js).
// A pelve é o osso Body (pai das pernas e do quadril): girar Body inclina o tronco inteiro e as pernas voltam para
// os pés por IK. O osso Hips fica sempre em zero (girar só ele rasgaria a pele entre a bacia e as coxas).
const SPINE = { flex: [1, 0, 0], lat: [0, 0, -1], rot: [0, 1, 0] }; // + = para a frente, para a esquerda, vira à esquerda
export const DEFS = [
  { id: 'pelvis', bone: 'Body', parent: 'Root', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Pelve (quadris)' },
  { id: 'lumbar', bone: 'Abdomen', parent: 'Hips', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Lombar' },
  { id: 'thoracic', bone: 'Torso', parent: 'Abdomen', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Torácica' },
  { id: 'chest', bone: 'Chest', parent: 'Torso', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Peito' },
  { id: 'neck', bone: 'Neck', parent: 'Chest', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Pescoço' },
  { id: 'head', bone: 'Head', parent: 'Neck', type: 'ball', seg: [0, 1, 0], dofs: SPINE, label: 'Cabeça' },
  // clavícula (esternoclavicular): elevação e protração da ponta de fora
  { id: 'clavicle', side: 1, bone: 'Shoulder$', parent: 'Chest', type: 'swing', seg: [1, 0, 0], dofs: { elev: [0, 0, 1], prot: [0, -1, 0] }, label: 'Clavícula' },
  // ombro (glenoumeral + o resto do complexo): zero = braço pendurado. flex + = para a frente, abd + = para fora,
  // rot + = rotação interna
  { id: 'shoulder', side: 1, bone: 'UpperArm$', parent: 'Shoulder$', type: 'ball', seg: [0, -1, 0], dofs: { flex: [-1, 0, 0], abd: [0, 0, 1], rot: [0, -1, 0] }, label: 'Ombro' },
  { id: 'elbow', side: 1, bone: 'LowerArm$', parent: 'UpperArm$', type: 'hinge', seg: [0, -1, 0], dofs: { flex: [-1, 0, 0] }, label: 'Cotovelo' },
  // antebraço + punho: pron + = pronação (palma para trás, a partir do polegar para a frente), flex + = flexão
  // (para o lado da palma), dev + = desvio radial (para o lado do polegar)
  { id: 'wrist', side: 1, bone: 'Wrist$', parent: 'LowerArm$', type: 'wrist', seg: [0, -1, 0], dofs: { pron: [0, -1, 0], flex: [0, 0, -1], dev: [-1, 0, 0] }, label: 'Punho' },
  { id: 'hip', side: 1, bone: 'UpperLeg$', parent: 'Body', type: 'ball', seg: [0, -1, 0], dofs: { flex: [-1, 0, 0], abd: [0, 0, 1], rot: [0, -1, 0] }, label: 'Quadril' },
  { id: 'knee', side: 1, bone: 'LowerLeg$', parent: 'UpperLeg$', type: 'hinge', seg: [0, -1, 0], dofs: { flex: [1, 0, 0] }, label: 'Joelho' },
];
export const DOF_LABEL = {
  flex: 'flexão', lat: 'inclinação lateral', rot: 'rotação', elev: 'elevação', prot: 'protração', abd: 'abdução',
  pron: 'pronação', dev: 'desvio radial',
};

/**
 * Pose de bind (T-pose) no espaço de `root`. As matrizes inversas do skin estão no espaço cru da malha (nos modelos
 * da Quaternius: Z para cima e em centímetros/100); o osso-raiz do esqueleto não é animado, então a transformação
 * X = raiz(repouso, espaço de root) · boneInverse(raiz) leva o bind inteiro para o espaço do personagem, em metros
 * e com Y para cima: bind(osso) = X · boneInverse(osso)⁻¹.
 * @returns {Map<THREE.Bone, {p: THREE.Vector3, q: THREE.Quaternion}>}
 */
export function bindFromSkin(root) {
  root.updateMatrixWorld(true);
  const bind = new Map(), m = new THREE.Matrix4(), s = V3(), toRoot = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = o.skeleton, top = sk.bones.findIndex((b) => !b.parent?.isBone);
    const X = toRoot.clone().multiply(sk.bones[top].matrixWorld).multiply(sk.boneInverses[top]);
    sk.bones.forEach((b, i) => {
      if (bind.has(b)) return;
      m.copy(sk.boneInverses[i]).invert().premultiply(X);
      const p = V3(), q = Q(); m.decompose(p, q, s); bind.set(b, { p, q });
    });
  });
  return bind;
}

export class Joints {
  /**
   * @param {THREE.Object3D} root o personagem (pés em y = 0, olha para +Z)
   * @param {Record<string, THREE.Bone>} bones ossos por nome (sem pontos: UpperArmL…)
   * @param {Map<THREE.Bone, {p: THREE.Vector3, q: THREE.Quaternion}>} bind pose de bind no espaço de `root`
   */
  constructor(root, bones, bind) {
    this.root = root; this.bones = bones; this.bind = bind;
    /** orientação de cada osso na pose anatômica zero, no espaço de root */
    this.zero = new Map();
    for (const [b, t] of bind) this.zero.set(b, t.q.clone());
    // braços: do T-pose (palmas para baixo) para pendurados com as palmas para as coxas — cada segmento gira o
    // mínimo que leva a direção dele no bind até "para baixo"; os dedos e o polegar vão junto com a mão
    for (const s of ['L', 'R']) {
      const chain = [['UpperArm', 'LowerArm'], ['LowerArm', 'Wrist'], ['Wrist', 'Middle1']];
      const heads = new Set(chain.map(([a]) => bones[a + s]));
      for (const [a, c] of chain) {
        const A = bones[a + s], C = bones[c + s]; if (!A || !C || !bind.has(A) || !bind.has(C)) continue;
        const r = Q().setFromUnitVectors(bind.get(C).p.clone().sub(bind.get(A).p).normalize(), V3(0, -1, 0));
        A.traverse((o) => { if (this.zero.has(o) && (o === A || !heads.has(o))) this.zero.get(o).copy(r).multiply(bind.get(o).q); });
      }
    }
    /** @type {Array<any>} */
    this.list = [];
    this.byId = {};
    for (const d of DEFS) for (const s of d.side ? ['L', 'R'] : [null]) {
      const name = (n) => n.replace('$', s ?? '');
      const bone = bones[name(d.bone)], parent = bones[name(d.parent)];
      if (!bone || !parent || !this.zero.has(bone) || !this.zero.has(parent)) continue;
      const Pz = this.zero.get(parent), Cz = this.zero.get(bone), toP = Pz.clone().invert();
      const local = (a, f) => V3(...(s ? f(a, s) : a)).applyQuaternion(toP).normalize();
      const j = {
        id: d.id + (s ?? ''), base: d.id, side: s, type: d.type, bone, parent, label: d.label + (s ? (s === 'L' ? ' esq.' : ' dir.') : ''),
        zeroRel: toP.clone().multiply(Cz),           // filho em relação ao pai, na pose zero
        seg: local(d.seg, mirrorDir),                // eixo do segmento de baixo, no referencial do pai
        axes: Object.fromEntries(Object.entries(d.dofs).map(([k, a]) => [k, local(a, mirrorAxis)])),
        rom: ROM[d.id],
      };
      j.axial = Object.keys(j.axes).find((k) => Math.abs(j.axes[k].dot(j.seg)) > 0.9) ?? null;
      this.list.push(j); this.byId[j.id] = j;
    }
  }
  get(id) { return typeof id === 'string' ? this.byId[id] : id; }
  /** orientação de um osso na pose zero, no espaço de root */
  zeroWorld(b) { return this.zero.get(b) ?? Q(); }
  /** orientação atual de um osso no espaço de root (precisa das matrizes em dia) */
  world(b, out = Q()) {
    b.getWorldQuaternion(out);
    return out.premultiply(this.root.getWorldQuaternion(_q3).invert());
  }
  /** posição atual de um osso no espaço de root */
  pos(b, out = V3()) { return this.root.worldToLocal(b.getWorldPosition(out)); }
  /** Δ da articulação (no referencial do pai) a partir das orientações (espaço de root) do pai e do filho */
  delta(j, qParent, qChild, out = Q()) {
    return out.copy(qParent).invert().multiply(qChild).multiply(_q1.copy(j.zeroRel).invert());
  }
  /** ângulos anatômicos (radianos) de Δ */
  angles(j, D, out = {}) {
    if (j.type === 'hinge') { out.flex = logQ(D, _v1).dot(j.axes.flex); return out; }
    const t = twistAbout(D, j.seg, _q2);
    const sv = logQ(_q1.copy(D).multiply(_q3.copy(_q2).invert()), _v1); // S' = Δ·T⁻¹
    if (j.type === 'wrist') sv.applyQuaternion(_q3.copy(_q2).invert());  // Δ = T·S  →  S = T⁻¹·S'·T
    for (const [k, a] of Object.entries(j.axes)) out[k] = k === j.axial ? t * Math.sign(a.dot(j.seg)) : sv.dot(a);
    return out;
  }
  /** Δ a partir de ângulos anatômicos (os que faltam valem 0) */
  compose(j, ang, out = Q()) {
    if (j.type === 'hinge') return out.setFromAxisAngle(j.axes.flex, ang.flex ?? 0);
    const sv = _v1.set(0, 0, 0);
    let tw = 0;
    for (const [k, a] of Object.entries(j.axes)) { if (k === j.axial) tw = ang[k] ?? 0; else sv.addScaledVector(a, ang[k] ?? 0); }
    expQ(sv, out);
    if (j.axial) { _q2.setFromAxisAngle(j.axes[j.axial], tw); if (j.type === 'wrist') out.premultiply(_q2); else out.multiply(_q2); }
    return out;
  }
  /** orientação (espaço de root) do filho dada a do pai e os ângulos */
  childWorld(j, qParent, ang, out = Q()) {
    const D = this.compose(j, ang, Q());
    return out.copy(qParent).multiply(D).multiply(j.zeroRel);
  }
  /** lê os ângulos de uma articulação a partir dos ossos (matrizes em dia) */
  read(id, out = {}) {
    const j = this.get(id);
    return this.angles(j, this.delta(j, this.world(j.parent), this.world(j.bone), Q()), out);
  }
  /** escreve um osso a partir dos ângulos (o pai já tem de estar na pose dele) */
  write(id, ang) {
    const j = this.get(id);
    this.setWorld(j.bone, this.childWorld(j, this.world(j.parent), ang, Q()));
  }
  /** põe um osso numa orientação (espaço de root) e atualiza as matrizes dele e dos filhos */
  setWorld(b, q) {
    const qp = this.world(b.parent, Q());
    b.quaternion.copy(qp.invert().multiply(q));
    b.updateMatrixWorld(true);
  }
  /**
   * Põe o corpo inteiro na pose anatômica zero: rotações da pose zero e, para cada osso, a distância ao pai que ele
   * tinha no bind (a pose de repouso do arquivo também mexe nas posições: pelve mais baixa, pés afastados).
   */
  zeroPose() {
    this.root.updateMatrixWorld(true);
    const list = []; this.root.traverse((o) => { if (o.isBone && this.zero.has(o)) list.push(o); });
    const s = V3(), sr = V3(); this.root.getWorldScale(sr);
    for (const b of list) {
      const qp = this.zero.has(b.parent) ? this.zero.get(b.parent).clone() : this.world(b.parent, Q());
      b.quaternion.copy(qp.invert().multiply(this.zero.get(b)));
      const B = this.bind.get(b), P = this.bind.get(b.parent);
      if (B && P) {
        b.parent.getWorldScale(s).divide(sr);
        b.position.copy(B.p).sub(P.p).applyQuaternion(P.q.clone().invert()).divide(s);
      }
      b.updateMatrixWorld(true);
    }
    this.root.updateMatrixWorld(true);
  }
  /**
   * Orientação do osso da mão (espaço de root) com os dedos apontando para `fingers` e a palma virada para `palm`.
   * Na pose zero os dedos apontam para baixo e a palma para a coxa (−X na esquerda, +X na direita).
   */
  handQuat(side, fingers, palm, out = Q()) {
    const n0 = V3(side === 'R' ? 1 : -1, 0, 0);
    return alignPair(V3(0, -1, 0), n0, fingers, palm, out).multiply(this.zeroWorld(this.bones[`Wrist${side}`]));
  }
  /** o contrário de handQuat: para onde apontam os dedos e a palma numa orientação da mão */
  handAxes(side, q) {
    const r = q.clone().multiply(this.zeroWorld(this.bones[`Wrist${side}`]).clone().invert());
    return { fingers: V3(0, -1, 0).applyQuaternion(r), palm: V3(side === 'R' ? 1 : -1, 0, 0).applyQuaternion(r), thumb: V3(0, 0, 1).applyQuaternion(r) };
  }
  /** todas as articulações com valores, amplitudes e conforto (para painéis e relatórios) */
  info() {
    this.root.updateMatrixWorld(true);
    return this.list.map((j) => {
      const v = this.read(j);
      return {
        id: j.id, label: j.label, side: j.side,
        dofs: Object.keys(j.axes).map((k) => ({ id: k, label: DOF_LABEL[k] ?? k, value: v[k], min: j.rom?.[k]?.[0] ?? -Math.PI, max: j.rom?.[k]?.[1] ?? Math.PI, comfort: j.rom?.comfort?.[k] ?? [0, 0] })),
      };
    });
  }
}

/**
 * Quanto uma pose passa da amplitude (0 = dentro). Para as inclinações, um limite elíptico por quadrante
 * (Baerlocher & Boulic 2001): com os limites a⁻..a⁺ e b⁻..b⁺, (a/A)² + (b/B)² ≤ 1, com A e B do quadrante;
 * o resto, intervalos. Com `clamp`, os ângulos voltam para a borda.
 */
export function limit(j, ang, clamp = false) {
  const R = j.rom; if (!R) return 0;
  let over = 0;
  const cone = R.cone;
  if (cone) {
    const [a, b] = cone, va = ang[a] ?? 0, vb = ang[b] ?? 0;
    const A = va >= 0 ? R[a][1] : -R[a][0], B = vb >= 0 ? R[b][1] : -R[b][0];
    const e = Math.hypot(va / A, vb / B);
    if (e > 1) { over += e - 1; if (clamp) { ang[a] = va / e; ang[b] = vb / e; } }
  }
  for (const k of Object.keys(ang)) {
    if (cone?.includes(k) || !Array.isArray(R[k])) continue;
    const [lo, hi] = R[k], v = ang[k], w = hi - lo || 1;
    if (v < lo) { over += (lo - v) / w; if (clamp) ang[k] = lo; } else if (v > hi) { over += (v - hi) / w; if (clamp) ang[k] = hi; }
  }
  return over;
}

/**
 * Custo de desconforto: 0 dentro da faixa confortável; cresce com o quadrado da distância até ela (em frações da
 * amplitude), com o peso de cada grau. É o que o IK minimiza para escolher, entre as poses possíveis, a mais natural.
 */
export function comfort(j, ang) {
  const R = j.rom; if (!R?.comfort) return 0;
  let c = 0;
  for (const [k, [lo, hi]] of Object.entries(R.comfort)) {
    const v = ang[k]; if (v === undefined) continue;
    const span = (R[k][1] - R[k][0]) || 1, d = v < lo ? lo - v : v > hi ? v - hi : 0;
    c += (d / span) ** 2 * (R.weight?.[k] ?? 1);
  }
  return c;
}
