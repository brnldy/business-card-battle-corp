import * as glass from './ds/glass.js';
import * as THREE from 'three';
import { loadAll } from './assets.js';
import { Gfx, Particles, timeUniform, updateTweens } from './gfx.js';
import { buildScene } from './scene.js';
import { buildStreet } from './street.js';
import { buildLobby } from './lobby.js';
import { buildEnding, creditStats } from './ending.js';
import { LobbyUI } from './lobbyui.js';
import { save, today } from './save.js';
import { applyMatch, activeDeck } from '../../src/meta/meta.ts';
import { rivalPlan } from '../../src/meta/campaign.ts';
import { Duel } from './duel.js';
import { UI } from './ui.js';
import { settings } from './settings.js';
import { initAudio, unlockAudio, sfx, setMusicMode, applyVolumes } from './audio.js';
import { CARDS, RIVALS } from './cards.js';
import { aiChoose } from './engine.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { T } from './theme.js';
import { initDevtools } from './devtools.js';
import { activeDeckValid } from '../../src/meta/meta.ts';

document.body.classList.add('theme-buckshot');
{
  const film = document.createElement('div'); film.id = 'film';
  const c = document.createElement('canvas'); c.width = c.height = 180; const g = c.getContext('2d'), im = g.createImageData(180, 180);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); film.style.backgroundImage = `url(${c.toDataURL()})`;
  document.body.insertBefore(film, document.getElementById('ui'));
}

const ui = new UI(document.getElementById('ui'));
const canvas = document.getElementById('gl');
let gfx, R, street, lobby, lobbyUi, particles, duel, ending, mode = 'boot', lastOutcome = null;
const camPos = new THREE.Vector3(0, 2.2, 7), camLook = new THREE.Vector3(0, 1.4, -3);

async function boot() {
  await loadAll((p) => ui.boot(p * 0.9));
  gfx = new Gfx(canvas);
  gfx.renderer.setClearColor(T.bg, 1);
  R = buildScene();
  // reflexos suaves para os modelos PBR (TV, luminária, arquivos)
  const pm = new THREE.PMREMGenerator(gfx.renderer);
  R.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; R.scene.environmentIntensity = 0.16; pm.dispose();
  window.__R__ = R; window.__GFXFADE__ = () => gfx.u.uFade.value; // testes: acompanhar o escurecimento
  street = buildStreet(); window.__STREET__ = street; // fundo do menu: a sede da empresa e a fila de candidatos
  lobby = buildLobby(); window.__LOBBY__ = lobby; lobby.renderer = gfx.renderer;     // o lobby: a recepção por dentro, com as áreas clicáveis
  lobby.scene.environment = R.scene.environment; lobby.scene.environmentIntensity = 0.12;
  particles = new Particles(R.scene);
  ending = buildEnding(); window.__ENDING__ = ending; // o final do jogo (depois de vencer O Conselho)
  ending.scene.environment = R.scene.environment; ending.scene.environmentIntensity = 0.05;
  duel = new Duel({ gfx, R, particles, ui });
  lobbyUi = new LobbyUI({ ui, lobby, canvas, actions: { duel: (training) => walkToDuel(training), exit: () => fade(() => toMenu()) } });
  window.__LOBBYUI__ = lobbyUi;
  // fim de partida: o lobby paga a recompensa, grava histórico, avança metas e confere conquistas
  duel.onMatchEnd = (m) => { const out = applyMatch(save.get(), m, Date.now(), today(), RIVALS); if (out.save !== save.get()) save.set(out.save); if (!m.training) lastOutcome = lastOutcome ? { ...out, finished: out.finished || lastOutcome.finished, unlocked: [...lastOutcome.unlocked, ...out.unlocked], missionsDone: [...lastOutcome.missionsDone, ...out.missionsDone] } : out; return out; };
  duel.rematch = () => startDuel(duel.tut ? 'tutorial' : duel.training);
  duel.onEnding = () => toEnding();
  ui.boot(1);
  onResize();
  window.addEventListener('resize', onResize);
  settings.onChange(() => { onResize(); });
  ui.on({
    // menu: Continuar (último slot), Novo jogo (escolhe a gaveta e registra a empresa) e Carregar
    continue: () => {
      const n = save.lastSlot(); if (!n) return ui.h.newgame();
      sfx('start'); save.use(n);
      if (save.company()) return fade(toLobby);
      return askName();
    },
    newgame: () => { sfx('nav'); keepMenu(); ui.slots('new', { pick: (n) => askName((name) => save.create(n, name)) }); },
    load: () => { sfx('nav'); keepMenu(); ui.slots('load', { load: (n) => { ui.closeModal(); save.use(n); sfx('start'); if (save.company()) fade(toLobby); else askName(); } }); },
    quit: () => (duel.over ? fade(toLobby) : ui.confirm('Abandonar a partida?', duel.training ? 'O treino acaba aqui. Não vale nada mesmo.' : 'A partida conta como derrota e o rival fica com o investimento.', 'Abandonar', () => { duel.forfeit(); fade(toLobby); }, 'Continuar jogando', { tone: duel.training ? '' : 'danger', kind: duel.training ? 'Treino' : 'Partida' })),
    quit2: () => fade(toLobby),
  });
  // painel de testes (lingueta DEV na borda esquerda, ou F2): ver src/devtools.js. Antes do atalho que pula a abertura, para o F2 chegar nele
  initDevtools({
    duel, save, mode: () => mode, panel: () => lobbyUi?.panel ?? null,
    go: {
      menu: () => fade(() => toMenu()),
      lobby: () => fade(toLobby),
      duel: () => devDuel(false),
      training: () => devDuel(true),
      ending: () => toEnding(),
    },
  });
  // abertura do menu: qualquer clique ou tecla pula a animação e mostra tudo no lugar (e não vale como escolha)
  const skip = (e) => { if (mode === 'menu' && street.introOn) { street.skipIntro(); ui.menuStage('show'); unlock(); e.preventDefault(); e.stopImmediatePropagation(); } };
  window.addEventListener('pointerdown', skip, true); window.addEventListener('keydown', skip, true);
  window.addEventListener('keydown', (e) => { if (mode === 'menu' && e.key === 'Enter' && !ui.menuBusy && document.getElementById('modal').classList.contains('hidden')) { unlockAudio(); if (save.lastSlot()) ui.h.continue(); else ui.h.newgame(); } });
  const unlock = () => { unlockAudio(); document.getElementById('unlock').classList.add('hidden'); };
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  initAudio(); applyVolumes();
  setTimeout(() => { ui.bootDone(); toMenu(true); document.getElementById('unlock').classList.remove('hidden'); const q = new URLSearchParams(location.search); testShortcuts(q); if (q.has('duel')) { settings.set({ seenHelp: true }); startDuel(); } else if (q.has('tutorial')) startDuel('tutorial'); else if (q.has('final')) toEnding(true); else if (q.has('lobby')) toLobby(); }, 250);
  requestAnimationFrame(loop);
  // ganchos de depuração/teste
  window.__DUEL__ = duel; duel.aiChoose = aiChoose; window.__SAVE__ = save;
  window.__STEP__ = async (ms = 1000) => { for (let t = 0; t < ms; t += 16) { updateTweens(16); for (let i = 0; i < 8; i++) await null; } }; // avança as animações sem depender da tela (testes)
  window.render_game_to_text = () => JSON.stringify({ mode, lobbyPanel: lobbyUi?.panel ?? null, patrimonio: save.get().patrimonio, turn: duel.state?.turn, active: duel.state?.active, phase: duel.state?.phase, busy: duel.busy, sel: duel.sel?.stage ?? null, cards: CARDS.length });
}
// troca de cena com um corte para o preto (a porta fecha atrás de você)
// o menu volta a aparecer quando a janela fecha sem escolha
function keepMenu() { ui.onModalClose = () => { if (mode === 'menu') ui.mainMenu(true); }; }
// registro da empresa (nome); `onName` decide onde gravar (slot novo ou o slot carregado sem nome)
function askName(onName = (name) => save.rename(name)) {
  ui.mainMenu(false); ui.nameEntry((name) => { onName(name); fade(toLobby); }); keepMenu();
}
// devtools: duelo direto de qualquer tela (o deck ativo precisa ser válido, como no lobby)
function devDuel(training) {
  if (!activeDeckValid(save.get())) return 'O deck ativo é inválido. Arrume no arquivo ou use Cartas → Todas ×3.';
  fade(() => startDuel(training));
  return null;
}
function fade(fn) {
  const f = document.getElementById('fade');
  f.classList.add('on'); sfx('whoosh');
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.remove('on')); }, 320);
}
/**
 * Atalhos de teste pelo endereço (como ?lobby e ?duel): ?verba=100000 garante esse PATRIMÔNIO (sem número: $ 100.000);
 * ?sobras põe de 1 a 3 cópias sobrando em metade das cartas, para testar a trituradora. Valem para a gaveta em uso.
 * Antes de lançar o jogo: tirar ou esconder (ver docs/design-system/HANDOFF.md).
 */
function testShortcuts(q) {
  if (!q.has('verba') && !q.has('sobras')) return;
  const s = structuredClone(save.get());
  if (q.has('verba')) s.patrimonio = Math.max(s.patrimonio, Number(q.get('verba')) || 100000);
  if (q.has('sobras')) CARDS.forEach((c, i) => { if (i % 2 === 0) s.collection[c.id] = Math.max(s.collection[c.id] ?? 0, 3 + (i % 3) + 1); });
  save.set(s);
}
// ao sair da rua, os efeitos dela não vão junto (tom sépia, paleta, clarão, brilho)
function resetPost() { const u = gfx.u; u.uWobble.value = T.post.wobble; u.uPal.value = 0; u.uTintWarm.value = 0; u.uFlash.value = 0; u.uGlitch.value = 0; u.uBloom.value = T.post.bloom; u.uAberr.value = gfx.base.aberr; }
function toLobby() {
  mode = 'lobby'; duel.stop(); setMusicMode('menu'); ui.mainMenu(false); resetPost();
  gfx.u.uFade.value = 0; duel.lampOn = 1; R.opp.face.uDead.value = 0; R.opp.face.uOn.value = 1;
  document.getElementById('unlock').classList.add('hidden');
  lobby.enter(); lobbyUi.show(true);
  lobbyUi.afterMatch(lastOutcome); lastOutcome = null;
}
/**
 * O final (ending.js): a sala do duelo escurece devagar e a cena da porta vermelha começa. No fim (ou PULAR/ESC),
 * volta para o começo do jogo, com a abertura da rua.
 */
let endFadeOut = 0;
function toEnding(now = false) {
  const go = () => {
    mode = 'ending'; duel.stop(); lobbyUi?.show(false); ui.mainMenu(false); resetPost();
    document.getElementById('unlock').classList.add('hidden');
    endFadeOut = 0;
    ending.start({ company: save.company() || 'SUA EMPRESA', stats: creditStats(save.get()), onExit: () => {
      endFadeOut = 0; const t0 = performance.now();
      const step = () => { endFadeOut = Math.min(1, (performance.now() - t0) / 900); if (endFadeOut < 1) requestAnimationFrame(step); else { endFadeOut = 0; toMenu(true); } };
      step();
    } });
  };
  if (now) return go();
  // a tela entra em fade out (a sala do duelo some no escuro) e só então a porta aparece
  const t0 = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - t0) / 1800); gfx.u.uFade.value = k; duel.lampOn = 1 - k; if (k < 1) requestAnimationFrame(step); else setTimeout(go, 500); };
  step();
}
function toMenu(first) {
  mode = 'menu'; duel.stop(); setMusicMode('menu'); lobbyUi?.show(false); ui.mainMenu(true);
  gfx.u.uFade.value = 0; duel.lampOn = 1; R.opp.face.uDead.value = 0; R.opp.face.uOn.value = 1;
  if (!first) sfx('cancel');
  // ao abrir o jogo: a rua acende e a câmera desce do céu até a fachada; só então o logotipo e o cartão de ponto aparecem.
  // Voltando da sala, só o logotipo e o cartão entram. Com "reduzir movimento", aparece tudo de uma vez.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (first && !still) { ui.menuStage('intro'); street.intro(() => ui.menuStage('reveal')); }
  else ui.menuStage(still ? 'show' : 'reveal');
}
/**
 * Do lobby para o duelo sem corte: a câmera anda até a sala de reunião, a porta da esquerda abre e a câmera entra no escuro;
 * no escuro o duelo começa, a luminária da mesa acende piscando e a câmera segue andando até o lugar de jogar.
 * Com "reduzir movimento" do sistema, fica o escurecimento rápido de antes.
 */
function walkToDuel(training) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fade(() => startDuel(training));
  lobbyUi.walking(true); sfx('whoosh');
  lobby.walkIn(() => { lobbyUi.walking(false); startDuel(training, { entry: true }); }, () => sfx('door'));
}
const ENTRY = { cam: 2.5, light: 0.4, fade: 0.9 }, entryPos = new THREE.Vector3(0.15, 2.7, 11.5), entryLook = new THREE.Vector3(0, 1.55, -2);
let entry = null;
function startDuel(training = false, { entry: walkIn = false } = {}) {
  mode = 'duel'; resetPost(); ui.mainMenu(false); lobbyUi.show(false); document.getElementById('unlock').classList.add('hidden');
  duel.started = false;
  const s = save.get();
  const pool = CARDS.filter((c) => (s.collection[c.id] ?? 0) > 0).map((c) => c.id);
  const tutorial = training === 'tutorial'; // partida guiada (src/meta/tutorial.ts): decks e jogadas montados
  const plan = training ? null : rivalPlan(s.campaign, pool, Math.floor(Math.random() * 2 ** 31)); // a próxima batalha da campanha
  duel.newGame({ training: !!training && !tutorial, tutorial, deck: [...activeDeck(s).cards], pool, plan, delay: walkIn ? 1900 : 350 });
  entry = walkIn ? { t: 0, lit: false } : null;
  document.getElementById('hud').classList.toggle('is-entering', walkIn);
  if (training === 'tutorial') settings.set({ seenHelp: true });
  if (!settings.get().seenHelp) { settings.set({ seenHelp: true }); setTimeout(() => ui.help(), walkIn ? 3200 : 1400); } // entrando pela porta, o manual espera a câmera chegar
}
function onResize() {
  if (!gfx) return;
  gfx.resize();
  R.camera.aspect = gfx.w / gfx.h; R.camera.updateProjectionMatrix(); street.resize(gfx.w / gfx.h); lobby.resize(gfx.w / gfx.h); ending.resize(gfx.w / gfx.h);
  particles.mat.uniforms.uScale.value = gfx.pointScale; R.dust.material.uniforms.uScale.value = gfx.pointScale; lobby.dust.material.uniforms.uScale.value = gfx.pointScale;
}

let last = performance.now();
const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3(), tmpF = new THREE.Vector3();
/** quanto a câmera vira para o rosto do rival quando ele fala (0 = nada, 1 = mira o rosto) */
const TALK_LOOK = 0.85;
function loop(nowMs) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  const t = nowMs / 1000;
  timeUniform.value = t;
  updateTweens(dt * 1000);
  duel.update(dt, t);
  particles.update(dt);
  // lobby: a recepção por dentro
  gfx.u.uPal.value = 0;
  if (mode === 'lobby') {
    lobby.update(dt, t, duel.mouse); const u = gfx.u;
    if (mode !== 'lobby') return; // a caminhada terminou neste quadro e o duelo já começou: os efeitos dela não vão junto
    u.uFade.value = lobby.fade; u.uAberr.value = gfx.base.aberr + lobby.walkFx.aberr; u.uWobble.value = T.post.wobble + lobby.walkFx.wobble; // caminhada até o duelo: o sonho
    gfx.render(lobby.scene, lobby.camera); lobbyUi.frame(); return;
  }
  // o final do jogo: cena própria, mesmo filtro de imagem
  if (mode === 'ending') { ending.update(dt, t); gfx.u.uFade.value = Math.max(ending.fade, endFadeOut); gfx.render(ending.scene, ending.camera); return; }
  // menu: a rua com o prédio e a fila (cena própria, mesmo filtro de imagem)
  if (mode !== 'duel') {
    // a rua do menu: estilo da arte de referência (paleta e contorno), tom sépia e os efeitos do estalo do letreiro na abertura
    street.update(dt, t, duel.mouse);
    const fx = street.fx, u = gfx.u;
    u.uFade.value = street.fade; u.uPal.value = 1; u.uTintWarm.value = fx.warm; u.uGlitch.value = fx.glitch;
    u.uFlash.value = fx.flash; if (fx.flash > 0) u.uFlashCol.value.setRGB(1, 0.72, 0.36);
    u.uBloom.value = T.post.bloom + fx.bloom; u.uAberr.value = gfx.base.aberr + fx.aberr;
    gfx.render(street.scene, street.camera); return;
  }
  // câmera: pose-alvo por modo + paralaxe do mouse + respiração + tremor
  const cam = R.camera, wide = Math.max(1, 1.62 / cam.aspect);
  if (mode === 'duel') {
    // na vez do rival a câmera só levanta um pouquinho (antes ela subia o olhar para o rival e as cartas jogadas saíam de quadro)
    // no fim da partida ela ainda olha o rival (atrás da tela final). (Na fala ela não sobe: a luminária entrava na frente do rosto dele.)
    const up = duel.lookUp * (duel.over ? 1 : 0.22);
    tmpP.set(0, 4.75 * wide - up * 0.35, 0.25 + 4.45 * wide + up * 0.3);
    tmpL.set(0, up * 1.3, 0.3 - up * 1.55);
    // o rival fala: a câmera não sai do lugar, só vira para o rosto dele e depois volta (falas.js)
    const tk = duel.talkK ?? 0;
    if (tk > 0.001 && duel.faceAt) tmpL.lerp(duel.faceAt(tmpF), tk * TALK_LOOK);
  } else {
    tmpP.set(Math.sin(t * 0.09) * 1.4 + 1.6, 2.5 + Math.sin(t * 0.13) * 0.15, 4.6);
    tmpL.set(-1.1, 1.9, -3.6);
  }
  const k = 1 - Math.exp(-dt * 2.6);
  if (entry && mode === 'duel') {
    // entrando pela porta: a câmera vem do fundo escuro da sala até a mesa (sai andando, como chegou) e a luz da mesa acende
    entry.t += dt; const x = Math.min(1, entry.t / ENTRY.cam), u = 1 - Math.pow(1 - x, 3);
    camPos.lerpVectors(entryPos, tmpP, u); camLook.lerpVectors(entryLook, tmpL, u);
    gfx.u.uFade.value = 1 - Math.min(1, entry.t / ENTRY.fade) ** 0.7;
    const on = entry.t - ENTRY.light; // acende piscando: estalos por meio segundo e fica
    duel.lampOn = on < 0 ? 0 : on > 0.5 ? 1 : Math.sin(on * 70) > 0.1 - on * 2.2 ? 1 : 0.08;
    if (on >= 0 && !entry.lit) { entry.lit = true; sfx('lampOn'); }
    if (entry.t > 1.1) document.getElementById('hud').classList.remove('is-entering');
    if (x >= 1) { entry = null; gfx.u.uFade.value = 0; duel.lampOn = 1; }
  } else { camPos.lerp(tmpP, k); camLook.lerp(tmpL, k); }
  const mx = duel.mouse.x - 0.5, my = duel.mouse.y - 0.5, sh = duel.shake * duel.shake * 0.16;
  cam.position.set(camPos.x + mx * 0.3 + Math.sin(t * 0.5) * 0.02 + (Math.random() - 0.5) * sh, camPos.y - my * 0.14 + Math.sin(t * 0.8) * 0.015 + (Math.random() - 0.5) * sh, camPos.z);
  cam.lookAt(camLook.x + mx * 0.35, camLook.y - my * (mode === 'duel' ? 0.55 : 0.2), camLook.z);
  cam.rotation.z += (Math.random() - 0.5) * sh * 0.15;
  if (window.__CAMOVR__) { const o = window.__CAMOVR__; cam.position.set(...o.pos); cam.lookAt(...o.look); } // testes: câmera fixa
  gfx.render(R.scene, cam);
  glass.render(gfx.renderer);   // interface curva (quando ligada): passe final, por cima da cena
}
boot().catch((e) => { console.error(e); document.getElementById('boot-line').textContent = `Erro ao abrir o caixa: ${e.message}`; });
