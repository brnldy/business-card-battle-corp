// Devtools: painel pequeno para testar o jogo. Fica recolhido numa aba no canto; abre com um clique ou com F2.
// Tudo aqui mexe no jogo de verdade (save da gaveta em uso, partida em andamento), sem passar pelas regras.
// Antes de lançar o jogo: tirar ou esconder (ver docs/design-system/HANDOFF.md).
import { CARDS } from './cards.js';
import { legalActions, aiChoose, aiWeak, cardDef } from './engine.js';
import { settings } from './settings.js';
import { applyVolumes } from './audio.js';
import { META, migrate } from '../../src/meta/meta.ts';
import { CAMPAIGN } from '../../src/meta/campaign.ts';
import { today } from './save.js';

const KEY = 'bcbc:dev';
const ME = 0, OP = 1;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* modo privado */ } };
const money = (n) => `$ ${Math.round(n).toLocaleString('pt-BR')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { creature: 'criatura', entity: 'entidade', effect_instant: 'efeito', effect_trap: 'armadilha' };
const name = (id) => CARDS.find((c) => c.id === id)?.name ?? id;

const CSS = `
#dev { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 1000; display: flex; align-items: center; font: 12px/1.35 var(--f-ui, system-ui, sans-serif); color: #e8dcc0; user-select: none; }
#dev.is-hidden { display: none; }
/* recolhido: só uma lingueta na borda esquerda (livre no menu, no lobby e na mesa) */
#dev .dv-tab { order: 2; align-self: center; display: flex; align-items: center; gap: 6px; padding: 9px 4px; writing-mode: vertical-rl; transform: rotate(180deg); background: rgba(8, 12, 10, 0.88); border: 1px solid #5a4a2a; border-right: 0; color: #f2c94c; font: 15px/1 var(--f-title, monospace); letter-spacing: 2px; cursor: pointer; }
#dev .dv-tab:hover { background: #1b1a12; }
#dev .dv-tab small { color: #9a8f74; font: 11px/1 var(--f-ui, sans-serif); letter-spacing: 0; }
#dev .dv-body { order: 1; display: none; width: 300px; max-height: calc(100vh - 20px); overflow-y: auto; background: rgba(8, 12, 10, 0.94); border: 1px solid #5a4a2a; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6); }
#dev.is-open .dv-body { display: block; }
#dev details { border-top: 1px solid #2c2a1e; }
#dev details:first-child { border-top: 0; }
#dev summary { padding: 6px 9px; cursor: pointer; color: #f2c94c; font: 15px/1 var(--f-title, monospace); letter-spacing: 1px; text-transform: uppercase; list-style: none; }
#dev summary::before { content: '▸ '; color: #9a8f74; }
#dev details[open] > summary::before { content: '▾ '; }
#dev summary:hover { background: #15150f; }
#dev .dv-sec { padding: 2px 9px 9px; display: flex; flex-direction: column; gap: 5px; }
#dev .dv-row { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
#dev .dv-row > span { color: #9a8f74; min-width: 64px; }
#dev button { padding: 4px 7px; background: #1f1d14; border: 1px solid #4a3f26; color: #e8dcc0; font: inherit; cursor: pointer; }
#dev button:hover { background: #2d2a1c; border-color: #f2c94c; }
#dev button.is-on { background: #f2c94c; color: #15130b; border-color: #f2c94c; }
#dev button.is-bad { border-color: #8a3a2a; }
#dev button.is-bad:hover { background: #3a1a12; }
#dev input, #dev select { min-width: 0; flex: 1; padding: 3px 5px; background: #0d0f0c; border: 1px solid #4a3f26; color: #e8dcc0; font: inherit; }
#dev input[type=number] { max-width: 92px; }
#dev .dv-info { white-space: pre-wrap; font: 11px/1.4 Consolas, "Courier New", monospace; color: #cfc6ad; background: #0d0f0c; border: 1px solid #2c2a1e; padding: 5px 6px; user-select: text; }
#dev .dv-msg { position: sticky; bottom: 0; padding: 6px 9px; background: #11140f; border-top: 1px solid #5a4a2a; color: #9fe8a8; }
#dev .dv-msg.is-bad { color: #ff8a6a; }
#dev .dv-note { color: #9a8f74; font-size: 11px; }
`;

/**
 * Liga o painel. `api` vem do main.js: { duel, save, ui, mode(), go: { menu, lobby, duel, training } }.
 */
export function initDevtools(api) {
  const { duel, save } = api;
  const st = { open: false, hidden: false, sec: { nav: true, duel: true }, ...read() };
  const keep = () => write({ open: st.open, hidden: st.hidden, sec: st.sec });

  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'dev';
  const cardOpts = CARDS.map((c) => `<option value="${c.id}">${esc(c.name)} · ${KIND[c.kind] ?? c.kind}</option>`).join('');
  const sec = (id, title, html) => `<details data-sec="${id}"${st.sec[id] ? ' open' : ''}><summary>${title}</summary><div class="dv-sec">${html}</div></details>`;
  root.innerHTML = `
    <button class="dv-tab" data-a="toggle" title="Devtools (F2)">DEV <small data-o="fps"></small></button>
    <div class="dv-body">
      ${sec('nav', 'Ir para', `
        <div class="dv-row"><button data-a="go-menu">Menu</button><button data-a="go-lobby">Lobby</button><button data-a="go-duel">Duelo</button><button data-a="go-training">Treino</button></div>
        <div class="dv-row"><button data-a="go-final" title="Batalha 30 com O Conselho a $100: um ataque direto vence e começa o final">FINAL</button><button data-a="go-ending" title="Pula direto para a cena do final">Cena do final</button></div>
        <div class="dv-info" data-o="where"></div>`)}
      ${sec('duel', 'Partida', `
        <div class="dv-row"><span>Fim</span><button data-a="win">Vencer agora</button><button data-a="lose" class="is-bad">Perder agora</button><button data-a="draw">Empate</button></div>
        <div class="dv-row"><span>Meu CAIXA</span><input type="number" data-i="caixa0" step="500" min="1"><button data-a="caixa0">Pôr</button></div>
        <div class="dv-row"><span>Rival</span><input type="number" data-i="caixa1" step="500" min="1"><button data-a="caixa1">Pôr</button></div>
        <div class="dv-row"><span>Comprar</span><button data-a="draw-me">+1 carta</button><button data-a="draw-me3">+3 cartas</button><button data-a="draw-op">+1 do rival</button></div>
        <div class="dv-row"><select data-i="card">${cardOpts}</select></div>
        <div class="dv-row"><button data-a="hand-me">Na minha mão</button><button data-a="field-me">Na minha mesa</button><button data-a="field-op">Na mesa do rival</button></div>
        <div class="dv-note">Na mesa, a carta entra sem efeito de entrada. Armadilhas entram armadas, viradas para baixo.</div>
        <div class="dv-row"><button data-a="clear-op">Limpar mesa do rival</button><button data-a="refresh-me">Liberar invocação e ataques</button></div>
        <div class="dv-row"><span>Moeda</span><button data-a="coin-cara">Sempre cara</button><button data-a="coin-coroa">Sempre coroa</button><button data-a="coin-off">Sorteio</button></div>
      `)}
      ${sec('ai', 'IA e velocidade', `
        <div class="dv-row"><span>Por mim</span><button data-a="ai-one">1 jogada</button><button data-a="ai-turn">O turno</button><button data-a="ai-auto" data-t="auto">Piloto automático</button></div>
        <div class="dv-row"><span>Rival</span><button data-a="rival-normal" data-t="rival:">Normal</button><button data-a="rival-weak" data-t="rival:weak">Fraco</button><button data-a="rival-pass" data-t="rival:pass">Só passa a vez</button></div>
        <div class="dv-row"><span>Animação</span><button data-a="speed" data-v="1" data-t="speed:1">1×</button><button data-a="speed" data-v="2.5" data-t="speed:2.5">2,5×</button><button data-a="speed" data-v="6" data-t="speed:6">6×</button><button data-a="speed" data-v="15" data-t="speed:15">15×</button></div>
      `)}
      ${sec('save', 'Progresso (gaveta em uso)', `
        <div class="dv-row"><span>Patrimônio</span><button data-a="pat" data-v="1000">+1 mil</button><button data-a="pat" data-v="10000">+10 mil</button><button data-a="pat" data-v="100000">+100 mil</button><button data-a="pat0" class="is-bad">Zerar</button></div>
        <div class="dv-row"><span>Cartas</span><button data-a="all3">Todas ×3</button><button data-a="all6">Todas ×6 (sobras)</button></div>
        <div class="dv-row"><span>Visual</span><button data-a="cosm">Todos os logos e versos</button></div>
        <div class="dv-row"><span>Campanha</span><input type="number" data-i="stage" min="0" max="${CAMPAIGN.length}"><button data-a="stage">Ir</button><button data-a="boss">Chefe</button></div>
        <div class="dv-row"><span>Metas</span><button data-a="mis-done">Cumprir todas</button><button data-a="mis-reset">Zerar</button></div>
        <div class="dv-row"><span>Conquistas</span><button data-a="ach-all">Todas</button><button data-a="ach-none">Nenhuma</button></div>
        <div class="dv-row"><span>Arquivo</span><button data-a="export">Baixar save</button><button data-a="import">Carregar save…</button><input type="file" accept=".json,application/json" data-i="file" hidden></div>
        <div class="dv-row"><button data-a="reset" class="is-bad">Recomeçar a gaveta do zero</button></div>
      `)}
      ${sec('view', 'Tela e som', `
        <div class="dv-row"><span>Imagem</span><button data-a="pixel" data-v="1" data-t="pixel:1">Nítida</button><button data-a="pixel" data-v="2" data-t="pixel:2">Retrô</button><button data-a="pixel" data-v="3" data-t="pixel:3">Pixelada</button></div>
        <div class="dv-row"><button data-a="mute" data-t="mute">Sem som</button><button data-a="hideui" data-t="hideui">Esconder interface</button><button data-a="fps" data-t="fps">Mostrar FPS</button></div>
        <div class="dv-row"><button data-a="hide">Esconder a aba DEV (volta com F2)</button></div>
      `)}
      ${sec('info', 'Estado', `
        <div class="dv-info" data-o="state"></div>
        <div class="dv-row"><button data-a="copy-state">Copiar partida (JSON)</button><button data-a="dl-state">Baixar partida</button></div>
      `)}
      <div class="dv-msg" data-o="msg" hidden></div>
    </div>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const out = (k) => $(`[data-o="${k}"]`);
  const inp = (k) => $(`[data-i="${k}"]`);
  let msgT = 0;
  const msg = (text, bad = false) => { const m = out('msg'); m.hidden = false; m.textContent = text; m.classList.toggle('is-bad', bad); clearTimeout(msgT); msgT = setTimeout(() => { m.hidden = true; }, 3200); };

  // ───────── estado da ferramenta (não vai para o save) ─────────
  const dev = { auto: false, turnOnly: false, rival: '', hideui: false, fps: false };
  const sync = () => {
    root.classList.toggle('is-open', st.open); root.classList.toggle('is-hidden', st.hidden);
    const s = settings.get(), on = {
      auto: dev.auto, hideui: dev.hideui, fps: dev.fps, mute: s.muted,
      [`rival:${dev.rival}`]: true, [`speed:${s.speed}`]: true, [`pixel:${s.pixel}`]: true,
    };
    for (const b of root.querySelectorAll('[data-t]')) b.classList.toggle('is-on', !!on[b.dataset.t]);
    if (!dev.fps) out('fps').textContent = '';
  };

  // ───────── save ─────────
  const editSave = (fn, done) => { const s = structuredClone(save.get()); fn(s); save.set(s); msg(done); refresh(); };

  // ───────── partida: muda o estado do motor e a mesa acompanha ─────────
  const inDuel = () => api.mode() === 'duel' && duel.active && duel.state;
  async function editDuel(fn, done) {
    if (!inDuel()) return msg('Só durante um duelo.', true);
    if (duel.over || duel.state.phase === 'over') return msg('A partida já acabou.', true);
    if (duel.busy) return msg('Espere a animação terminar.', true);
    const s = structuredClone(duel.state);
    const r = fn(s);
    if (r === false) return undefined;
    duel.busy = true; duel.setSel(null);
    const prev = duel.placements(duel.state);
    duel.state = s; duel.indexCards();
    // cartas novas: o rastreador precisa saber de quem são (verso escolhido, metas e conquistas)
    if (duel.tracker) for (const p of s.players) for (const c of [...p.deck, ...p.hand, ...p.dead, ...p.creatures, ...p.effects]) if (c && !(c.uid in duel.tracker.owner)) duel.tracker.owner[c.uid] = c.owner;
    await duel.play(r?.events ?? [], prev);
    duel.afterAction();
    if (done) msg(done);
    refresh();
    return undefined;
  }
  const newRef = (s, cardId, owner) => ({ uid: `c${s.nextUid++}`, cardId, owner });
  const end = (winner) => editDuel((s) => {
    s.phase = 'over'; s.winner = winner; s.endReason = 'caixa';
    // quem perde vai a zero com o dano de verdade (a pasta do CAIXA desce na tela)
    const loser = winner === ME ? OP : winner === OP ? ME : null, events = [];
    if (loser !== null) { const amount = s.players[loser].caixa; s.players[loser].caixa = 0; events.push({ type: 'damage', player: loser, amount, source: null, caixa: 0 }); }
    events.push({ type: 'gameOver', winner, reason: 'caixa' });
    return { events };
  });
  const drawN = (side, n) => editDuel((s) => {
    const p = s.players[side]; let k = 0;
    while (k < n && p.deck.length) { p.hand.push(p.deck.shift()); k++; }
    if (!k) { msg('O deck acabou.', true); return false; }
    return null;
  }, side === ME ? `+${n} carta(s) na mão.` : '+1 carta na mão do rival.');
  const toField = (side) => editDuel((s) => {
    const id = inp('card').value, def = cardDef(id), p = s.players[side];
    if (def.kind === 'effect_instant') { msg('Efeito instantâneo só entra pela mão.', true); return false; }
    if (def.kind === 'effect_trap') {
      const z = p.effects.indexOf(null); if (z < 0) { msg('Sem espaço para efeitos nessa mesa.', true); return false; }
      p.effects[z] = { ...newRef(s, id, side), faceDown: true, turnsLeft: null, setTurn: s.turn };
      return null;
    }
    const z = p.creatures.indexOf(null); if (z < 0) { msg('Sem espaço para criaturas nessa mesa.', true); return false; }
    p.creatures[z] = { ...newRef(s, id, side), mode: 'ATK', enteredTurn: s.turn - 1, modeChangedTurn: -1, attacksThisTurn: 0, lockedUntilOwnerTurn: 0, mods: [], flags: {} };
    return null;
  }, `${name(inp('card').value)} na mesa${side === ME ? '' : ' do rival'}.`);

  // ───────── IA ─────────
  setInterval(() => {
    if (!dev.auto || !inDuel() || !duel.canAct()) return;
    if (dev.turnOnly && duel.state.active !== ME) { dev.auto = false; dev.turnOnly = false; sync(); return; }
    duel.apply(aiChoose(duel.state));
  }, 120);
  // o turno automático acaba quando a vez passa para o rival
  setInterval(() => { if (dev.auto && dev.turnOnly && inDuel() && duel.state.active === OP) { dev.auto = false; dev.turnOnly = false; sync(); } }, 100);
  const setRival = (k) => {
    dev.rival = k;
    duel.devRival = k === 'pass' ? (s) => (legalActions(s).some((a) => a.type === 'endTurn') ? { type: 'endTurn' } : null) : k === 'weak' ? (s) => aiWeak(s) : null;
    sync();
  };

  // ───────── arquivo ─────────
  const download = (file, data) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const duelDump = () => ({ protocolo: duel.seed?.toString(36).toUpperCase(), seed: duel.seed, treino: duel.training, plano: duel.plan ?? null, nomes: duel.names, estado: duel.state });
  inp('file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try {
      const raw = JSON.parse(await f.text()), s = migrate(raw.save ?? raw, Math.floor(Math.random() * 2 ** 31));
      save.set(s); if (raw.name) save.rename(raw.name);
      msg(`Save carregado na gaveta ${save.slotNo()}.`); refresh();
    } catch (err) { msg(`Arquivo inválido: ${err.message}`, true); }
  });

  // ───────── ações ─────────
  const A = {
    toggle: () => { st.open = !st.open; keep(); sync(); refresh(); },
    'go-menu': () => api.go.menu(), 'go-lobby': () => api.go.lobby(),
    'go-duel': () => { const err = api.go.duel(); if (err) msg(err, true); },
    // FINAL (15/12/2026): a batalha 30 já no fim. O Conselho com $100, a mesa dele vazia e um Ralph seu em pé, pronto:
    // um ataque direto vence a campanha e a tela escurece para a cena do final.
    'go-final': async () => {
      editSave((s) => { s.campaign = { ...s.campaign, stage: CAMPAIGN.length - 1, cleared: false }; }, 'Batalha 30: O Conselho.');
      const err = api.go.duel(); if (err) return msg(err, true);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let i = 0; i < 200 && !(inDuel() && duel.canAct() && duel.state.active === ME); i++) await wait(150);
      if (!inDuel()) return msg('O duelo não abriu.', true);
      return editDuel((s) => {
        const me = s.players[ME], op = s.players[OP];
        op.caixa = 100; op.creatures = op.creatures.map(() => null); op.effects = op.effects.map(() => null);
        s.turn = Math.max(3, s.turn); me.turnsStarted = Math.max(2, me.turnsStarted); while (me.hand.length > 5) me.deck.unshift(me.hand.pop()); // no 1º turno não se ataca delete s.peaceUntilTurn; delete me.waitUntilTurn;
        const z = me.creatures.indexOf(null) < 0 ? 0 : me.creatures.indexOf(null);
        me.creatures[z] = { ...newRef(s, 'BCB-007', ME), mode: 'ATK', enteredTurn: s.turn - 1, modeChangedTurn: -1, attacksThisTurn: 0, lockedUntilOwnerTurn: 0, mods: [], flags: {} };
        return null;
      }, 'O Conselho está com $100. Ataque direto com o Ralph para vencer e ver o final.');
    },
    'go-ending': () => api.go.ending(), 'go-training': () => { const err = api.go.training(); if (err) msg(err, true); },
    win: () => end(ME), lose: () => end(OP), draw: () => end('draw'),
    caixa0: () => setCaixa(ME), caixa1: () => setCaixa(OP),
    'draw-me': () => drawN(ME, 1), 'draw-me3': () => drawN(ME, 3), 'draw-op': () => drawN(OP, 1),
    'hand-me': () => editDuel((s) => { s.players[ME].hand.push(newRef(s, inp('card').value, ME)); return null; }, `${name(inp('card').value)} na sua mão.`),
    'field-me': () => toField(ME), 'field-op': () => toField(OP),
    'clear-op': () => editDuel((s) => {
      const p = s.players[OP], gone = [...p.creatures, ...p.effects].filter(Boolean);
      if (!gone.length) { msg('A mesa do rival já está vazia.', true); return false; }
      for (const c of gone) p.dead.push({ uid: c.uid, cardId: c.cardId, owner: c.owner });
      p.creatures = p.creatures.map(() => null); p.effects = p.effects.map(() => null);
      return null;
    }, 'Mesa do rival limpa (as cartas foram para o Morto).'),
    'refresh-me': () => editDuel((s) => {
      const p = s.players[ME]; p.summonsThisTurn = 0;
      for (const c of p.creatures) if (c) { c.attacksThisTurn = 0; c.lockedUntilOwnerTurn = 0; c.enteredTurn = Math.min(c.enteredTurn, s.turn - 1); }
      return null;
    }, 'Invocação e ataques liberados neste turno.'),
    'coin-cara': () => setCoins('cara'), 'coin-coroa': () => setCoins('coroa'), 'coin-off': () => setCoins(null),
    'ai-one': () => { if (!inDuel()) return msg('Só durante um duelo.', true); if (!duel.canAct()) return msg('Não é a sua vez (ou há animação).', true); duel.apply(aiChoose(duel.state)); return undefined; },
    'ai-turn': () => { if (!inDuel()) return msg('Só durante um duelo.', true); if (!duel.myTurn()) return msg('Não é a sua vez.', true); dev.auto = true; dev.turnOnly = true; sync(); return undefined; },
    'ai-auto': () => { dev.auto = !dev.auto; dev.turnOnly = false; sync(); msg(dev.auto ? 'A IA joga por você até você desligar.' : 'Piloto automático desligado.'); },
    'rival-normal': () => setRival(''), 'rival-weak': () => setRival('weak'), 'rival-pass': () => setRival('pass'),
    speed: (b) => { settings.set({ speed: Number(b.dataset.v) }); sync(); },
    pat: (b) => editSave((s) => { s.patrimonio += Number(b.dataset.v); }, `+${money(Number(b.dataset.v))} de PATRIMÔNIO.`),
    pat0: () => editSave((s) => { s.patrimonio = 0; }, 'PATRIMÔNIO zerado.'),
    all3: () => editSave((s) => { for (const c of CARDS) s.collection[c.id] = Math.max(s.collection[c.id] ?? 0, 3); }, 'Todas as cartas, 3 cópias de cada.'),
    all6: () => editSave((s) => { for (const c of CARDS) s.collection[c.id] = Math.max(s.collection[c.id] ?? 0, 6); }, 'Todas as cartas, 6 cópias (3 sobrando).'),
    cosm: () => editSave((s) => { s.cosmetics.owned = META.cosmetics.map((c) => c.id); }, 'Todos os logos e versos liberados.'),
    stage: () => setStage(Number(inp('stage').value)),
    boss: () => setStage(CAMPAIGN.length - 1),
    'mis-done': () => editSave((s) => { for (const m of s.missions.list) m.progress = META.missions.find((d) => d.id === m.id)?.goal ?? m.progress; }, 'Metas do dia cumpridas: é só resgatar no mural.'),
    'mis-reset': () => editSave((s) => { s.missions = { day: today(), list: s.missions.list.map((m) => ({ ...m, progress: 0, claimed: false })) }; }, 'Metas do dia zeradas.'),
    'ach-all': () => editSave((s) => { for (const a of META.achievements) s.achievements[a.id] ??= Date.now(); }, 'Todas as conquistas (sem a recompensa).'),
    'ach-none': () => editSave((s) => { s.achievements = {}; }, 'Conquistas zeradas.'),
    export: () => { download(`bcbc-gaveta${save.slotNo()}-${stamp()}.json`, { name: save.company(), save: save.get() }); msg('Save baixado.'); },
    import: () => inp('file').click(),
    reset: () => { if (!confirm('Apagar todo o progresso desta gaveta? O nome da empresa fica.')) return; save.reset(); msg('Gaveta zerada.'); refresh(); },
    pixel: (b) => { settings.set({ pixel: Number(b.dataset.v) }); sync(); },
    mute: () => { settings.set({ muted: !settings.get().muted }); applyVolumes(); sync(); },
    hideui: () => { dev.hideui = !dev.hideui; document.getElementById('ui').style.visibility = dev.hideui ? 'hidden' : ''; sync(); },
    fps: () => { dev.fps = !dev.fps; sync(); },
    hide: () => { st.hidden = true; st.open = false; keep(); sync(); },
    'copy-state': async () => {
      if (!duel.state) return msg('Nenhuma partida aberta.', true);
      try { await navigator.clipboard.writeText(JSON.stringify(duelDump())); msg('Partida copiada.'); } catch { download(`bcbc-partida-${stamp()}.json`, duelDump()); msg('Sem acesso à área de transferência: baixei o arquivo.'); }
      return undefined;
    },
    'dl-state': () => { if (!duel.state) return msg('Nenhuma partida aberta.', true); download(`bcbc-partida-${stamp()}.json`, duelDump()); return undefined; },
  };
  function setCaixa(side) {
    const v = Math.round(Number(inp(`caixa${side}`).value));
    if (!(v >= 1)) return msg('Use um valor a partir de 1. Para acabar a partida, use Vencer/Perder.', true);
    return editDuel((s) => { s.players[side].caixa = v; return null; }, `CAIXA ${side === ME ? 'seu' : 'do rival'}: ${money(v)}.`);
  }
  function setCoins(r) {
    return editDuel((s) => { if (r) s.debugCoins = Array(200).fill(r); else delete s.debugCoins; return null; }, r ? `Toda moeda cai ${r}.` : 'Moeda volta ao sorteio.');
  }
  function setStage(n) {
    if (!Number.isInteger(n) || n < 0 || n > CAMPAIGN.length) return msg(`Campanha vai de 0 a ${CAMPAIGN.length}.`, true);
    return editSave((s) => { s.campaign = { ...s.campaign, stage: n, cleared: n >= CAMPAIGN.length }; }, n >= CAMPAIGN.length ? 'Campanha concluída.' : `Próxima batalha: ${n + 1} de ${CAMPAIGN.length} (${s0().campaign.order[n]}).`);
  }
  const s0 = () => save.get();

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    e.stopPropagation(); b.blur(); // sem foco no botão: Espaço e Enter continuam valendo para o jogo
    A[b.dataset.a]?.(b);
  });
  root.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset?.sec) { st.sec[d.dataset.sec] = d.open; keep(); refresh(); } }, true);
  // digitar num campo do painel não vale como atalho do jogo; a roda do mouse não chega à sala
  for (const t of ['keydown', 'keyup']) root.addEventListener(t, (e) => { if (e.key !== 'F2' && /^(INPUT|SELECT)$/.test(e.target.tagName)) e.stopPropagation(); });
  root.addEventListener('wheel', (e) => e.stopPropagation());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F2' || e.repeat) return;
    e.preventDefault();
    if (st.hidden) { st.hidden = false; st.open = true; } else st.open = !st.open;
    keep(); sync(); refresh();
  }, true);

  // ───────── leitura ao vivo ─────────
  function refresh() {
    if (!st.open) return;
    const m = api.mode(), s = save.get(), camp = s.campaign;
    out('where').textContent = `tela: ${m}${api.panel?.() ? ` / ${api.panel()}` : ''}\ngaveta ${save.slotNo()} · ${save.company() ?? 'sem nome'} · ${money(s.patrimonio)}\ncampanha: ${camp.cleared ? 'concluída' : `${camp.stage} de ${CAMPAIGN.length} vencidas (próxima: ${camp.order[camp.stage]})`}`;
    if (document.activeElement !== inp('stage')) inp('stage').value = camp.stage;
    const g = inDuel() ? duel.state : null;
    if (g) for (const i of [ME, OP]) if (document.activeElement !== inp(`caixa${i}`)) inp(`caixa${i}`).value = g.players[i].caixa;
    if (!st.sec.info) return;
    if (!g) { out('state').textContent = 'Nenhuma partida em andamento.'; return; }
    const line = (p) => `${p.name}: ${money(p.caixa)} · mão ${p.hand.length} · deck ${p.deck.length} · morto ${p.dead.length}`;
    const field = (p) => [...p.creatures.filter(Boolean).map((c) => `${name(c.cardId)} (${c.mode})`), ...p.effects.filter(Boolean).map((c) => `${name(c.cardId)}${c.faceDown ? ' [virada]' : ''}`)].join(', ') || '—';
    const [me, op] = g.players;
    out('state').textContent = [
      `turno ${g.turn} · vez de ${g.active === ME ? 'você' : 'rival'} · fase ${g.phase}${duel.busy ? ' · animando' : ''}`,
      `protocolo ${duel.seed?.toString(36).toUpperCase() ?? '?'}${duel.training ? ' · treino' : duel.plan ? ` · batalha ${duel.plan.stage}${duel.plan.free ? ' (livre)' : ''}` : ''}`,
      line(me), `  mesa: ${field(me)}`,
      line(op), `  mesa: ${field(op)}`,
      `  mão do rival: ${op.hand.map((c) => name(c.cardId)).join(', ') || '—'}`,
      `  topo do deck do rival: ${op.deck.slice(0, 3).map((c) => name(c.cardId)).join(', ') || '—'}`,
      `jogadas possíveis: ${duel.myTurn() ? legalActions(g).length : 0}${g.debugCoins?.length ? ` · moeda forçada: ${g.debugCoins[0]}` : ''}`,
    ].join('\n');
  }
  setInterval(refresh, 400);

  // FPS na aba
  let frames = 0, last = performance.now();
  const tick = (now) => {
    frames++;
    if (now - last >= 500) { if (dev.fps) out('fps').textContent = `${Math.round((frames * 1000) / (now - last))} fps`; frames = 0; last = now; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  setRival('');
  sync(); refresh();
  return { refresh };
}
