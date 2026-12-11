// Corpo da Quaternius (CC0): Universal Base Characters + Universal Animation Library (mesmo esqueleto de 65 ossos,
// nomes do manequim da Unreal). Teste do caminho "animação pronta + adaptação automática" (ver docs/PERSONAGENS.md §10).
//
// Aqui só o corpo: carregar (de roupa íntima, como vem no pacote gratuito), prender cabelo e barba ao osso
// da cabeça e redirecionar as animações do manequim para as proporções do corpo (só rotações, pela diferença em
// relação à pose de repouso no espaço do mundo; a bacia anda na escala da altura do quadril).
// Espaço do personagem: metros, olha para +Z, a esquerda dele em +X, pés em y = 0.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const V3 = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();

/**
 * Monta um corpo a partir das cenas já carregadas (GLTF):
 *   src = { body: gltf.scene, hair: [gltf.scene…], anims: gltf (com .scene = esqueleto do manequim e .animations) }
 * Devolve { root, bones, skinned, mixer, clips, H, play(name, opts) }.
 */
export function makeQBody(src, { skinTint = null, mirror = [] } = {}) {
  const root = new THREE.Group(); root.name = 'quaternius';
  const body = cloneSkinned(src.body);
  root.add(body);
  const bones = {}; let skinned = null;
  body.traverse((o) => {
    if (o.isBone) { bones[o.name] = o; o.userData.bind = o.quaternion.clone(); }
    if (o.isMesh) {
      o.material = o.material.clone(); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.isSkinnedMesh && /SuperHero|Superhero/i.test(o.name)) skinned = o;
    }
  });
  if (skinned && skinTint) skinned.material.color.set(skinTint);
  body.updateMatrixWorld(true);
  // cabelo, barba e sobrancelhas extras ("origem em 0": modelados no lugar, na pose de repouso): presos ao osso da cabeça
  const head = bones.Head;
  const headInv = head.matrixWorld.clone().invert();
  for (const h of src.hair ?? []) {
    const o = h.clone(true);
    o.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.castShadow = true; c.frustumCulled = false; } });
    o.updateMatrixWorld(true);
    const holder = new THREE.Group(); holder.name = 'cabelo';
    holder.applyMatrix4(headInv.clone().multiply(o.matrixWorld));
    while (o.children.length) holder.add(o.children[0]);
    head.add(holder);
  }
  const H = new THREE.Box3().setFromObject(body, true).max.y;
  const mixer = new THREE.AnimationMixer(body);
  const clips = {};
  for (const c of src.anims.animations) {
    clips[c.name] = retarget(c, src.anims.scene, body, bones);
    // espelhada (esquerda ↔ direita), como a "Mirror Data Table" da Unreal: <nome>_M
    if (mirror.includes(c.name)) { const m = retarget(c, src.anims.scene, body, bones, { mirror: true }); m.name = c.name + '_M'; clips[m.name] = m; }
  }
  const actions = {};
  const act = (name) => (actions[name] ??= mixer.clipAction(clips[name]));
  let cur = null;
  /** toca uma animação (troca suave); once = toca uma vez e para no fim */
  const play = (name, { fade = 0.35, once = false, speed = 1 } = {}) => {
    const a = act(name); if (!a) return null;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed;
    a.enabled = true; a.setEffectiveWeight(1);
    if (cur && cur !== a) a.crossFadeFrom(cur, fade, false); a.play();
    cur = a; return a;
  };
  // amostrador de clipe (pose de um instante, rotação local por osso), para as camadas por osso do agente
  const samplers = {};
  const sample = (name, t, out = {}) => {
    const sm = (samplers[name] ??= clips[name].tracks.filter((k) => k.name.endsWith('.quaternion')).map((k) => ({ bone: k.name.split('.')[0], it: k.createInterpolant(new Float32Array(4)) })));
    const tt = clamp01(t, clips[name].duration);
    for (const { bone, it } of sm) { const r = it.evaluate(tt); (out[bone] ??= Q()).set(r[0], r[1], r[2], r[3]); }
    return out;
  };
  return { root, body, bones, skinned, mixer, clips, H, play, action: act, sample };
}
const clamp01 = (t, d) => Math.min(d, Math.max(0, t));
const mirrorName = (n) => n.replace(/_l$/, '_#').replace(/_r$/, '_l').replace(/_#$/, '_r');
/** reflexão de uma rotação pelo plano de normal n (o plano do meio do corpo): eixo → 2(eixo·n)n − eixo, mesmo ângulo */
const mirrorQ = (q, n) => { const d = q.x * n.x + q.y * n.y + q.z * n.z; return q.set(2 * d * n.x - q.x, 2 * d * n.y - q.y, 2 * d * n.z - q.z, q.w); };

/**
 * Redireciona uma animação do manequim (src) para outro esqueleto com os mesmos nomes (dst), quadro a quadro:
 *   rotação no mundo do osso de destino = rotação no mundo do osso de origem · (repouso de origem)⁻¹ · repouso de destino
 * (as duas poses de repouso são a mesma pose T; muda o comprimento dos ossos e a "rolagem" de cada um).
 * A posição só vale para a bacia, na escala da altura do quadril.
 */
function retarget(clip, srcScene, dstRoot, dstBones, { mirror = false } = {}) {
  const srcBones = {}; srcScene.traverse((o) => { if (o.isBone || o.type === 'Object3D' || o.isObject3D) srcBones[o.name] = srcBones[o.name] ?? o; });
  const names = Object.keys(dstBones).filter((n) => srcBones[n]);
  // ordem pai → filho e pais (dentro do conjunto)
  const order = []; const seen = new Set();
  const visit = (o) => { if (dstBones[o.name] && !seen.has(o.name)) { seen.add(o.name); order.push(o.name); } for (const c of o.children) visit(c); };
  visit(dstRoot);
  const idx = {}; order.forEach((n, i) => { idx[n] = i; });
  const before = (a, n) => (idx[a] ?? Infinity) < idx[n];
  // rotação no mundo do pai do primeiro osso (o "Armature" e acima), na pose de repouso
  const parentWorld = (o) => { const q = Q(); if (o.parent) o.parent.getWorldQuaternion(q); return q; };
  srcScene.updateMatrixWorld(true); dstRoot.updateMatrixWorld(true);
  const restS = {}, restD = {}, restSL = {}, baseS = {}, baseD = {};
  for (const n of order) {
    restS[n] = srcBones[n].getWorldQuaternion(Q()); restD[n] = dstBones[n].getWorldQuaternion(Q());
    restSL[n] = srcBones[n].quaternion.clone();
    baseS[n] = parentWorld(srcBones[n]); baseD[n] = parentWorld(dstBones[n]);
  }
  const corr = {}; for (const n of order) corr[n] = restS[n].clone().invert().multiply(restD[n]);
  // espelho: o osso de destino n recebe o movimento do osso simétrico da origem, refletido pelo plano do meio
  // (normal = da mão direita para a esquerda, na pose T)
  const nM = mirror ? srcBones.hand_l.getWorldPosition(V3()).sub(srcBones.hand_r.getWorldPosition(V3())).normalize() : null;
  // trilhas de origem por osso
  const trk = {}; let pelvisPos = null;
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.');
    if (prop === 'quaternion') trk[node] = t;
    else if (prop === 'position' && node === 'pelvis') pelvisPos = t;
  }
  const hipK = dstBones.pelvis.getWorldPosition(V3()).y / Math.max(1e-3, srcBones.pelvis.getWorldPosition(V3()).y);
  // tempos: a 30 quadros por segundo (as trilhas da UAL são amostradas assim)
  const fps = 30, nF = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times = new Float32Array(nF); for (let i = 0; i < nF; i++) times[i] = Math.min(clip.duration, i / fps);
  const out = {}; for (const n of order) out[n] = new Float32Array(nF * 4);
  const ws = {}, wd = {}, tmp = Q(), lq = Q();
  const interp = {}; for (const n of order) if (trk[n]) interp[n] = trk[n].createInterpolant(new Float32Array(4));
  const restSInv = {}; for (const n of order) restSInv[n] = restS[n].clone().invert();
  for (let f = 0; f < nF; f++) {
    const t = times[f];
    // 1. pose da origem no mundo (todos os ossos)
    for (const n of order) {
      const sb = srcBones[n];
      if (interp[n]) { const r = interp[n].evaluate(t); lq.set(r[0], r[1], r[2], r[3]); } else lq.copy(restSL[n]);
      const ps = sb.parent && before(sb.parent.name, n) ? ws[sb.parent.name] : baseS[n];
      ws[n] = (ws[n] ?? Q()).copy(ps).multiply(lq);
    }
    // 2. destino: mesma rotação desde o repouso, no mundo (no espelho, a do osso simétrico, refletida)
    for (const n of order) {
      if (mirror) {
        const m = ws[mirrorName(n)] ? mirrorName(n) : n;
        mirrorQ(tmp.copy(ws[m]).multiply(restSInv[m]), nM);
        wd[n] = (wd[n] ?? Q()).copy(tmp).multiply(restD[n]);
      } else wd[n] = (wd[n] ?? Q()).copy(ws[n]).multiply(corr[n]);
      const db = dstBones[n];
      const pd = db.parent && before(db.parent.name, n) ? wd[db.parent.name] : baseD[n];
      tmp.copy(pd).invert().multiply(wd[n]);
      tmp.toArray(out[n], f * 4);
    }
  }
  const tracks = order.map((n) => new THREE.QuaternionKeyframeTrack(`${dstBones[n].name}.quaternion`, times, out[n]));
  if (pelvisPos) {
    const ip = pelvisPos.createInterpolant(new Float32Array(3)), pv = new Float32Array(nF * 3);
    const nP = mirror ? nM.clone().applyQuaternion(parentWorld(srcBones.pelvis).invert()) : null;
    const pp = V3();
    for (let f = 0; f < nF; f++) {
      const r = ip.evaluate(times[f]); pp.set(r[0], r[1], r[2]);
      if (nP) pp.addScaledVector(nP, -2 * pp.dot(nP));
      pv[f * 3] = pp.x * hipK; pv[f * 3 + 1] = pp.y * hipK; pv[f * 3 + 2] = pp.z * hipK;
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${dstBones.pelvis.name}.position`, times, pv));
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
