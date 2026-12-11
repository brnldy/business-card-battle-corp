// Personagens: os corpos de terno da Quaternius (CC0: Business Man e Formal Woman, mesmo esqueleto de 62 ossos)
// com um rig por cima, pronto para pose e animação:
//  - pose de base vinda das animações do próprio arquivo (Idle, Wave, Death…), por um AnimationMixer;
//  - IK de dois ossos que respeita a dobra do cotovelo: o braço dobra só no plano dele, sem torcer o osso;
//  - mão orientada (direção dos dedos e da palma) e dedos que fecham;
//  - tudo com peso, para misturar com a animação (ex.: numa cutscene, tirar as mãos da mesa e acenar).
// Os eixos de cada osso saem da pose de bind (T-pose) gravada no arquivo, então o mesmo código serve aos dois
// corpos e aos dois lados (o lado direito é o espelho do esquerdo, com os eixos locais invertidos).
import * as THREE from 'three';
import { model, clips } from './assets.js';
import { timeUniform } from './gfx.js';
import * as GR from './grime.js';
import { T } from './theme.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// no espaço do modelo o personagem olha para +Z, com +Y para cima e o lado esquerdo dele em +X
const FWD = V3(0, 0, 1), UP = V3(0, 1, 0), DOWN = V3(0, -1, 0);
const SIDES = ['L', 'R'];
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const THUMB_SPREAD = [1, 0.35, 0.2]; // quanto do giro do polegar cai em cada falange (a base leva quase tudo)

const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _c1 = V3(), _c2 = V3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v1 = V3(), _v2 = V3(), _v3 = V3();
/** b sem a componente ao longo de a (a unitário), normalizado */
const ortho = (a, b) => b.clone().addScaledVector(a, -a.dot(b)).normalize();
/** rotação que leva o par ortonormal (a1, a2) em (b1, b2) */
function alignPair(a1, a2, b1, b2, out = new THREE.Quaternion()) {
  _m1.makeBasis(a1, a2, _c1.crossVectors(a1, a2));
  _m2.makeBasis(b1, b2, _c2.crossVectors(b1, b2));
  return out.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
}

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
        const M = meshToRoot.clone().multiply(_m1.copy(m.skeleton.boneInverses[i]).invert());
        const p = V3(), q = new THREE.Quaternion(), s = V3(); M.decompose(p, q, s);
        this.bind.set(b, { p, q });
      });
    });
    this.arms = { L: this.#arm('L'), R: this.#arm('R') };
    this.hands = { L: this.#hand('L'), R: this.#hand('R') };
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
    };
  }
  #hand(s) {
    const fingers = [];
    for (const f of FINGERS) for (let k = 1; k <= 3; k++) {
      const b = this.bones[`${f}${k}${s}`], next = this.bones[`${f}${k + 1}${s}`]; if (!b || !next) continue;
      const y = this.local(b, this.bind.get(next).p.clone().sub(this.bind.get(b).p)), palm = ortho(y, this.local(b, DOWN));
      fingers.push({ b, k, f, axis: V3().crossVectors(y, palm).normalize(), base: this.bindLocal(b) });
    }
    const thumbs = [];
    for (let k = 1; k <= 3; k++) {
      const b = this.bones[`Thumb${k}${s}`], next = this.bones[`Thumb${k + 1}${s}`] ?? null; if (!b) continue;
      const tipP = next ? this.bind.get(next).p : null;
      const y = tipP ? this.local(b, tipP.clone().sub(this.bind.get(b).p)) : V3(0, 1, 0), palm = ortho(y, this.local(b, DOWN));
      thumbs.push({ b, k, axis: V3().crossVectors(y, palm).normalize(), base: this.bindLocal(b) });
    }
    return { fingers, thumbs, wrist: this.bones[`Wrist${s}`] };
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
  /**
   * Braço por IK. Todos os vetores no espaço do mundo:
   *   target = onde fica o punho; pole = para onde o cotovelo aponta;
   *   dir = para onde os dedos apontam; palm = para onde a palma olha; w = peso sobre a animação (0..1).
   */
  reach(s, { target, pole, dir, palm, w = 1 }) {
    const A = this.arms[s]; if (!A || w <= 0) return;
    const up = A.up.b, lo = A.lo.b, wr = A.wr.b;
    up.updateMatrixWorld(true);
    const S = up.getWorldPosition(V3()), E0 = lo.getWorldPosition(V3()), W0 = wr.getWorldPosition(V3());
    const la = S.distanceTo(E0), lb = E0.distanceTo(W0);
    const to = _v1.copy(target).sub(S), d = THREE.MathUtils.clamp(to.length(), Math.abs(la - lb) + 1e-3, (la + lb) * 0.999), ax = to.normalize();
    // cotovelo pela lei dos cossenos, do lado do "pole"
    const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
    const side = ortho(ax, pole);
    const E = S.clone().addScaledVector(ax, x).addScaledVector(side, h), W = S.clone().addScaledVector(ax, d);
    const uDir = E.clone().sub(S).normalize(), lDir = W.clone().sub(E).normalize();
    let n = V3().crossVectors(uDir, lDir);
    n = n.lengthSq() > 1e-8 ? n.normalize() : V3().crossVectors(ax, side).negate().normalize();
    // rotações de mundo de cada osso; depois viram locais (relativas ao pai já resolvido) e se misturam por peso
    const qU = alignPair(A.up.y, A.up.z, uDir, n), qL = alignPair(A.lo.y, A.lo.z, lDir, n);
    const fdir = dir.clone().normalize(), qH = alignPair(A.wr.y, A.wr.z, fdir, ortho(fdir, palm));
    up.parent.getWorldQuaternion(_q1);
    const lU = _q1.clone().invert().multiply(qU), lL = qU.clone().invert().multiply(qL), lH = qL.clone().invert().multiply(qH);
    up.quaternion.slerp(lU, w); lo.quaternion.slerp(lL, w); wr.quaternion.slerp(lH, w);
    up.updateMatrixWorld(true);
  }
  /** dedos: curl[k-1] = quanto cada falange fecha (radianos, a partir da mão aberta); thumb = polegar; w = peso */
  fingers(s, { curl = [0.2, 0.3, 0.2], thumb = 0.2, w = 1 } = {}) {
    const H = this.hands[s]; if (!H || w <= 0) return;
    for (const f of H.fingers) f.b.quaternion.slerp(f.base.clone().multiply(_q1.setFromAxisAngle(f.axis, curl[f.k - 1] ?? 0)), w);
    for (const t of H.thumbs) t.b.quaternion.slerp(t.base.clone().multiply(_q1.setFromAxisAngle(t.axis, thumb * THUMB_SPREAD[t.k - 1])), w);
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
const LOOK_UP = -0.45; // quanto as pessoas levantam o rosto para encarar o jogador (radianos)
const SUIT = '#1d2026', SHIRT = '#a9a5a0';
const HAND = 0.86;     // mãos um pouco menores que as do modelo
// o que pode encostar no tampo: as mãos e as mangas; e o tronco, quando o rival desaba
const ARMS_ON_TABLE = /^(Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d|LowerArm|UpperArm)[LR]$/;
const TRUNK = /^(Torso|Chest|Neck|Head|Shoulder[LR])$/;
const SLUMP_MAX = 0.32; // o máximo que o tronco cai a mais na derrota (radianos), se a mesa deixar
const GAP = 0.012;      // folga entre o corpo e o tampo

const mesh = (g, m) => new THREE.Mesh(g, m);
const cyl = (rt, rb, h, seg, m) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const M = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const shadow = (o) => { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); return o; };
function tune(o, fn) { o.traverse((c) => { if (c.isMesh) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => fn(m, c)); }); return o; }

// paleta do Business Man: 8 faixas (terno, camisa, gravata, pele, cabelo, cabelo, …); troca só pele e cabelo
function manPalette(srcMap, look) {
  const img = srcMap?.image, W = 32, H = 4, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); if (img) g.drawImage(img, 0, 0, W, H);
  const hair = look.hair === 'skin' ? look.skin : look.hair;
  [[3, look.skin], [4, hair], [5, hair]].forEach(([k, col]) => { if (col) { g.fillStyle = col; g.fillRect(k * 4, 0, 4, H); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.flipY = false; t.generateMipmaps = false;
  return t;
}

/**
 * Monta um rival: corpo + rig + cabeça (TV ou pessoa) + crachá.
 *   place = { position: [x, y, z], scale } · table = { top, edge } (altura do tampo e z da borda do lado do rival)
 *   badgeMat = material do crachá (uma textura só, compartilhada)
 * Devolve o objeto que duel.js usa (group, head, face, arms, tick…) e o rig, para poses e cutscenes.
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
    tune(man, (m, c) => { const col = { Skin: look.skin, Red: /Head/.test(c.name) ? look.hair : '#141210', Brown: '#1c1512', LimeGreen: SUIT, Gold: SHIRT }[m.name]; if (col) m.color.set(col); });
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
  rig.play('Idle_Neutral', { fade: 0 });
  // Pose da mesa: em pé atrás dela, curvado para a frente. As mãos têm três situações, misturadas por peso:
  //  - mesa: espalmadas no tampo, cotovelos para fora e para trás (quando não há cartas na mão);
  //  - leque: as duas seguram o leque de cartas na frente do peito (o leque abre conforme o número de cartas);
  //  - levar: uma mão vai até um ponto da mesa (pegar a carta do leque, pôr a carta no lugar) e volta.
  // Valores no espaço do mundo, para o lado esquerdo do rival (+x); o direito é o espelho em x.
  const pose = {
    lean: 0.2,                    // inclinação do tronco (radianos)
    slump: SLUMP_MAX,             // quanto o tronco cai a mais quando o rival perde (plant() limita pela mesa)
    reachLean: 0.22,              // quanto o tronco se inclina a mais para levar uma carta longe na mesa
    hand: [1.45, table.top + 0.17, table.edge + 0.18], // punho na mesa (a altura é acertada por plant(), logo abaixo)
    deadLift: 0,                  // ajuste da altura das mãos na derrota (plant())
    gestPole: 0,                  // no gesto antigo (arms[i]), o cotovelo sobe (+) ou desce (-); baixar encosta na mesa
    deadPole: 0.8,                // na derrota o cotovelo sobe: o antebraço deita no tampo junto com a mão
    pole: [1.0, -0.35, -0.7],     // cotovelo aponta para fora, para trás e um pouco para baixo
    dir: [-0.35, 0.1, 1.0],       // dedos para a frente e um pouco para dentro; os nós dos dedos levemente erguidos
    palm: [0.05, -1, 0.1],        // palma no tampo
    curl: [0.04, 0.2, 0.16],      // dedos quase retos: a ponta e a base da palma encostam juntas no tampo
    thumb: -0.22,                 // polegar erguido até a altura da palma, deitado no tampo (positivo fecha para baixo)
    // leque: o pé do leque (onde as cartas se cruzam; a altura é acertada por plant()) e a forma
    grip: [0, table.top + 0.5, table.edge + 0.42],
    fan: { r: 0.3, step: 0.16, arc: 1.1, tilt: -0.3, scale: 0.95 }, // raio, abertura por carta e total, inclinação
    // as mãos seguram as pontas de baixo do leque: antebraços deitados no tampo, mãos inclinadas para dentro e para cima
    hold: { hand: [1.15, -0.32, 0.15], pole: [1.0, -0.3, -0.9], dir: [-0.75, 0.45, 0.1], palm: [-0.3, -0.4, -1], curl: [0.25, 0.4, 0.3], thumb: 0.3 },
    w: 1,                         // peso da pose da mesa sobre a animação (0 = só a animação)
  };
  const P = pose, st = { cards: 0, hold: 0, carry: { L: null, R: null } };
  const qLean = new THREE.Quaternion(), right = V3(), qOpp = new THREE.Quaternion();
  const vec = (a, sx) => V3(a[0] * sx, a[1], a[2]);
  const lerpN = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const mix = (a, b, t) => ({
    target: a.target.lerp(b.target, t), pole: a.pole.lerp(b.pole, t), dir: a.dir.lerp(b.dir, t), palm: a.palm.lerp(b.palm, t),
    curl: lerpN(a.curl, b.curl, t), thumb: a.thumb + (b.thumb - a.thumb) * t,
  });
  // mesa; derrotado (k = 0..1), o rival desaba: o tronco cai sobre a mesa e as mãos escorregam para a frente
  const tablePose = (sx, k) => ({
    target: vec(P.hand, sx).add(V3(-sx * 0.15 * k, P.deadLift * k, 0.45 * k)), pole: vec(P.pole, sx).add(V3(0, P.deadPole * k, 0)),
    dir: vec(P.dir, sx), palm: vec(P.palm, sx), curl: P.curl, thumb: P.thumb,
  });
  const holdPose = (sx) => {
    const h = P.hold;
    return { target: vec(P.grip, 1).add(vec(h.hand, sx)), pole: vec(h.pole, sx), dir: vec(h.dir, sx), palm: vec(h.palm, sx), curl: h.curl, thumb: h.thumb };
  };
  // levar: a palma pousa na metade de trás do ponto c (o centro de uma carta), dedos para a frente; a altura do punho
  // acima do ponto é a mesma que plant() achou para a mão no tampo, então a mão encosta na carta sem atravessar a mesa
  const PALM = 0.42, BACK = 0.3; // do punho ao meio da palma; quanto a palma fica atrás do centro da carta
  const carryPose = (sx, c) => {
    const d = V3(-0.15 * sx, 0, 1).normalize();
    const target = c.clone().addScaledVector(d, -PALM - BACK); target.y = Math.max(c.y, table.top) + P.hand[1] - table.top;
    return { target, pole: vec(P.pole, sx).add(V3(0, 0.5, 0)), dir: d.setY(0.08), palm: V3(0.05 * sx, -1, 0.05), curl: [0.08, 0.22, 0.18], thumb: P.thumb };
  };
  const armPose = (sx, s, g, k) => {
    let a = tablePose(sx, k);
    const hw = st.hold * (1 - k); if (hw > 0.001) a = mix(a, holdPose(sx), hw);
    const c = st.carry[s]; if (c && c.w > 0.001) a = mix(a, carryPose(sx, c.get()), c.w * (1 - k));
    // gesto antigo (arms[i].rotation.x; o laboratório usa): a mão sobe, vai para a frente e a palma vira para o jogador
    if (g > 0) {
      a.target.add(V3(-sx * 0.45 * g, 0.7 * g, 0.85 * g)); a.pole.y += P.gestPole * g;
      a.dir.lerp(V3(-sx * 0.3, 0.35, 1), g); a.palm.lerp(V3(0, -0.6, 0.8), g); a.curl = a.curl.map((x) => x * (1 - g * 0.7));
    }
    return a;
  };
  const solve = (g0 = 0, g1 = 0, t = 0, k = 0) => {
    const cw = Math.max(st.carry.L?.w ?? 0, st.carry.R?.w ?? 0), lean = P.lean + P.slump * k + P.reachLean * cw * (1 - k);
    // tronco: a inclinação se divide entre tronco e peito (em torno do eixo lateral do rival); respiração no peito
    opp.updateMatrixWorld(true); right.set(1, 0, 0).applyQuaternion(opp.getWorldQuaternion(qOpp));
    qLean.setFromAxisAngle(right, lean * 0.5 * P.w); rig.turnWorld(B.Torso, qLean);
    qLean.setFromAxisAngle(right, (lean * 0.5 + Math.sin(t * 1.1) * 0.014 * (1 - k)) * P.w); rig.turnWorld(B.Chest, qLean);
    SIDES.forEach((s, i) => {
      const sx = i === 0 ? 1 : -1, a = armPose(sx, s, i === 0 ? g0 : g1, k);
      rig.reach(s, { target: a.target, pole: a.pole, dir: a.dir, palm: a.palm, w: P.w });
      rig.fingers(s, { curl: a.curl, thumb: a.thumb, w: P.w });
    });
  };
  rig.update(0); solve();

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
  opp.updateMatrixWorld(true); cb?.attach(badge);
  // cabeça: o pivô (que duel.js gira) passa para o osso. TV: o giro vai direto; pessoas: encaram o jogador e,
  // derrotadas, tombam para a frente
  const qh = new THREE.Quaternion(), eh = new THREE.Euler();
  const turnHead = (dead) => {
    if (!headBone) return;
    const r = head.rotation;
    if (look.tv) eh.set(r.x, r.y, r.z);
    else eh.set((r.x - 0.14) * 0.8 + LOOK_UP * (1 - dead) + dead * 0.55, r.y * 0.8, r.z * 0.8);
    headBone.quaternion.multiply(qh.setFromEuler(eh));
  };
  // Apoio na mesa, medido na malha deformada (sem chute):
  //  - vivo: a altura do punho que faz mãos e mangas encostarem no tampo sem atravessá-lo;
  //  - derrotado: quanto o tronco pode cair até encostar na borda (cada corpo tem o seu limite) e a altura das mãos.
  // A orientação das mãos é fixa no mundo, então uma medida por pose vale para sempre. Chamar de novo após mudar a pose.
  const over = (p) => p.z > table.edge; // só o que está em cima do tampo
  const tvLow = () => (look.tv ? new THREE.Box3().setFromObject(headBone ?? opp, true).min.y : Infinity);
  const at = (k) => { rig.update(0); solve(0, 0, 0, k); head.rotation.set(0.14, 0, 0); turnHead(k); opp.updateMatrixWorld(true); };
  const drop = () => { const low = rig.lowest(ARMS_ON_TABLE, over); return Number.isFinite(low) ? table.top + GAP - low : 0; };
  const plant = () => {
    const keep = { hold: st.hold, carry: st.carry }; st.hold = 0; st.carry = { L: null, R: null };
    at(0); pose.hand[1] += drop();
    st.hold = 1; at(0); pose.grip[1] += drop(); st.hold = 0; // leque: antebraços no tampo, sem atravessá-lo
    let a = 0, b = SLUMP_MAX;
    for (let i = 0; i < 7; i++) {
      pose.slump = (a + b) / 2; at(1);
      if (Math.min(rig.lowest(TRUNK, over), tvLow()) >= table.top + GAP) a = pose.slump; else b = pose.slump;
    }
    pose.slump = a; at(1); pose.deadLift += drop();
    Object.assign(st, keep);
    head.rotation.set(0, 0, 0); rig.update(0); solve();
  };
  plant();
  const arms = [new THREE.Object3D(), new THREE.Object3D()];
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ea = new THREE.Euler(), ZAX = V3(0, 0, 1), flat = V3();
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  let last = null, slump = 0;
  return {
    group: opp, head, face: faceU, arms, bones: B, rig, pose, plant, baseY, headRest, tv: !!look.tv,
    fanScale: P.fan.scale,
    /** quantas cartas o rival tem na mão: com alguma, as mãos seguram o leque; sem nenhuma, voltam ao tampo */
    holdCards(n) { st.cards = n; },
    /**
     * Lugar (pos, quat no mundo) da carta i de n no leque que o rival segura. Na derrota as cartas caem na mesa.
     */
    fanSlot(i, n, pos, quat) {
      const f = P.fan, k = i - (n - 1) / 2, step = n > 1 ? Math.min(f.step, f.arc / (n - 1)) : 0, phi = k * step;
      // giram em volta do pé do leque, de costas para o jogador e inclinadas para trás
      qa.setFromEuler(ea.set(f.tilt, Math.PI, 0)); quat.copy(qa).multiply(qb.setFromAxisAngle(ZAX, phi));
      pos.set(-Math.sin(phi) * f.r, Math.cos(phi) * f.r, 0).applyQuaternion(qa).add(vec(P.grip, 1)); pos.z += i * 0.004;
      if (slump > 0.001) { // derrotado: o leque cai, de face para baixo, na frente dele
        flat.set(k * 0.22, table.top + 0.012 + i * 0.003, table.edge + 0.95 + Math.abs(k) * 0.03);
        pos.lerp(flat, smooth(slump * 1.4)); quat.slerp(qb.setFromEuler(ea.set(Math.PI / 2, 0, -phi * 0.6)), smooth(slump * 1.4));
      }
      return pos;
    },
    /**
     * Uma mão vai até `to` (Vector3 ou função que devolve um, no mundo; segue o ponto enquanto ele se mexe), fica e volta.
     * delay = espera antes de sair; a = ida, h = parada, b = volta (segundos). side: 'L' | 'R' (sem lado: a mão do
     * lado do ponto). Devolve o lado.
     */
    reachTo(to, { delay = 0, a = 0.26, h = 0.3, b = 0.42, side } = {}) {
      const get = typeof to === 'function' ? to : () => to;
      const s = side ?? (get().x >= 0 ? 'L' : 'R'), prev = st.carry[s], w = prev?.w ?? 0;
      st.carry[s] = { get, a, h, b, w, t: w > 0 ? a * w : -delay };
      return s;
    },
    // a cada quadro: animação de base, pose da mesa (IK) e a cabeça
    tick(t) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
      rig.update(dt);
      opp.updateMatrixWorld(true);
      slump += (faceU.uDead.value - slump) * Math.min(1, dt * 1.6);
      st.hold += ((st.cards > 0 ? 1 : 0) - st.hold) * Math.min(1, dt * 3);
      for (const s of SIDES) {
        const c = st.carry[s]; if (!c) continue;
        c.t += dt; c.w = c.t < 0 ? c.w : c.t < c.a ? Math.max(c.w, smooth(c.t / c.a)) : c.t < c.a + c.h ? 1 : smooth(1 - (c.t - c.a - c.h) / c.b);
        if (c.t >= c.a + c.h + c.b) st.carry[s] = null;
      }
      solve(Math.min(1, -arms[0].rotation.x * 4.5), Math.min(1, -arms[1].rotation.x * 4.5), t, slump);
      turnHead(slump);
    },
  };
}

// mangas: o Formal Woman vem com os braços de fora. Os triângulos do braço (pelo peso dos ossos) ganham o tecido do
// terno, e a faixa perto do punho vira o punho da camisa; as mãos continuam de pele.
function sleeves(part) {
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
function cutHair(hair, skin, style) {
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
function dressHead(bone, skin, hairPart, look) {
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
function makeTvHead() {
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
