// Personagem (fora do jogo): corpo + modelo de articulações + IK + movimento. É a FACHADA que o estúdio
// (chars/studio.js) usa e que o jogo vai usar quando os personagens forem para a mesa.
//
// Montagem (ver docs/PERSONAGENS.md):
//   body.js   proporções refeitas no bind (braço, antebraço, mão), ossos de torção, cápsulas de colisão
//   joints.js articulações anatômicas: graus de liberdade com nome, pose zero, amplitudes (anatomy.js)
//   ik.js     braço analítico com giro do cotovelo escolhido por conforto; pernas; tronco por sinergias
//   hand.js   dedos com eixos anatômicos, formas de mão, pinça lateral medida em cada corpo
//   motion.js executor: quadros-chave com o tronco otimizado, caminhos de mínimo solavanco, olhar, respiração
//   tasks.js  tarefas de mesa (leque, jogar carta, alcançar)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildBody } from './body.js';
import { Joints } from './joints.js';
import { Body as Rig, trunkZero } from './ik.js';
import { Hand, SHAPES } from './hand.js';
import { Performer } from './motion.js';
import { setFan, playCard, reach, fanHold } from './tasks.js';

/** corpos disponíveis: nome no estúdio → arquivo em assets/models */
export const BODIES = { homem: 'business_man', mulher: 'business_woman' };

const cache = new Map();
function loadGltf(file) {
  if (!cache.has(file)) cache.set(file, new GLTFLoader().loadAsync(`${window.__ASSET_BASE__ ?? '../'}assets/models/${file}.glb`));
  return cache.get(file);
}
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * @typedef {{ id: string, label: string, value: number, min: number, max: number, comfort: [number, number] }} Dof
 *   um grau de liberdade anatômico (radianos): valor atual, amplitude normal (min..max) e faixa confortável
 * @typedef {{ id: string, label: string, side: 'L'|'R'|null, dofs: Dof[] }} JointInfo
 * @typedef {{ top: number, edge: number, depth: number, width: number, slots: {x:number,z:number,w:number,h:number}[] }} Table
 *   mesa de teste, em unidades do modelo: tampo na altura `top`, borda de perto em z = `edge` (o personagem olha
 *   para +Z, a mesa fica na frente dele), fundura e largura; casas no tampo (centro x,z e tamanho)
 * @typedef {{ done: Promise<void>, cancel(): void }} TaskHandle
 */

/** frente do tronco (maior z dos vértices do tronco) na pose atual, no espaço do modelo */
function trunkFront(model) {
  let front = -Infinity; const v = V3(), hit = /^(Hips|Abdomen|Torso|Chest)$/;
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert();
  model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes, ok = m.skeleton.bones.map((b) => hit.test(b.name));
    m.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (ok[si.getComponent(i, k)]) w += sw.getComponent(i, k);
      if (w < 0.6) continue;
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      if (v.y > 0.8 && v.y < 1.45 && v.z > front) front = v.z;
    }
  });
  return front;
}

/**
 * Assento medido na malha com o corpo sentado: o tampo do assento fica no ponto mais baixo das nádegas/coxas
 * (afundando ~1 cm no estofado), o encosto logo atrás das costas, a frente um pouco antes da dobra do joelho.
 */
function measureSeat(model, rig) {
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert(), v = V3();
  const seat = rig.seat, hipC = rig.hipC0.clone().add(seat.drop);
  const kneeZ = (seat.knee.L.z + seat.knee.R.z) / 2;
  const low = /^(Hips|UpperLeg[LR])$/, backB = /^(Hips|Abdomen|Torso)$/;
  let minY = Infinity, back = Infinity;
  model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const { skinIndex: si, skinWeight: sw, position: pos } = m.geometry.attributes;
    const okL = m.skeleton.bones.map((b) => low.test(b.name)), okB = m.skeleton.bones.map((b) => backB.test(b.name));
    m.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      let wl = 0, wb = 0;
      for (let k = 0; k < 4; k++) { const j = si.getComponent(i, k), w = sw.getComponent(i, k); if (okL[j]) wl += w; if (okB[j]) wb += w; }
      if (wl < 0.5 && wb < 0.5) continue;
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      if (wl >= 0.5 && v.z > hipC.z - 0.25 && v.z < hipC.z + 0.2) minY = Math.min(minY, v.y);
      if (wb >= 0.5 && v.y < hipC.y + 0.35) back = Math.min(back, v.z);
    }
  });
  return { top: minY + 0.01, back: back - 0.005, front: kneeZ - 0.07, width: 0.46, hip: hipC, knee: seat.knee, feet: seat.feet };
}

/**
 * Carrega um personagem.
 * @param {'homem'|'mulher'} kind
 * @param {{ proportions?: object|null, twist?: boolean }} [opts] opções do corpo (body.js)
 */
export async function loadCharacter(kind = 'homem', opts = {}) {
  const gltf = await loadGltf(BODIES[kind] ?? kind);
  return makeCharacter(cloneSkinned(gltf.scene), kind, opts);
}

/**
 * Monta o personagem sobre um modelo já carregado (um clone só dele: os ossos são refeitos aqui). Síncrono — o jogo
 * usa com os modelos que já carregou (assets.js). Mudanças na malha que dependem dos nomes originais dos ossos
 * (roupa, cabelo) vêm ANTES: buildBody acrescenta ossos de torção.
 * @param {THREE.Object3D} model
 * @param {string} kind nome do corpo (só para o nome do grupo)
 * @param {{ proportions?: object|null, twist?: boolean }} [opts] opções do corpo (body.js)
 */
export function makeCharacter(model, kind = 'homem', opts = {}) {
  const body = buildBody(model, opts);
  model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } });
  const root = new THREE.Group(); root.name = `personagem:${kind}`; root.add(model);
  const props = new THREE.Group(); props.name = 'objetos'; root.add(props);
  const bones = body.bones;
  const J = new Joints(model, bones, body.bind);
  J.zeroPose();
  const rig = new Rig(J, body);
  const hands = { L: new Hand(J, 'L'), R: new Hand(J, 'R') };
  for (const s of ['L', 'R']) { hands[s].buildGrip(); J.zeroPose(); }
  rig.captureZero();
  const front0 = trunkFront(model);
  const rootBone = bones.Root, root0 = rootBone.position.clone();

  const ch = {
    kind, root, model, props, body, bones, H: body.H, J, rig, hands, table: null,
    stance: { table: null, standOff: 0.15, dz: 0, seated: false, seat: null },
    /** avança o relógio do personagem (tarefa atual + respiração) e resolve a pose */
    update(dt) { if (!ch.frozen) perf.update(Math.min(dt, 0.05)); },
    /**
     * Ambiente: mesa (ou null), distância da frente do tronco até a borda e se está sentado. O personagem recua ou
     * avança (o osso Root) para ficar a essa distância. Sentado, a cadeira sai das pernas dele (assento na altura da
     * dobra do joelho) e fica em ch.stance.seat ({ top, back, front, width, … }, espaço do modelo).
     */
    setStance({ table = null, standOff = 0.15, seated = false, fan = 5 } = {}) {
      ch.table = table; ch.stance.table = table; ch.stance.standOff = standOff; ch.stance.seated = !!seated;
      const dz = table ? (table.edge - standOff) - front0 : 0;
      ch.stance.dz = dz;
      // Root em espaço do modelo → posição local
      const p = J.bind.get(rootBone).p.clone().add(V3(0, 0, dz));
      rootBone.position.copy(root0);
      model.updateMatrixWorld(true);
      rootBone.position.copy(rootBone.parent.worldToLocal(model.localToWorld(p)));
      rootBone.updateMatrixWorld(true);
      const keep = ch.frozen; ch.frozen = false;
      J.zeroPose(); rootBone.position.copy(rootBone.parent.worldToLocal(model.localToWorld(p))); model.updateMatrixWorld(true);
      rig.captureZero();
      rig.sit(!!seated);
      rig.setTrunk(trunkZero());
      ch.stance.seat = seated ? measureSeat(model, rig) : null;
      ch.frozen = keep;
      perf.clear(); perf.trunk = trunkZero();
      for (const s of ['L', 'R']) if (perf.eff[s].mode !== 'rest' && !perf.eff[s].held) perf.eff[s].mode = 'rest';
      perf.fanHold = null;
      // fan: cartas do leque que o estúdio cria (0 = nenhuma: o jogo cuida das cartas e o leque é "virtual")
      if (table && !perf.fan && fan > 0) setFan(perf, fan);
      else if (perf.fan || table) perf.fanHold = fanHold(perf);
      if (table) perf.gaze.p.set(0, table.top, table.edge + 0.2);
      perf.render();
    },
    /** poses estáticas para conferir o rig: 'T' (bind), 'zero' (anatômica), 'descanso' (a do executor) */
    pose(name) {
      perf.clear();
      if (name === 'T') { ch.frozen = true; for (const [b, t] of J.bind) J.setWorld(b, t.q); for (const s of ['L', 'R']) hands[s].set(SHAPES.flat); return; }
      if (name === 'zero') { ch.frozen = true; J.zeroPose(); return; }
      ch.frozen = false; perf.render();
    },
    /** articulações anatômicas: valores atuais, amplitudes e conforto */
    joints() { return J.info(); },
    /** teste de amplitude: um grau de liberdade por vez a partir da pose zero */
    rom: {
      list: () => J.info(),
      set(jointId, dofId, value) {
        ch.frozen = true;
        const j = J.byId[jointId]; if (!j) return;
        rom.set(jointId, { ...(rom.get(jointId) ?? {}), [dofId]: value });
        J.zeroPose();
        for (const jj of J.list) if (rom.has(jj.id)) J.write(jj, rom.get(jj.id));
      },
      clear() { rom.clear(); ch.frozen = false; J.zeroPose(); perf.render(); },
    },
    /**
     * Tarefas: { kind: 'alcance', side, target } | { kind: 'carta', from: 'leque', to: índice da casa, faceUp, readable }.
     * readable: para quem a carta fica de pé na mesa — 'opponent' (padrão: como no jogo, as cartas do oponente
     * ficam legíveis para o jogador do outro lado; duel.js slotPose usa Q_UP para os dois lados) ou 'self'.
     * Devolve { done, cancel }.
     */
    play(task) {
      ch.frozen = false;
      let res = null;
      if (task.kind === 'alcance') reach(perf, task.side ?? 'R', task.target.clone().sub(V3(0, 0, 0)));
      else if (task.kind === 'carta') {
        if (!perf.fan?.cards.length) setFan(perf, 5);
        res = playCard(perf, { slot: task.to, faceUp: task.faceUp !== false, index: task.index ?? null, readable: task.readable ?? 'opponent', show: task.show ?? 0, speed: task.speed ?? 1 });
      }
      let cancelled = false;
      const done = new Promise((resolve) => {
        const check = () => { if (cancelled || !perf.busy) resolve(); else setTimeout(check, 30); };
        check();
      });
      return { done, cancel() { cancelled = true; perf.clear(); }, info: res };
    },
    /** leque na mão esquerda com n cartas */
    fan(n = 5) { setFan(perf, n); },
    debug: { trail: null, targets: [] },
  };
  const rom = new Map();
  const perf = new Performer(ch);
  ch.perf = perf;
  ch.debug.trail = perf.trail;
  perf.render();
  return ch;
}
