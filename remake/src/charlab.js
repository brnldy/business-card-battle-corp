// Laboratório dos personagens (só no build de desenvolvimento): http://localhost:5178/dist/personagens.html
// O rival na sala do duelo, com câmera livre, troca de look, a pose da mesa (IK), gestos e as animações do arquivo
// misturadas por peso. Serve para conferir o rig (braços, mãos, cabeça), o leque de cartas que o rival segura e a mão
// pondo a carta na mesa, e para ensaiar cutscenes.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadAll } from './assets.js';
import { Gfx, timeUniform, updateTweens, tween, ease } from './gfx.js';
import { buildScene, RIVAL_LOOKS } from './scene.js';
import { T } from './theme.js';
import { CARD, LAYOUT, cardBackTexture } from './textures.js';

const CAMS = {
  jogador: { pos: [0, 4.75, 4.7], look: [0, 0.3, 0] },
  frente: { pos: [0, 3.2, 3.5], look: [0, 1.6, -4] },
  rosto: { pos: [0, 2.3, 1.2], look: [0, 1.9, -3.4] },
  lado: { pos: [7, 2.5, -3.2], look: [0, 1.0, -3.4] },
  tres: { pos: [4.5, 3.5, 1.5], look: [0, 1.2, -3.6] },
  cima: { pos: [0, 9, -1.5], look: [0, 0, -3.3] },
  costas: { pos: [2.5, 4, -9], look: [0, 0.8, -3] },
};

const css = `
  body{margin:0;background:#050806;color:#cfd8cc;font:13px/1.35 system-ui,sans-serif;overflow:hidden}
  #gl{position:fixed;inset:0;width:100vw;height:100vh;display:block}
  #panel{position:fixed;top:10px;right:10px;width:250px;max-height:calc(100vh - 20px);overflow:auto;background:rgba(10,14,12,.88);border:1px solid #2b3a33;border-radius:8px;padding:10px 12px}
  #panel h1{font-size:14px;margin:0 0 8px} #panel h2{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8fa79a;margin:12px 0 6px}
  #panel button{background:#1b2621;color:#dfe8dc;border:1px solid #33453c;border-radius:5px;padding:4px 7px;margin:0 4px 4px 0;cursor:pointer;font:inherit}
  #panel button.on{background:#3b5a47;border-color:#7fe08a}
  #panel label{display:flex;align-items:center;gap:6px;margin:4px 0} #panel input[type=range]{flex:1}
  #panel select{width:100%;background:#1b2621;color:#dfe8dc;border:1px solid #33453c;border-radius:5px;padding:3px}
  #msg{position:fixed;left:10px;bottom:10px;color:#8fa79a;font-size:12px}`;
document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
document.body.insertAdjacentHTML('beforeend', `<canvas id="gl"></canvas><div id="panel"><h1>Personagens</h1>
  <h2>Look</h2><div id="looks"></div>
  <h2>Câmera</h2><div id="cams"></div>
  <h2>Pose da mesa</h2>
  <label>peso <input id="w" type="range" min="0" max="1" step="0.01" value="1"><span id="wv">1</span></label>
  <label>inclinação <input id="lean" type="range" min="-0.2" max="0.6" step="0.01" value="0.2"><span id="leanv">0.2</span></label>
  <div><button id="nod">acenar</button><button id="dead">derrotado</button></div>
  <h2>Cartas</h2>
  <label>na mão <input id="ncards" type="range" min="0" max="10" step="1" value="5"><span id="ncardsv">5</span></label>
  <div><button id="play">jogar carta</button><button id="trap">baixar virada</button><button id="clear">limpar mesa</button></div>
  <h2>Animação do arquivo</h2><select id="clip"></select>
  <div style="margin-top:6px"><button id="playclip">tocar (solta a mesa)</button><button id="mesa">voltar à mesa</button></div>
  <h2>Imagem</h2><button id="post" class="on">filtro do jogo</button>
</div><div id="msg">carregando…</div>`);

const $ = (id) => document.getElementById(id);
let gfx, R, controls, post = true;
const st = { nod: 0 };

async function boot() {
  await loadAll((p) => { $('msg').textContent = `carregando… ${Math.round(p * 100)}%`; });
  gfx = new Gfx($('gl'));
  gfx.renderer.setClearColor(T.bg, 1);
  R = buildScene();
  const pm = new THREE.PMREMGenerator(gfx.renderer);
  R.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; R.scene.environmentIntensity = 0.16; pm.dispose();
  controls = new OrbitControls(R.camera, gfx.renderer.domElement); controls.enableDamping = true;
  setCam('frente');
  // painel
  for (const k of Object.keys(RIVAL_LOOKS)) $('looks').insertAdjacentHTML('beforeend', `<button data-look="${k}">${k}</button>`);
  for (const k of Object.keys(CAMS)) $('cams').insertAdjacentHTML('beforeend', `<button data-cam="${k}">${k}</button>`);
  $('panel').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.look) setLook(b.dataset.look);
    if (b.dataset.cam) setCam(b.dataset.cam);
  });
  $('nod').onclick = () => { st.nod = 1; };
  $('dead').onclick = () => { const f = R.opp.face, d = f.uDead.value ? 0 : 1; f.uDead.value = d; f.uOn.value = d ? 0.25 : 1; $('dead').classList.toggle('on', !!d); };
  $('w').oninput = () => { R.opp.pose.w = +$('w').value; $('wv').textContent = $('w').value; };
  $('lean').oninput = () => { R.opp.pose.lean = +$('lean').value; $('leanv').textContent = $('lean').value; };
  $('playclip').onclick = () => playClip($('clip').value);
  $('mesa').onclick = () => playClip('Idle_Neutral', 1);
  $('post').onclick = () => { post = !post; $('post').classList.toggle('on', post); };
  $('ncards').oninput = () => setCards(+$('ncards').value);
  $('play').onclick = () => playCard(false); $('trap').onclick = () => playCard(true);
  $('clear').onclick = () => { for (const c of cards.filter((c) => c.state !== 'hand')) { R.scene.remove(c.mesh); } cards = cards.filter((c) => c.state === 'hand'); };
  setCards(5);
  setLook(new URLSearchParams(location.search).get('look') ?? 'barba');
  window.addEventListener('resize', resize); resize();
  $('msg').textContent = 'arraste para girar · roda para aproximar · botão direito para mover';
  window.__LAB__ = { R, setLook, setCam, playClip, setCards, playCard, controls, dead: (d = 1) => { R.opp.face.uDead.value = d; R.opp.face.uOn.value = d ? 0.25 : 1; } };
  requestAnimationFrame(loop);
}
function setLook(k) {
  if (R.opp) { R.opp.face.uDead.value = 0; R.opp.face.uOn.value = 1; } $('dead').classList.remove('on');
  R.setRivalLook(k);
  document.querySelectorAll('[data-look]').forEach((b) => b.classList.toggle('on', b.dataset.look === k));
  const o = R.opp; $('clip').innerHTML = Object.keys(o.rig.clips).map((n) => `<option ${n === 'Wave' ? 'selected' : ''}>${n}</option>`).join('');
  $('w').value = o.pose.w; $('wv').textContent = o.pose.w; $('lean').value = o.pose.lean; $('leanv').textContent = o.pose.lean;
}
function setCam(k) {
  const c = CAMS[k]; R.camera.position.set(...c.pos); controls.target.set(...c.look); controls.update();
  document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === k));
}
// toca uma animação do arquivo; a pose da mesa sai (ou volta) junto, por peso
function playClip(name, mesa = 0) {
  const o = R.opp, from = o.pose.w;
  o.rig.play(name, { fade: 0.4 });
  tween(400, (k) => { o.pose.w = from + (mesa - from) * k; $('w').value = o.pose.w; $('wv').textContent = o.pose.w.toFixed(2); }, ease.inOut ?? ease.out);
}
// cartas de mentira (só o verso), para ver o leque nas mãos e a mão levando a carta até a mesa
let cards = [];
const cardGeo = new THREE.PlaneGeometry(CARD.w, CARD.h);
const Q_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
function newCard() {
  const mesh = new THREE.Mesh(cardGeo, new THREE.MeshStandardMaterial({ map: cardBackTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
  mesh.castShadow = true; R.scene.add(mesh);
  const dk = LAYOUT.oppDeck; mesh.position.set(dk.x, 0.05, dk.z); mesh.quaternion.copy(Q_DOWN);
  return { mesh, state: 'hand', tPos: new THREE.Vector3(), tQuat: new THREE.Quaternion(), hop: 0 };
}
function setCards(n) {
  let hand = cards.filter((c) => c.state === 'hand');
  while (hand.length < n) { const c = newCard(); cards.push(c); hand.push(c); }
  while (hand.length > n) { const c = hand.pop(); R.scene.remove(c.mesh); cards.splice(cards.indexOf(c), 1); }
  $('ncards').value = n; $('ncardsv').textContent = n;
}
// joga a última carta do leque numa casa livre da fileira do rival: mostrada (de face para cima) ou virada
function playCard(faceDown = false) {
  const hand = cards.filter((c) => c.state === 'hand'); if (!hand.length) return;
  const used = new Set(cards.filter((c) => c.slot).map((c) => c.slot));
  const row = faceDown ? LAYOUT.oppFx : LAYOUT.oppCr, slot = row.find((s) => !used.has(s)); if (!slot) return;
  const c = hand[hand.length - 1]; c.state = 'table'; c.slot = slot; c.hop = 1;
  c.tPos.set(slot.x, 0.014, slot.z); c.tQuat.copy(faceDown ? Q_DOWN : new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
  R.opp.reachTo(() => c.mesh.position, { a: 0.22, h: 0.5, b: 0.45 });
  $('ncards').value = hand.length - 1; $('ncardsv').textContent = hand.length - 1;
}
function updateCards(dt) {
  const hand = cards.filter((c) => c.state === 'hand'), n = hand.length;
  R.opp.holdCards(n);
  hand.forEach((c, i) => { R.opp.fanSlot(i, n, c.tPos, c.tQuat); c.mesh.scale.setScalar(R.opp.fanScale); });
  for (const c of cards) {
    const k = 1 - Math.exp(-dt * (c.state === 'hand' ? 10 : 5));
    c.hop = Math.max(0, c.hop - dt * 1.6);
    c.mesh.position.lerp(c.tPos, k); c.mesh.quaternion.slerp(c.tQuat, k);
    if (c.state !== 'hand') { c.mesh.scale.setScalar(1); c.mesh.position.y = Math.max(c.mesh.position.y, c.tPos.y + Math.sin(c.hop * Math.PI) * 0.35); }
  }
}
function resize() {
  gfx.resize(); R.camera.aspect = gfx.w / gfx.h; R.camera.updateProjectionMatrix();
  R.dust.material.uniforms.uScale.value = gfx.pointScale;
}
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  timeUniform.value = t; updateTweens(dt * 1000);
  const o = R.opp;
  o.group.position.y = o.baseY + Math.sin(t * 1.1) * 0.03;
  st.nod = Math.max(0, st.nod - dt * 2.4);
  o.head.rotation.set(0.14 + Math.sin(st.nod * Math.PI) * 0.14 + Math.sin(t * 0.7) * 0.015, Math.sin(t * 0.43) * 0.03, Math.sin(t * 0.31) * 0.035);
  updateCards(dt);
  o.tick(t);
  R.crtLight.position.set(o.group.position.x, o.group.position.y + o.headRest.y + 1.2, o.group.position.z + 2.4);
  R.crtLight.intensity = 4 * (o.tv ? 1 : 0.25);
  controls.update();
  if (post) gfx.render(R.scene, R.camera);
  else { gfx.renderer.setRenderTarget(null); gfx.renderer.clear(); gfx.renderer.render(R.scene, R.camera); }
}
boot();
