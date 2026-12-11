// Empacota o teste com os personagens da Quaternius (CC0) em assets/models/q_*.glb.
// Fonte: os pacotes gratuitos [Standard] do itch.io (quaternius.itch.io), extraídos em models_src/quaternius/:
//   ubc/            Universal Base Characters → "Base Characters/Godot - UE" (corpos + texturas)
//   hair/           Universal Base Characters → "Hairstyles/Origin at 0/glTF (Godot)" + Hairstyles/Textures/*.png
//   UAL1_Standard.glb, UAL2_Standard.glb   Universal Animation Library 1 e 2 → "Unreal-Godot" (sem root motion)
// Saída:
//   q_man.glb / q_woman.glb   corpo (texturas em WebP, 1024 px)
//   q_hair_<nome>.glb         cabelos, barba e sobrancelhas (presos à cabeça em tempo de execução)
//   q_anims.glb               só o esqueleto do manequim + as animações usadas (o corpo é redirecionado em tempo de execução)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { prune, resample } from '@gltf-transform/functions';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'models_src', 'quaternius'), out = path.join(root, 'assets', 'models');
const cli = path.join(root, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');
const run = (...a) => execFileSync(process.execPath, [cli, ...a], { stdio: 'pipe' });
const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + 'KB';
fs.mkdirSync(out, { recursive: true });

// corpos e cabelos: glTF → glb com texturas WebP menores
const pack = (input, id, size) => {
  const o = path.join(out, `${id}.glb`), tmp = o + '.tmp.glb';
  run('copy', input, tmp);
  run('resize', tmp, tmp, '--width', String(size), '--height', String(size));
  run('webp', tmp, o);
  fs.rmSync(tmp);
  console.log(id, kb(o));
};
pack(path.join(src, 'ubc', 'Superhero_Male_FullBody.gltf'), 'q_man', 1024);
pack(path.join(src, 'ubc', 'Superhero_Female_FullBody.gltf'), 'q_woman', 1024);
for (const h of ['Hair_SimpleParted', 'Hair_Beard', 'Eyebrows_Regular', 'Hair_Buns', 'Eyebrows_Female']) pack(path.join(src, 'hair', `${h}.gltf`), `q_hair_${h.toLowerCase()}`, 512);

// animações: esqueleto do manequim (pose de repouso, fonte do redirecionamento) + só as animações usadas
const KEEP = new Set([
  'A_TPose', 'Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Sitting_Exit', 'Driving_Loop', 'Interact', 'PickUp_Table',
  'Idle_Loop', 'Idle_Talking_Loop', 'Hit_Chest', 'Yes', 'Idle_No_Loop', 'Idle_FoldArms_Loop', 'Consume', 'Idle_TalkingPhone_Loop',
]);
const io = new NodeIO();
const doc = await io.read(path.join(src, 'UAL1_Standard.glb'));
const doc2 = await io.read(path.join(src, 'UAL2_Standard.glb'));
// as do UAL2 entram no documento do UAL1 (mesmo esqueleto: canais redirecionados pelo nome do nó)
const byName = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
const buf = doc.getRoot().listBuffers()[0];
for (const a of doc2.getRoot().listAnimations()) {
  if (!KEEP.has(a.getName()) || doc.getRoot().listAnimations().some((b) => b.getName() === a.getName())) continue;
  const na = doc.createAnimation(a.getName());
  const acc = (x) => doc.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setBuffer(buf);
  for (const ch of a.listChannels()) {
    const s = ch.getSampler(), node = byName.get(ch.getTargetNode().getName());
    if (!node) continue;
    const ns = doc.createAnimationSampler().setInput(acc(s.getInput())).setOutput(acc(s.getOutput())).setInterpolation(s.getInterpolation());
    na.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(ch.getTargetPath()).setSampler(ns));
  }
}
for (const a of doc.getRoot().listAnimations()) {
  if (!KEEP.has(a.getName())) { a.dispose(); continue; }
  // escala dos ossos não anima nada nesses arquivos, e a posição só conta na bacia (os corpos têm outros comprimentos
  // de osso: o redirecionamento usa só as rotações e a altura da bacia): o resto sai
  for (const ch of a.listChannels()) {
    const keep = ch.getTargetPath() === 'rotation' || (ch.getTargetPath() === 'translation' && ch.getTargetNode().getName() === 'pelvis');
    if (!keep) { const s = ch.getSampler(); ch.dispose(); s.dispose(); }
  }
}
// a malha do manequim sai; o esqueleto fica (a pele, sem malha, segura a pose de repouso)
for (const n of doc.getRoot().listNodes()) if (n.getMesh()) { const m = n.getMesh(); n.setMesh(null); m.dispose(); }
for (const m of doc.getRoot().listMaterials()) m.dispose();
await doc.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true, keepAttributes: false }));
const ao = path.join(out, 'q_anims.glb');
await io.write(ao, doc);
console.log('q_anims', kb(ao), doc.getRoot().listAnimations().map((a) => a.getName()).join(' '));
