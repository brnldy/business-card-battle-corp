// Corpo dos rivais, montado fora do jogo a partir dos modelos da Quaternius (CC0: business_man e business_woman,
// esqueleto de 62 ossos). Recebe um clone da cena GLTF e devolve o corpo pronto para pose: proporções do braço
// corrigidas, ossos de torção no braço e cápsulas de colisão medidas na malha.
//
// Por quê: no esqueleto de bind o braço (ombro→cotovelo) tem 0,098H no homem e 0,118H na mulher, contra 0,186H no
// corpo humano; antebraço e mão estão longos (a mão chega a 0,146H). Em pé, com os braços soltos, o cotovelo fica na
// altura do peito e a mão parece enorme. E o antebraço não tem osso de torção: girar a mão (pronação/supinação) só
// pelo punho torce a malha como papel de bala ("candy wrapper" do linear blend skinning).
//
// Referência humana (frações da altura H): Drillis & Contini (1966), como reproduzido em Winter, "Biomechanics and
// Motor Control of Human Movement": braço 0,186; antebraço 0,146; mão 0,108; em pé com os braços soltos, cotovelo a
// 0,630, punho a 0,485 e ponta do dedo médio a 0,377 (ombro a 0,818). Os alvos padrão (0,15 / 0,13 / 0,105) ficam
// abaixo da referência no braço: o corpo é estilizado (cabeça grande) e a junta do ombro fica a 0,77–0,78H, então o
// braço da referência poria cotovelo, punho e dedos uns 0,045H abaixo das alturas humanas.
//
// O que buildBody faz ("aplicar a pose como pose de descanso", feito com o próprio linear blend skinning):
//  1. bind: põe o esqueleto na pose de bind lida das matrizes inversas (T-pose, palmas para baixo); no three,
//     com o modo "attached", o vértice vai para Σ wⱼ·ossoⱼ·inversaⱼ·bindMatrix·v, então o osso j no bind, no espaço
//     do root, é (malha→root)·bindMatrix⁻¹·inversaⱼ⁻¹;
//  2. deformação Dⱼ por osso, no espaço do root: o braço estica ao longo do próprio eixo (ombro fixo, seção igual), o
//     antebraço vai junto com o cotovelo e estica ao longo do eixo dele, e a mão (punho e dedos) vai com o punho e
//     encolhe por igual em volta dele. Fora do trecho de cada osso a deformação é só a translação da junta mais
//     próxima: assim o tronco não muda (vértices do ombro com peso no braço não são puxados para dentro do peito);
//  3. bake: cada vértice vai para v' = Σ wⱼ·Dⱼ(v) com os pesos dele; a normal, pela inversa transposta da parte
//     linear misturada (Σ wⱼ·Jⱼ), normalizada;
//  4. novo bind dos ossos: posição = Dⱼ(posição), rotação e escala iguais (o encolhimento da mão fica na malha, não
//     na escala do osso); inversas refeitas por malha: inversaⱼ = ossoⱼ⁻¹·(malha→root)·bindMatrix⁻¹. Conferido:
//     com os ossos no bind, a malha deformada pelo skinning cai nas posições do bake (erro máximo no relatório);
//  5. torção (padrão de jogo; ex.: lowerarm_twist / upperarm_twist do manequim da Unreal): LowerArmTwist1..3 no eixo
//     do antebraço em t = 1/3, 2/3 e 1 (t = 0 no cotovelo, 1 no punho), filhos do LowerArm e com a orientação dele;
//     recebem k = 1/3, 2/3 e 1 da torção axial do antebraço. UpperArmTwist no braço em t = 0,25, filho do UpperArm,
//     k = -0,5 (desfaz metade da rotação do úmero na região do deltoide). Os pesos do LowerArm se espalham por
//     "tendas" lineares em t (a fração de torção cresce de 0 no cotovelo a 1 no punho); os do UpperArm passam para
//     o UpperArmTwist até t = 0,25 e voltam ao UpperArm até o cotovelo. No máximo 4 influências por vértice;
//  6. cápsulas de colisão por segmento, ajustadas aos vértices (por peso dominante) para cobrir 95% deles.
// Não depende do jogo: só three. Trabalha em unidades do modelo (metros; H ≈ 1,85).
import * as THREE from 'three';

const SIDES = ['L', 'R'];
const V3 = () => new THREE.Vector3();
/** alvos padrão do braço, em frações de H (ombro→cotovelo, cotovelo→punho, punho→ponta do dedo médio) */
const DEFAULT_PROPORTIONS = { upperArm: 0.15, foreArm: 0.13, hand: 0.105 };
/** referência humana (Drillis & Contini 1966, via Winter), em frações de H; as alturas são com os braços soltos */
const HUMAN = { upperArm: 0.186, foreArm: 0.146, hand: 0.108, elbow: 0.630, wrist: 0.485, tip: 0.377 };
const FORE_T = [0, 1 / 3, 2 / 3, 1];  // centros das tendas do antebraço: LowerArm, Twist1, Twist2, Twist3
const UPPER_T = 0.25, UPPER_K = -0.5; // onde fica o UpperArmTwist e quanto da torção do úmero ele recebe
const COVER = 0.95;                   // fração dos vértices de cada segmento dentro da cápsula
const MAX_INF = 4;

const _v1 = V3(), _v2 = V3(), _v3 = V3(), _m1 = new THREE.Matrix4(), _n3 = new THREE.Matrix3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * @typedef {{ bone: THREE.Bone, k: number, axis: THREE.Vector3 }} TwistBone
 *   k = fração da torção axial do segmento que o osso recebe; axis = eixo do segmento no espaço local do osso
 *   (unitário; igual no osso pai, porque o osso de torção nasce com a orientação dele)
 * @typedef {{ bone: THREE.Bone, a: THREE.Vector3, b: THREE.Vector3, r: number, name: string, cover: number, out: number }} Capsule
 *   tudo em unidades do modelo (metros). a, b: pontas do segmento no referencial do osso SEM escala (posição e
 *   orientação do osso; os ossos destes arquivos têm escala 100 no mundo, que fica de fora), no bind: no mundo,
 *   p = posição do osso + orientação do osso · a (vezes a escala do root, se houver); r = raio; cover = fração dos
 *   vértices dentro; out = maior distância de um vértice para fora da cápsula
 * @typedef {Object} Body
 * @property {THREE.Object3D} root
 * @property {number} H altura em pé (bbox da malha no bind)
 * @property {THREE.SkinnedMesh[]} meshes
 * @property {Object<string, THREE.Bone>} bones
 * @property {Map<THREE.Bone, {p: THREE.Vector3, q: THREE.Quaternion}>} bind espaço do root, no bind novo
 * @property {Map<THREE.Bone, {p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3}>} bindLocal relativo ao pai
 * @property {Object} segments comprimentos (unidades do modelo): L/R { upperArm, foreArm, hand, clavicle, thigh, shin } e spine
 * @property {{L: {upper: TwistBone[], fore: TwistBone[]}, R: {upper: TwistBone[], fore: TwistBone[]}}} twist
 * @property {Capsule[]} capsules
 * @property {{before: Object, after: Object, check: Object, reference: Object, warnings: string[]}} report
 *   before/after: { H, L/R: { upperArm, foreArm, hand, clavicle, shoulder, elbow, wrist, tip } } em frações de H (as
 *   alturas são com o braço reto para baixo a partir da junta do ombro); check: erro do bake (fração de H), pesos,
 *   fatores de escala por lado, anéis do antebraço; reference: a referência humana
 */

/**
 * Constrói o corpo a partir da cena GLTF de origem (um clone independente, ex.: SkeletonUtils.clone(gltf.scene)).
 * Não depende do jogo. Trabalha em unidades do modelo (metros; H ≈ 1,85).
 * opts.proportions: { upperArm, foreArm, hand } em frações de H (alvos: ombro→cotovelo, cotovelo→punho, punho→ponta do dedo médio);
 *   null = manter o original. Default: { upperArm: 0.15, foreArm: 0.13, hand: 0.105 }.
 *   Um campo null mantém só aquele segmento; um campo ausente usa o default.
 * opts.twist: true (default) = cria os ossos de torção.
 * A geometria e as matrizes inversas são copiadas antes de mudar (o clone do SkeletonUtils as divide com a origem).
 * @returns {Body}
 */
export function buildBody(scene, opts = {}) {
  const root = scene, warnings = [];
  const target = opts.proportions === null ? {} : { ...DEFAULT_PROPORTIONS, ...(opts.proportions ?? {}) };
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  const bones = {};
  root.traverse((o) => { if (o.isBone && !bones[o.name]) bones[o.name] = o; });

  // ── 1. bind lido das inversas ──
  // F = onde a malha está no bind, no espaço do root: (malha→root)·bindMatrix⁻¹
  const frame = new Map(), meshToRoot = new Map(), B0 = new Map();
  let ibmDev = 0;
  for (const m of meshes) {
    m.geometry = m.geometry.clone();
    const M = rootInv.clone().multiply(m.matrixWorld), F = M.clone().multiply(_m1.copy(m.bindMatrix).invert());
    meshToRoot.set(m, M); frame.set(m, F);
    m.skeleton.bones.forEach((b, i) => {
      const Mb = F.clone().multiply(_m1.copy(m.skeleton.boneInverses[i]).invert());
      if (!B0.has(b)) { B0.set(b, Mb); return; }
      const e = B0.get(b).elements; ibmDev = Math.max(ibmDev, ...Mb.elements.map((x, k) => Math.abs(x - e[k])));
    });
    if (m.geometry.morphAttributes.position) warnings.push(`${m.name}: morph targets não são deformados pelo bake`);
    normalizeWeights(m.geometry);
  }
  if (ibmDev > 1e-4) warnings.push(`as peles discordam do bind (diferença ${ibmDev.toExponential(2)}); valeu a primeira`);
  setPose(root, B0, rootInv);

  const P0 = new Map([...B0].map(([b, M]) => [b, V3().setFromMatrixPosition(M)]));
  let verts = vertexTable(meshes, meshToRoot);
  const H = heightOf(verts);
  const before = measure(bones, P0, verts, H);

  // ── 2. deformação por osso ──
  const deform = new Map(), arms = {};
  for (const s of SIDES) {
    const up = bones[`UpperArm${s}`], lo = bones[`LowerArm${s}`], wr = bones[`Wrist${s}`];
    if (!up || !lo || !wr || !P0.has(up) || !P0.has(lo) || !P0.has(wr)) { warnings.push(`braço ${s} incompleto: sem ajuste`); continue; }
    const S = P0.get(up), E = P0.get(lo), W = P0.get(wr), m = before[s];
    const u = V3().subVectors(E, S).normalize(), f = V3().subVectors(W, E).normalize();
    const Lu = S.distanceTo(E), Lf = E.distanceTo(W);
    const ratio = (key, cur) => (target[key] == null || !(cur > 0) ? 1 : (target[key] * H) / cur);
    const su = ratio('upperArm', Lu), sf = ratio('foreArm', Lf), sh = ratio('hand', m.hand * H);
    const E2 = S.clone().addScaledVector(u, su * Lu), W2 = E2.clone().addScaledVector(f, sf * Lf);
    deform.set(up, segmentDeform(S, S, u, Lu, su));
    deform.set(lo, segmentDeform(E, E2, f, Lf, sf));
    const hd = handDeform(W, W2, f, sh);
    wr.traverse((b) => { if (b.isBone) deform.set(b, hd); });
    arms[s] = { upperArm: su, foreArm: sf, hand: sh };
  }

  // ── 3. bake da malha ──
  for (const m of meshes) bake(m, meshToRoot.get(m), deform);

  // ── 4. novo bind dos ossos ──
  const B1 = new Map();
  for (const [b, M] of B0) {
    const d = deform.get(b); if (!d) { B1.set(b, M); continue; }
    const p = V3(), q = new THREE.Quaternion(), sc = V3(); M.decompose(p, q, sc);
    B1.set(b, new THREE.Matrix4().compose(d.apply(p, V3()), q, sc));
  }
  // filhos que não são ossos (ex.: as pontas "_end" da mulher): vão para onde a deformação do pai leva
  const ends = [];
  for (const [b] of B0) {
    const d = deform.get(b); if (!d) continue;
    for (const c of b.children) if (!c.isBone) ends.push([c, b, d.apply(c.position.clone().applyMatrix4(B0.get(b)), V3())]);
  }
  setPose(root, B1, rootInv);
  for (const [c, b, p] of ends) c.position.copy(p.applyMatrix4(_m1.copy(B1.get(b)).invert()));

  // ── 5. ossos de torção ──
  const twist = { L: { upper: [], fore: [] }, R: { upper: [], fore: [] } };
  const extra = []; // ossos novos, na ordem em que entram nos esqueletos
  if (opts.twist !== false) {
    for (const s of SIDES) {
      if (!arms[s]) continue;
      const up = bones[`UpperArm${s}`], lo = bones[`LowerArm${s}`], wr = bones[`Wrist${s}`];
      // o eixo do segmento no espaço local do pai = direção da junta seguinte (o +Y dos ossos deste esqueleto)
      const add = (name, parent, child, t, k, list) => {
        const b = new THREE.Bone(); b.name = name;
        b.position.copy(child.position).multiplyScalar(t); // no eixo, com a orientação do pai (rotação local nula)
        parent.add(b); bones[name] = b; extra.push(b);
        list.push({ bone: b, k, axis: child.position.clone().normalize() });
      };
      add(`UpperArmTwist${s}`, up, lo, UPPER_T, UPPER_K, twist[s].upper);
      FORE_T.slice(1).forEach((t, i) => add(`LowerArmTwist${i + 1}${s}`, lo, wr, t, t, twist[s].fore));
    }
  }
  root.updateMatrixWorld(true);
  const bind = new Map(), bindLocal = new Map(), worldOf = new Map();
  root.traverse((b) => {
    if (!b.isBone) return;
    const M = rootInv.clone().multiply(b.matrixWorld), p = V3(), q = new THREE.Quaternion(), sc = V3();
    M.decompose(p, q, sc); worldOf.set(b, M);
    bind.set(b, { p, q }); bindLocal.set(b, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() });
  });

  // ── inversas novas e esqueletos com os ossos de torção no fim (os índices antigos continuam valendo) ──
  const groups = [];
  const same = (A, B) => A.elements.every((x, k) => Math.abs(x - B.elements[k]) <= 1e-9 * (1 + Math.abs(x)));
  for (const m of meshes) {
    const F = frame.get(m);
    let g = groups.find((x) => x.skeleton === m.skeleton && same(x.F, F));
    if (!g) groups.push(g = { skeleton: m.skeleton, F, meshes: [] });
    g.meshes.push(m);
  }
  for (const g of groups) {
    const add = extra.filter((b) => g.skeleton.bones.includes(b.parent));
    const list = [...g.skeleton.bones, ...add];
    const inv = list.map((b) => worldOf.get(b).clone().invert().multiply(g.F));
    const sk = new THREE.Skeleton(list, inv);
    for (const m of g.meshes) m.bind(sk, m.bindMatrix);
  }
  root.updateMatrixWorld(true);

  // ── repeso: torção do antebraço e do braço ──
  verts = vertexTable(meshes, meshToRoot);
  const rings = {}, P1 = new Map([...bind].map(([b, x]) => [b, x.p]));
  for (const s of SIDES) if (arms[s]) rings[s] = forearmRings(verts, bones, P1, s);
  let trunc = { count: 0, max: 0 };
  if (extra.length) for (const m of meshes) trunc = reweight(m, bones, P1, meshToRoot.get(m), trunc);

  // ── conferência ──
  const bakeError = checkBake(meshes, meshToRoot) / H;
  if (bakeError > 1e-5) warnings.push(`bake inexato: erro ${bakeError.toExponential(2)}·H`);
  const wstat = weightStats(meshes);
  verts = vertexTable(meshes, meshToRoot);
  const H1 = heightOf(verts);
  const after = measure(bones, P1, verts, H1);
  for (const m of meshes) {
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
    m.boundingBox = null; m.boundingSphere = null; // o SkinnedMesh refaz os dele na pose atual quando precisar
  }

  // ── 6. cápsulas ──
  const capsules = fitCapsules(verts, bones, worldOf);
  for (const c of capsules) if (c.cover < COVER - 0.01) warnings.push(`cápsula ${c.name}: cobre só ${(c.cover * 100).toFixed(1)}%`);

  const P = (n) => P1.get(bones[n]), dist = (a, b) => (P(a) && P(b) ? P(a).distanceTo(P(b)) : NaN);
  const segments = { spine: { hips: dist('Hips', 'Abdomen'), abdomen: dist('Abdomen', 'Torso'), torso: dist('Torso', 'Chest'), chest: dist('Chest', 'Neck'), neck: dist('Neck', 'Head') } };
  for (const s of SIDES) {
    if (!after[s]) continue;
    segments[s] = {
      upperArm: after[s].upperArm * H1, foreArm: after[s].foreArm * H1, hand: after[s].hand * H1, clavicle: after[s].clavicle * H1,
      // o osso Foot (filho do Root, alvo de IK no arquivo) nasce perto do chão: a canela vai do joelho até ele
      thigh: dist(`UpperLeg${s}`, `LowerLeg${s}`), shin: dist(`LowerLeg${s}`, `Foot${s}`),
    };
  }
  return {
    root, H: H1, meshes, bones, bind, bindLocal, segments, twist, capsules,
    report: {
      before, after, warnings, reference: HUMAN,
      check: { bakeError, ...wstat, truncated: trunc.count, truncatedMax: trunc.max, scale: arms, rings, ibmDev },
    },
  };
}

// ───────── pose e medidas ─────────

/** põe os ossos nas matrizes dadas (espaço do root), de cima para baixo; os outros nós só atualizam o mundo */
function setPose(root, mats, rootInv) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o === root) return;
    if (o.isBone && mats.has(o)) _m1.multiplyMatrices(rootInv, o.parent.matrixWorld).invert().multiply(mats.get(o)).decompose(o.position, o.quaternion, o.scale);
    o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
  });
  root.updateMatrixWorld(true);
}

/** vértices de todas as malhas no espaço do root (geometria crua: no bind, é onde o skinning os põe) */
function vertexTable(meshes, meshToRoot) {
  return meshes.map((m) => {
    const { position: pos, skinIndex: si, skinWeight: sw } = m.geometry.attributes, M = meshToRoot.get(m);
    const p = new Float64Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) _v1.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(p, i * 3);
    return { mesh: m, p, si, sw, bones: m.skeleton.bones, n: pos.count };
  });
}
function heightOf(verts) {
  let lo = Infinity, hi = -Infinity;
  for (const t of verts) for (let i = 1; i < t.p.length; i += 3) { lo = Math.min(lo, t.p[i]); hi = Math.max(hi, t.p[i]); }
  return hi - lo;
}
/** soma dos pesos do vértice i nos ossos que passam em test(bone) */
function weightOn(t, i, test) {
  let w = 0;
  for (let k = 0; k < MAX_INF; k++) { const x = t.sw.getComponent(i, k); if (x > 0 && test(t.bones[t.si.getComponent(i, k)])) w += x; }
  return w;
}
/**
 * Medidas do braço em frações de H: segmentos e, com o braço solto reto para baixo a partir da junta do ombro,
 * alturas do cotovelo, do punho e da ponta do dedo (conta direta, sem posar).
 * A mão vai do punho ao vértice mais distante do dedo médio ao longo do eixo punho→ponta do médio.
 */
function measure(bones, P, verts, H) {
  const out = { H };
  for (const s of SIDES) {
    const g = (n) => P.get(bones[`${n}${s}`]);
    const S = g('UpperArm'), E = g('LowerArm'), W = g('Wrist'), C = g('Shoulder'), tip = g('Middle4');
    if (!S || !E || !W) continue;
    const ax = tip ? V3().subVectors(tip, W).normalize() : V3().subVectors(W, E).normalize();
    const mid = new RegExp(`^Middle[234]${s}$`);
    let hand = 0;
    for (const t of verts) for (let i = 0; i < t.n; i++) {
      if (weightOn(t, i, (b) => mid.test(b.name)) < 0.5) continue;
      hand = Math.max(hand, _v1.fromArray(t.p, i * 3).sub(W).dot(ax));
    }
    const up = S.distanceTo(E), fo = E.distanceTo(W);
    out[s] = {
      upperArm: up / H, foreArm: fo / H, hand: hand / H, clavicle: C ? C.distanceTo(S) / H : NaN,
      shoulder: S.y / H, elbow: (S.y - up) / H, wrist: (S.y - up - fo) / H, tip: (S.y - up - fo - hand) / H,
    };
  }
  return out;
}

// ───────── deformação ─────────

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** J = sr·I + (sa − sr)·u·uᵀ (escala sa ao longo de u e sr na seção), em linha */
function axial(J, u, sa, sr) {
  const c = sa - sr, e = [u.x, u.y, u.z];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) J[r * 3 + k] = (r === k ? sr : 0) + c * e[r] * e[k];
  return J;
}
/**
 * Segmento que estica: junta proximal o (vai para o2), eixo u (unitário), comprimento L, escala axial s.
 * Dentro do trecho (0 < a < L) estica ao longo de u; antes dele é só a translação da junta proximal e depois, a da
 * distal. Contínuo, e as duas juntas caem certas.
 */
function segmentDeform(o, o2, u, L, s) {
  const d = V3().subVectors(o2, o);
  return {
    apply: (p, out) => out.copy(p).add(d).addScaledVector(u, (s - 1) * clamp(_v3.subVectors(p, o).dot(u), 0, L)),
    jac: (p, J) => { const a = _v3.subVectors(p, o).dot(u); return axial(J, u, a > 0 && a < L ? s : 1, 1); },
  };
}
/**
 * Mão: vai com o punho (W → W2) e encolhe por igual (s) em volta dele. Atrás do plano do punho (o que tem peso na
 * mão mas fica no antebraço) só a seção encolhe; o comprimento do antebraço não muda. Contínuo no plano.
 */
function handDeform(W, W2, f, s) {
  return {
    apply: (p, out) => {
      const a = _v3.subVectors(p, W).dot(f);
      out.copy(_v3).multiplyScalar(s).add(W2);
      return a < 0 ? out.addScaledVector(f, a * (1 - s)) : out;
    },
    jac: (p, J) => axial(J, f, _v3.subVectors(p, W).dot(f) < 0 ? 1 : s, s),
  };
}
function normalizeWeights(g) {
  const sw = g.attributes.skinWeight;
  for (let i = 0; i < sw.count; i++) {
    const t = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
    if (t > 0 && Math.abs(t - 1) > 1e-7) sw.setXYZW(i, sw.getX(i) / t, sw.getY(i) / t, sw.getZ(i) / t, sw.getW(i) / t);
  }
}
/** v' = Σ wⱼ·Dⱼ(v) no espaço do root; normal pela inversa transposta de Σ wⱼ·Jⱼ */
function bake(m, M, deform) {
  const { position: pos, normal: nor, skinIndex: si, skinWeight: sw } = m.geometry.attributes;
  const Mi = M.clone().invert(), N = new THREE.Matrix3().getNormalMatrix(M), Ni = new THREE.Matrix3().getNormalMatrix(Mi);
  const defs = m.skeleton.bones.map((b) => deform.get(b) ?? null);
  const J = new Float64Array(9), Jk = new Float64Array(9), p = V3(), acc = V3(), q = V3();
  for (let i = 0; i < pos.count; i++) {
    let any = false;
    for (let k = 0; k < MAX_INF; k++) if (sw.getComponent(i, k) > 0 && defs[si.getComponent(i, k)]) any = true;
    if (!any) continue;
    p.fromBufferAttribute(pos, i).applyMatrix4(M);
    acc.set(0, 0, 0); J.fill(0);
    for (let k = 0; k < MAX_INF; k++) {
      const w = sw.getComponent(i, k); if (!(w > 0)) continue;
      const d = defs[si.getComponent(i, k)];
      if (d) { acc.addScaledVector(d.apply(p, q), w); d.jac(p, Jk); } else { acc.addScaledVector(p, w); Jk.set(I3); }
      for (let j = 0; j < 9; j++) J[j] += w * Jk[j];
    }
    acc.applyMatrix4(Mi); pos.setXYZ(i, acc.x, acc.y, acc.z);
    if (nor) {
      _n3.set(J[0], J[1], J[2], J[3], J[4], J[5], J[6], J[7], J[8]).invert().transpose();
      _v1.fromBufferAttribute(nor, i).applyMatrix3(N).applyMatrix3(_n3).applyMatrix3(Ni).normalize();
      nor.setXYZ(i, _v1.x, _v1.y, _v1.z);
    }
  }
  pos.needsUpdate = true; if (nor) nor.needsUpdate = true;
}
/** erro máximo (unidades do modelo) entre a malha deformada pelo skinning no bind e a geometria do bake */
function checkBake(meshes, meshToRoot) {
  let err = 0;
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, M = meshToRoot.get(m);
    for (let i = 0; i < pos.count; i++) {
      _v1.fromBufferAttribute(pos, i); m.applyBoneTransform(i, _v2.copy(_v1));
      err = Math.max(err, _v1.applyMatrix4(M).distanceTo(_v2.applyMatrix4(M)));
    }
  }
  return err;
}
function weightStats(meshes) {
  let sumDev = 0, maxInf = 0, nonFinite = 0;
  for (const m of meshes) {
    const sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i++) {
      let t = 0, n = 0;
      for (let k = 0; k < MAX_INF; k++) { const w = sw.getComponent(i, k); if (!Number.isFinite(w)) nonFinite++; if (w > 0) { t += w; n++; } }
      sumDev = Math.max(sumDev, Math.abs(t - 1)); maxInf = Math.max(maxInf, n);
    }
  }
  return { weightSumMaxDev: sumDev, maxInfluences: maxInf, nonFinite };
}

// ───────── torção ─────────

/** t de um ponto no segmento A→B (0 em A, 1 em B) */
const param = (p, A, B) => _v3.subVectors(p, A).dot(_v2.subVectors(B, A)) / _v2.lengthSq();

/**
 * Anéis de vértices do antebraço: os t (no bind novo) dos vértices com peso no antebraço ou no punho, agrupados
 * quando a distância entre vizinhos passa de 0,03. Mostra se a malha tem divisões para os ossos de torção.
 */
function forearmRings(verts, bones, P, s) {
  const lo = bones[`LowerArm${s}`], wr = bones[`Wrist${s}`], E = P.get(lo), W = P.get(wr), ts = [];
  for (const t of verts) for (let i = 0; i < t.n; i++) {
    if (weightOn(t, i, (b) => b === lo || b === wr) < 0.5) continue;
    const x = param(_v1.fromArray(t.p, i * 3), E, W);
    if (x > -0.05 && x < 1.05) ts.push(x);
  }
  ts.sort((a, b) => a - b);
  const rings = [];
  for (const x of ts) { const r = rings.at(-1); if (r && x - r.max < 0.03) { r.max = x; r.n++; } else rings.push({ min: x, max: x, n: 1 }); }
  const real = rings.filter((r) => r.n >= 4);
  return { count: real.length, t: real.map((r) => [+r.min.toFixed(3), +r.max.toFixed(3)]) };
}

/**
 * Espalha os pesos do braço pelos ossos de torção (no bind novo, t medido na geometria do bake):
 *  - LowerArm: tendas lineares em t ∈ [0, 1] centradas em 0, 1/3, 2/3 e 1 (LowerArm, Twist1, Twist2, Twist3), então a
 *    fração de torção cresce linear do cotovelo (0) ao punho (1); antes do cotovelo fica no LowerArm, depois do punho
 *    vai para o Twist3. O peso do Wrist não muda: a mão dobra com ele e, no punho da manga (t ≈ 0,9–1,05), a mistura
 *    LowerArm↔Wrist do arquivo vira Twist3↔Wrist, suave (no homem o Wrist sobe de ~0,1 em t ≈ 0,88 a ~0,75 em
 *    t ≈ 1,03); então a dobra do punho leva só a borda da manga, e a torção chega inteira nela pelos dois ossos;
 *  - UpperArm: o UpperArmTwist leva tudo até t = 0,25 e cai linear até o cotovelo (t = 1), então o deltoide recebe
 *    metade da rotação do úmero e o cotovelo, ela inteira.
 * No fim, no máximo 4 influências (as menores saem) e soma 1.
 */
function reweight(m, bones, P, M, trunc) {
  const { position: pos, skinIndex: si, skinWeight: sw } = m.geometry.attributes, list = m.skeleton.bones;
  const index = new Map(list.map((b, i) => [b, i]));
  const sides = SIDES.map((s) => {
    const up = bones[`UpperArm${s}`], lo = bones[`LowerArm${s}`], wr = bones[`Wrist${s}`], ut = bones[`UpperArmTwist${s}`];
    const tw = [1, 2, 3].map((k) => bones[`LowerArmTwist${k}${s}`]);
    if (!ut || tw.some((b) => !index.has(b)) || !index.has(ut)) return null;
    return {
      up: index.get(up), lo: index.get(lo), ut: index.get(ut), fore: [index.get(lo), ...tw.map((b) => index.get(b))],
      S: P.get(up), E: P.get(lo), W: P.get(wr),
    };
  }).filter(Boolean);
  if (!sides.length) return trunc;
  const p = V3();
  for (let i = 0; i < pos.count; i++) {
    const inf = new Map();
    for (let k = 0; k < MAX_INF; k++) { const w = sw.getComponent(i, k); if (w > 0) inf.set(si.getComponent(i, k), (inf.get(si.getComponent(i, k)) ?? 0) + w); }
    let touched = false;
    for (const A of sides) {
      const wl = inf.get(A.lo) ?? 0, wu = inf.get(A.up) ?? 0;
      if (wl <= 0 && wu <= 0) continue;
      touched = true; p.fromBufferAttribute(pos, i).applyMatrix4(M);
      if (wl > 0) {
        const t = clamp(param(p, A.E, A.W), 0, 1);
        inf.delete(A.lo);
        FORE_T.forEach((c, j) => { const w = wl * Math.max(0, 1 - Math.abs(t - c) * 3); if (w > 0) inf.set(A.fore[j], (inf.get(A.fore[j]) ?? 0) + w); });
      }
      if (wu > 0) {
        const keep = upperKeep(param(p, A.S, A.E));
        inf.set(A.up, wu * keep);
        if (keep < 1) inf.set(A.ut, (inf.get(A.ut) ?? 0) + wu * (1 - keep));
      }
    }
    if (!touched) continue;
    const ws = [...inf].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
    if (ws.length > MAX_INF) { trunc.count++; trunc.max = Math.max(trunc.max, ...ws.slice(MAX_INF).map(([, w]) => w)); ws.length = MAX_INF; }
    const tot = ws.reduce((a, [, w]) => a + w, 0);
    const g = (k) => ws[k] ?? [0, 0];
    si.setXYZW(i, g(0)[0], g(1)[0], g(2)[0], g(3)[0]);
    sw.setXYZW(i, g(0)[1] / tot, g(1)[1] / tot, g(2)[1] / tot, g(3)[1] / tot);
  }
  si.needsUpdate = true; sw.needsUpdate = true;
  return trunc;
}
/** fração do peso do braço que fica no UpperArm: 0 até UPPER_T, linear até 1 no cotovelo */
const upperKeep = (t) => clamp((t - UPPER_T) / (1 - UPPER_T), 0, 1);

// ───────── cápsulas ─────────

/** segmentos: nome, osso âncora, ossos cujos vértices (por peso dominante) entram, eixo ('bone' = +Y do osso, 'pca') */
const CAPSULES = [
  ['head', 'Head', ['Head'], 'bone'], ['neck', 'Neck', ['Neck'], 'bone'],
  ['chest', 'Chest', ['Chest', 'ShoulderL', 'ShoulderR'], 'pca'], ['torso', 'Torso', ['Torso'], 'pca'],
  ['abdomen', 'Abdomen', ['Abdomen'], 'pca'], ['hips', 'Hips', ['Hips', 'Body', 'Root'], 'pca'],
  ...SIDES.flatMap((s) => [
    [`upperArm${s}`, `UpperArm${s}`, [`UpperArm${s}`, `UpperArmTwist${s}`], 'bone'],
    [`foreArm${s}`, `LowerArm${s}`, [`LowerArm${s}`, `LowerArmTwist1${s}`, `LowerArmTwist2${s}`, `LowerArmTwist3${s}`], 'bone'],
    // palma: punho e metacarpos (o osso 1 de cada dedo fica dentro da palma)
    [`hand${s}`, `Wrist${s}`, [`Wrist${s}`, `Index1${s}`, `Middle1${s}`, `Ring1${s}`, `Pinky1${s}`], 'bone'],
    [`thigh${s}`, `UpperLeg${s}`, [`UpperLeg${s}`], 'bone'], [`shin${s}`, `LowerLeg${s}`, [`LowerLeg${s}`], 'bone'],
    [`foot${s}`, `Foot${s}`, [`Foot${s}`], 'pca'],
  ]),
];
function fitCapsules(verts, bones, worldOf) {
  const owner = new Map(); // osso → índice do segmento
  CAPSULES.forEach(([, , list], k) => list.forEach((n) => bones[n] && owner.set(bones[n], k)));
  const pts = CAPSULES.map(() => []);
  for (const t of verts) for (let i = 0; i < t.n; i++) {
    let best = -1, bw = 0;
    for (let k = 0; k < MAX_INF; k++) { const w = t.sw.getComponent(i, k); if (w > bw) { bw = w; best = t.si.getComponent(i, k); } }
    const k = best >= 0 ? owner.get(t.bones[best]) : undefined;
    if (k !== undefined) pts[k].push(t.p[i * 3], t.p[i * 3 + 1], t.p[i * 3 + 2]);
  }
  const out = [];
  CAPSULES.forEach(([name, anchor, , mode], k) => {
    const bone = bones[anchor], M = bone && worldOf.get(bone);
    if (!M || pts[k].length < 12) return;
    const p = new Float64Array(pts[k]);
    const axis = mode === 'bone' ? V3().setFromMatrixColumn(M, 1).normalize() : principalAxis(p);
    const c = fitCapsule(p, axis);
    // referencial do osso sem a escala
    const bp = V3(), bq = new THREE.Quaternion(); M.decompose(bp, bq, _v1);
    const inv = new THREE.Matrix4().compose(bp, bq, _v1.set(1, 1, 1)).invert();
    out.push({ bone, name, a: c.a.applyMatrix4(inv), b: c.b.applyMatrix4(inv), r: c.r, cover: c.cover, out: c.out });
  });
  return out;
}
/** eixo de maior variância (iteração de potência na covariância) */
function principalAxis(p) {
  const n = p.length / 3, m = [0, 0, 0], C = new Float64Array(9);
  for (let i = 0; i < p.length; i++) m[i % 3] += p[i] / n;
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) C[r * 3 + k] += (p[i * 3 + r] - m[r]) * (p[i * 3 + k] - m[k]);
  let v = [1, 0.3, 0.2];
  for (let it = 0; it < 64; it++) {
    const w = [0, 1, 2].map((r) => C[r * 3] * v[0] + C[r * 3 + 1] * v[1] + C[r * 3 + 2] * v[2]), l = Math.hypot(...w) || 1;
    v = w.map((x) => x / l);
  }
  return V3().fromArray(v);
}
/**
 * Cápsula em volta dos pontos com o eixo dado (a reta passa pelo centroide): busca as pontas do segmento numa grade e,
 * para cada par, o raio que deixa COVER dos pontos dentro; fica a de menor volume.
 */
function fitCapsule(p, u) {
  const n = p.length / 3, c = V3();
  for (let i = 0; i < n; i++) { c.x += p[i * 3] / n; c.y += p[i * 3 + 1] / n; c.z += p[i * 3 + 2] / n; }
  const s = new Float64Array(n), d2 = new Float64Array(n), dist = new Float64Array(n);
  let s0 = Infinity, s1 = -Infinity;
  for (let i = 0; i < n; i++) {
    _v1.set(p[i * 3] - c.x, p[i * 3 + 1] - c.y, p[i * 3 + 2] - c.z);
    s[i] = _v1.dot(u); d2[i] = Math.max(0, _v1.lengthSq() - s[i] * s[i]);
    s0 = Math.min(s0, s[i]); s1 = Math.max(s1, s[i]);
  }
  const span = s1 - s0, K = Math.ceil(n * COVER) - 1, STEPS = 24;
  let best = null;
  const tryAB = (a, b) => {
    if (a > b) return;
    for (let q = 0; q < n; q++) { const e = Math.max(0, a - s[q], s[q] - b); dist[q] = Math.sqrt(d2[q] + e * e); }
    const r = select(dist, K), vol = Math.PI * r * r * (b - a) + (4 / 3) * Math.PI * r ** 3;
    if (!best || vol < best.vol) best = { a, b, r, vol };
  };
  // grade nas duas pontas (a ≤ b; a = b é uma esfera), depois um refino em volta da melhor
  const h = span / STEPS;
  for (let i = 0; i <= STEPS; i++) for (let j = 0; i + j <= STEPS; j++) tryAB(s0 + h * i, s1 - h * j);
  const { a: a0, b: b0 } = best;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) tryAB(clamp(a0 + (h * i) / 4, s0, s1), clamp(b0 + (h * j) / 4, s0, s1));
  let inside = 0, out = 0;
  for (let q = 0; q < n; q++) {
    const e = Math.max(0, best.a - s[q], s[q] - best.b), d = Math.sqrt(d2[q] + e * e);
    if (d <= best.r + 1e-9) inside++; else out = Math.max(out, d - best.r);
  }
  return { a: c.clone().addScaledVector(u, best.a), b: c.clone().addScaledVector(u, best.b), r: best.r, cover: inside / n, out };
}
/** k-ésimo menor valor (quickselect; mexe no array) */
function select(a, k) {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) {
    const piv = a[(lo + hi) >> 1];
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < piv) i++;
      while (a[j] > piv) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
  }
  return a[k];
}
