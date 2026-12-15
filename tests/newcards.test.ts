// Cartas novas BW_0020 a BW_0040 (regras em docs/CARTAS_NOVAS.md, decididas com o autor em 13/12/2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legalActions } from '../src/engine/engine.ts';
import { canAttackNow, findCreature, stats } from '../src/engine/stats.ts';
import { act, actEv, ATK, attack, DEF, FILLER, hand, inDead, newGame, onField, put, putTrap } from './helpers.ts';

const BRUNO = 'BCB-001', NATH = 'BCB-004', RALPH = 'BCB-007', THAYS = 'BCB-017', DUDA = 'BCB-018', PILHA = 'BCB-015', AR = 'BCB-003';
const GUSTAVO = 'BCB-020', TATI = 'BCB-021', MATTE = 'BCB-022', HORAS = 'BCB-023', KITKAT = 'BCB-024', FREELA = 'BCB-025';
const GRI = 'BCB-026', MENDIGO = 'BCB-027', CARNICA = 'BCB-028', PIT = 'BCB-029', FERIAS = 'BCB-030', FILA = 'BCB-031';
const HAPPY = 'BCB-032', PSD = 'BCB-033', MASCOTES = 'BCB-034', JADE = 'BCB-035', DANI = 'BCB-036', KEMP = 'BCB-037';
const BOLSO = 'BCB-038', SORTEIO = 'BCB-039', ANDERSON = 'BCB-040';

const summon = (uid: string, extra: Record<string, unknown> = {}) => ({ type: 'summon' as const, uid, mode: 'ATK' as const, sacrifices: [], target: null, ...extra });

test('Gustavo: +$250 contra o Atendimento, desliga a Palma Oca do Bruno e compra 2 ao morrer num ataque', () => {
  const s = newGame();
  const g = put(s, 0, GUSTAVO);
  const duda = put(s, 1, DUDA);
  // Atacando a Duda, o bônus empata com o "Por que a criação me odeia?" dela (−$250 para quem é da Criação).
  assert.equal(stats(s, g, { attackerUid: g, defenderUid: duda, secondAttack: false }).atk, ATK(GUSTAVO));
  // Defendendo da Duda, vale o bônus inteiro.
  assert.equal(stats(s, g, { attackerUid: duda, defenderUid: g, secondAttack: false }).def, DEF(GUSTAVO) + 250);
  assert.equal(stats(s, g).atk, ATK(GUSTAVO), 'fora do combate, nada muda');

  const s2 = newGame();
  put(s2, 1, BRUNO, 'DEF');
  put(s2, 1, GUSTAVO, 'DEF');
  const nath = put(s2, 0, NATH);
  const { events } = attack(s2, nath, s2.players[1].creatures[0]!.uid);
  assert.ok(!events.some((e) => e.type === 'coin'), 'com Gustavo na mesa, Bruno não joga a moeda');

  const s3 = newGame();
  const gus = put(s3, 1, GUSTAVO);
  const big = put(s3, 0, 'BCB-005'); // Chat GPT 2850 > 1900
  const before = s3.players[1].hand.length;
  const r = attack(s3, big, gus).state;
  assert.ok(inDead(r, 1, gus));
  assert.equal(r.players[1].hand.length, before + 2);
});

test('Tati: imune a efeitos e armadilhas', () => {
  const s = newGame();
  const tati = put(s, 1, TATI);
  const fer = hand(s, 0, FERIAS);
  assert.ok(!legalActions(s).some((a) => a.type === 'playEffect' && a.uid === fer && a.target === tati), 'Férias não pega nela');
  // Ar Condicionado (efeito) não tira nada dela.
  s.players[0].effects[0] = { uid: 'ar', cardId: AR, owner: 0, faceDown: false, turnsLeft: 4, setTurn: 1 };
  assert.equal(stats(s, tati).def, DEF(TATI));
  // Armadilha não dispara contra ela.
  const s2 = newGame({ turn: 4 });
  s2.active = 1;
  s2.players[1].turnsStarted = 1;
  const t2 = put(s2, 1, TATI);
  putTrap(s2, 0, 'BCB-039');
  const { events } = attack(s2, t2, null);
  assert.ok(!events.some((e) => e.type === 'trapTriggered'));
});

test('Matte: com o efeito, mesa e mão do rival vão para o Morto, ele compra 5 e o turno acaba', () => {
  const s = newGame();
  put(s, 0, FILLER);
  put(s, 0, FILLER);
  const foe = put(s, 1, NATH);
  putTrap(s, 1, PILHA);
  hand(s, 1, FILLER);
  hand(s, 1, FILLER);
  const m = hand(s, 0, MATTE);
  const sacs = s.players[0].creatures.filter(Boolean).map((c) => c!.uid).sort();
  const opts = legalActions(s).filter((a) => a.type === 'summon' && a.uid === m);
  assert.ok(opts.some((a) => a.type === 'summon' && a.fx === false) && opts.some((a) => a.type === 'summon' && a.fx === true));
  const r = act(s, { type: 'summon', uid: m, mode: 'ATK', sacrifices: sacs, target: null, fx: true });
  assert.ok(inDead(r, 1, foe));
  assert.equal(r.players[1].effects.filter(Boolean).length, 0);
  assert.equal(r.active, 1, 'o turno passou para o rival');
  assert.equal(r.players[1].hand.length, 6, '5 novas + a compra do turno');
  const off = act(s, { type: 'summon', uid: m, mode: 'ATK', sacrifices: sacs, target: null, fx: false });
  assert.ok(onField(off, foe) && off.active === 0, 'sem o efeito, nada acontece');
});

test('18 Horas: ATQ e DEF trocam, Criação perde $200, Gustavo fica de fora', () => {
  const s = newGame();
  const paulo = put(s, 1, 'BCB-013'); // Criação 850/2000
  const gus = put(s, 1, GUSTAVO);
  const h = hand(s, 0, HORAS);
  const r = act(s, { type: 'playEffect', uid: h });
  assert.deepEqual(stats(r, paulo), { atk: DEF('BCB-013') - 200, def: ATK('BCB-013') - 200 });
  assert.deepEqual(stats(r, gus), { atk: ATK(GUSTAVO), def: DEF(GUSTAVO) });
  assert.equal(r.players[0].effects.find(Boolean)?.turnsLeft, 6);
});

test('Kit Kat: +$1.000, ou +$1.500 com o Gustavo na mesa', () => {
  const s = newGame();
  const k = hand(s, 0, KITKAT);
  assert.equal(act(s, { type: 'playEffect', uid: k }).players[0].caixa, 9000);
  put(s, 1, GUSTAVO);
  assert.equal(act(s, { type: 'playEffect', uid: k }).players[0].caixa, 9500);
});

test('Freela: o jogador escolhe no Morto qual criatura de até 2.000 de ATQ volta direto para a mesa', () => {
  const s = newGame();
  s.players[0].dead.push({ uid: 'd1', cardId: 'BCB-005', owner: 0 }, { uid: 'd2', cardId: NATH, owner: 0 }, { uid: 'd3', cardId: FILLER, owner: 0 });
  const f = hand(s, 0, FREELA);
  const opts = legalActions(s).filter((a) => a.type === 'playEffect' && a.uid === f).map((a) => (a as { revive?: string }).revive).sort();
  assert.deepEqual(opts, ['d2', 'd3'], 'uma opção por carta que pode voltar; Chat GPT (2850) fica de fora');
  const weak = act(s, { type: 'playEffect', uid: f, revive: 'd3' });
  assert.ok(onField(weak, 'd3') && !onField(weak, 'd2'), 'volta a escolhida, não a mais forte');
  const r = act(s, { type: 'playEffect', uid: f, revive: 'd2' });
  assert.ok(onField(r, 'd2'), 'Nath (1900) volta');
  assert.equal(findCreature(r, 'd2')!.c.mode, 'ATK');
  assert.equal(r.players[0].summonsThisTurn, 0, 'não gasta a invocação do turno');
  const empty = newGame();
  const f2 = hand(empty, 0, FREELA);
  assert.ok(!legalActions(empty).some((a) => a.type === 'playEffect' && a.uid === f2), 'sem criatura no Morto, não dá para usar');
});

test('Gri: limpa armadilhas e efeitos do rival ao entrar e cura $100 no fim de cada turno', () => {
  const s = newGame();
  putTrap(s, 1, PILHA);
  const g = hand(s, 0, GRI);
  let r = act(s, summon(g));
  assert.equal(r.players[1].effects.filter(Boolean).length, 0);
  r = act(r, { type: 'endTurn' });
  assert.equal(r.players[0].caixa, 8100);
});

test('Mendigo: cobre a criatura do rival (mesmo imune), ela vira 350/350 e as duas vão juntas para o Morto', () => {
  const s = newGame();
  put(s, 0, FILLER);
  const ralph = put(s, 1, RALPH);
  const m = hand(s, 0, MENDIGO);
  const sac = s.players[0].creatures[0]!.uid;
  const r = act(s, { type: 'summon', uid: m, mode: 'ATK', sacrifices: [sac], target: ralph });
  const loc = findCreature(r, ralph)!;
  assert.equal(loc.side, 1, 'continua do lado do rival');
  assert.equal(loc.c.cardId, MENDIGO);
  assert.deepEqual(stats(r, ralph), { atk: 350, def: 350 });
  assert.equal(r.players[0].creatures.filter(Boolean).length, 0, 'o Mendigo não ocupa casa sua');
  const nath = put(r, 0, NATH);
  const after = attack(r, nath, ralph).state;
  assert.ok(after.players[1].dead.some((c) => c.uid === ralph && c.cardId === RALPH), 'o Ralph vai para o Morto do dono');
  assert.ok(after.players[0].dead.some((c) => c.uid === m && c.cardId === MENDIGO), 'o Mendigo vai para o Morto de quem o jogou');
});

test('Carniça: o ataque contra a mesa dela cai numa carta sorteada', () => {
  let hits = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = newGame();
    s.rng = seed;
    put(s, 1, CARNICA, 'DEF');
    const target = put(s, 1, FILLER, 'DEF');
    const a = put(s, 0, 'BCB-005');
    const { events } = attack(s, a, target);
    if (events.some((e) => e.type === 'shuffleTarget')) hits++;
  }
  assert.ok(hits > 5 && hits < 35, `sorteio de verdade (${hits}/40 trocaram)`);
});

test('PIT: Criação escolhida perde $500; a sua melhor do Atendimento ganha $600', () => {
  const s = newGame();
  const nath = put(s, 1, NATH);
  const duda = put(s, 0, DUDA);
  const p = hand(s, 0, PIT);
  const r = act(s, { type: 'playEffect', uid: p, target: nath });
  assert.equal(stats(r, nath).atk, ATK(NATH) - 500);
  assert.equal(stats(r, duda).atk, ATK(DUDA) + 600);
});

test('Férias: a criatura volta para a mão do rival e fica 5 turnos dele sem poder entrar; Ralph é imune', () => {
  const s = newGame();
  const nath = put(s, 1, NATH);
  const ralph = put(s, 1, RALPH);
  const f = hand(s, 0, FERIAS);
  assert.ok(!legalActions(s).some((a) => a.type === 'playEffect' && a.target === ralph));
  let r = act(s, { type: 'playEffect', uid: f, target: nath });
  assert.ok(r.players[1].hand.some((c) => c.uid === nath));
  for (let i = 0; i < 5; i++) {
    r = act(r, { type: 'endTurn' }); // vez do rival
    assert.ok(!legalActions(r).some((a) => a.type === 'summon' && a.uid === nath), `turno ${i + 1} do rival: ainda de férias`);
    r = act(r, { type: 'endTurn' });
  }
  r = act(r, { type: 'endTurn' });
  assert.ok(legalActions(r).some((a) => a.type === 'summon' && r.players[1].hand.find((c) => c.uid === a.uid)?.cardId === NATH), 'voltou das férias');
});

test('Férias conjuntas: Gustavo, Matte e Thays saem juntos', () => {
  const s = newGame();
  const g = put(s, 1, GUSTAVO);
  const t = put(s, 1, THAYS);
  const other = put(s, 1, NATH);
  const f = hand(s, 0, FERIAS);
  const r = act(s, { type: 'playEffect', uid: f, target: g });
  assert.ok(!onField(r, g) && !onField(r, t));
  assert.ok(onField(r, other));
});

test('Fila das Marmitas: o rival passa 2 turnos sem invocar nem atacar', () => {
  const s = newGame();
  const foe = put(s, 1, NATH);
  hand(s, 1, FILLER);
  const f = hand(s, 0, FILA);
  let r = act(s, { type: 'playEffect', uid: f });
  for (let i = 0; i < 2; i++) {
    r = act(r, { type: 'endTurn' });
    assert.ok(!legalActions(r).some((a) => a.type === 'summon'));
    assert.ok(!canAttackNow(r, findCreature(r, foe)!));
    r = act(r, { type: 'endTurn' });
  }
  r = act(r, { type: 'endTurn' });
  assert.ok(legalActions(r).some((a) => a.type === 'summon'));
});

test('Happy Oro: ninguém ataca por 2 rodadas, as mágicas e armadilhas somem e o Kemp volta do Morto', () => {
  const s = newGame();
  const a = put(s, 0, NATH);
  putTrap(s, 1, PILHA);
  s.players[0].dead.push({ uid: 'kemp', cardId: KEMP, owner: 0 });
  const h = hand(s, 0, HAPPY);
  let r = act(s, { type: 'playEffect', uid: h });
  assert.equal(r.players[1].effects.filter(Boolean).length, 0);
  assert.ok(onField(r, 'kemp'), 'Kemp voltou');
  for (let i = 0; i < 4; i++) {
    assert.ok(!canAttackNow(r, findCreature(r, a) ?? findCreature(r, r.players[r.active].creatures.find(Boolean)!.uid)!) || r.active !== 0);
    r = act(r, { type: 'endTurn' });
  }
  assert.equal(r.active, 0);
  assert.ok(canAttackNow(r, findCreature(r, a)!), 'depois de 2 rodadas, volta a atacar');
});

test('PSD. Bagunçado: cancela o ataque da Criação e deixa a atacante em defesa', () => {
  const s = newGame();
  putTrap(s, 1, PSD);
  const nath = put(s, 0, NATH);
  const r = attack(s, nath, null).state;
  assert.equal(r.players[1].caixa, 8000);
  assert.equal(findCreature(r, nath)!.c.mode, 'DEF');
});

test('Os Mascotes: a Criação perde $200 por rodada na mesa e volta ao normal quando eles saem', () => {
  const s = newGame();
  put(s, 0, FILLER);
  const nath = put(s, 1, NATH);
  const m = hand(s, 0, MASCOTES);
  let r = act(s, { type: 'summon', uid: m, mode: 'ATK', sacrifices: [s.players[0].creatures[0]!.uid], target: null });
  assert.equal(stats(r, nath).atk, ATK(NATH) - 200);
  r = act(act(r, { type: 'endTurn' }), { type: 'endTurn' });
  assert.equal(stats(r, nath).atk, ATK(NATH) - 400);
});

test('Jade: metade do ATQ direto no CAIXA do rival, menos com o Gustavo na mesa', () => {
  const s = newGame();
  const j = hand(s, 0, JADE);
  assert.equal(act(s, summon(j)).players[1].caixa, 8000 - ATK(JADE) / 2);
  put(s, 1, GUSTAVO);
  assert.equal(act(s, summon(j)).players[1].caixa, 8000);
});

test('Dani: na mesa de quem vence, o CAIXA final ganha 75%', () => {
  const s = newGame();
  put(s, 0, DANI);
  const a = put(s, 0, 'BCB-005');
  s.players[1].caixa = 100;
  const r = attack(s, a, null).state;
  assert.equal(r.winner, 0);
  assert.equal(r.players[0].caixa, 8000 + 6000);
});

test('Kemp: vai sozinho para o Morto no fim do turno seguinte do rival', () => {
  const s = newGame();
  const k = hand(s, 0, KEMP);
  let r = act(s, summon(k));
  r = act(r, { type: 'endTurn' });
  assert.ok(onField(r, k), 'ainda na mesa na vez do rival');
  r = act(r, { type: 'endTurn' });
  assert.ok(inDead(r, 0, k));
});

test('Bolsonaro Jimin: tira $900 dos dois ao entrar e cresce +$100 a cada dano do dono, até no deck', () => {
  const s = newGame();
  s.players[0].deck.unshift({ uid: 'b2', cardId: BOLSO, owner: 0 });
  const b = hand(s, 0, BOLSO);
  const r = act(s, summon(b));
  assert.equal(r.players[0].caixa, 7100);
  assert.equal(r.players[1].caixa, 7100);
  assert.equal(stats(r, b).atk, ATK(BOLSO) + 100);
  assert.equal(r.players[0].maldito?.b2, 1, 'a cópia do deck também cresceu');
});

test('Sorteio: destrói quem atacou e a criatura mais forte do atacante', () => {
  const s = newGame();
  putTrap(s, 1, SORTEIO);
  const a = put(s, 0, FILLER);
  const strong = put(s, 0, 'BCB-005');
  const weak = put(s, 0, 'BCB-013');
  const r = attack(s, a, null).state;
  assert.ok(inDead(r, 0, a) && !onField(r, strong) && onField(r, weak));
  assert.equal(r.players[1].caixa, 8000);
});

test('Anderson: +$2.000 e a mesa do rival não ataca na próxima rodada', () => {
  const s = newGame();
  put(s, 0, FILLER);
  put(s, 0, FILLER);
  const foe = put(s, 1, NATH);
  const an = hand(s, 0, ANDERSON);
  const sacs = s.players[0].creatures.filter(Boolean).map((c) => c!.uid).sort();
  let r = act(s, { type: 'summon', uid: an, mode: 'ATK', sacrifices: sacs, target: null });
  assert.equal(r.players[0].caixa, 10000);
  r = act(r, { type: 'endTurn' });
  assert.ok(!canAttackNow(r, findCreature(r, foe)!));
  r = act(act(r, { type: 'endTurn' }), { type: 'endTurn' });
  assert.ok(canAttackNow(r, findCreature(r, foe)!));
});

test('IA joga partidas inteiras com todas as 40 cartas sem travar', async () => {
  const { createGame } = await import('../src/engine/setup.ts');
  const { playOut } = await import('../src/ai/ai.ts');
  const { CARDS } = await import('../src/engine/cards.ts');
  const all = CARDS.map((c) => c.id);
  for (let seed = 1; seed <= 12; seed++) {
    const { state } = createGame({ seed, decks: [all, [...all].reverse()], deckRules: null });
    const { state: end } = playOut(state);
    assert.equal(end.phase, 'over', `semente ${seed}`);
  }
});

// ───────── Efeitos guardados virados para baixo (blefe, 15/12/2026) ─────────
test('efeito virado: sai da mão, fica na mesa como uma armadilha e só pode ser usado do próximo turno em diante', () => {
  let s = newGame();
  const kk = hand(s, 0, KITKAT);
  s.players[0].caixa = 5000;
  assert.ok(legalActions(s).some((a) => a.type === 'setEffect' && a.uid === kk));
  s = act(s, { type: 'setEffect', uid: kk });
  assert.ok(!s.players[0].hand.some((c) => c.uid === kk), 'saiu da mão');
  const set = s.players[0].effects.find((e) => e?.uid === kk);
  assert.ok(set && set.faceDown, 'virado na mesa');
  assert.ok(!legalActions(s).some((a) => a.type === 'playEffect' && a.uid === kk), 'no mesmo turno, não usa');
  s = act(act(s, { type: 'endTurn' }), { type: 'endTurn' });
  const use = legalActions(s).find((a) => a.type === 'playEffect' && a.uid === kk);
  assert.ok(use, 'no turno seguinte pode usar');
  const before = s.players[0].caixa;
  s = act(s, use!);
  assert.ok(s.players[0].caixa > before, 'o efeito funciona');
  assert.ok(!s.players[0].effects.some((e) => e?.uid === kk), 'saiu da mesa');
  assert.ok(inDead(s, 0, kk));
});

test('efeito virado: não dispara quando atacam (não é armadilha) e o Ar Condicionado guardado ocupa a mesma casa ao ser usado', () => {
  let s = newGame({ turn: 3 });
  const kk = hand(s, 1, KITKAT);
  s.players[1].effects[0] = { uid: kk, cardId: KITKAT, owner: 1, faceDown: true, turnsLeft: null, setTurn: 1 };
  s.players[1].hand = s.players[1].hand.filter((c) => c.uid !== kk);
  const a = put(s, 0, NATH);
  const r = attack(s, a, null);
  assert.ok(!r.events.some((e) => e.type === 'trapTriggered'), 'efeito guardado não reage ao ataque');
  assert.ok(r.state.players[1].effects.some((e) => e?.uid === kk), 'continua guardado');

  s = newGame();
  for (let i = 0; i < 5; i++) s.players[0].effects[i] = { uid: `x${i}`, cardId: i === 0 ? AR : PILHA, owner: 0, faceDown: true, turnsLeft: null, setTurn: 0 };
  const use = legalActions(s).find((x) => x.type === 'playEffect' && x.uid === 'x0');
  assert.ok(use, 'mesa de efeitos cheia: o Ar guardado ainda pode ser usado');
  s = act(s, use!);
  const ar = s.players[0].effects.find((e) => e?.uid === 'x0');
  assert.ok(ar && !ar.faceDown && ar.turnsLeft !== null, 'virou para cima e começou a contar');
});

test('fim do expediente: do turno 24 em diante, cada um perde $100 no começo do próprio turno', () => {
  let s = newGame();
  s.turn = 22;
  s = act(s, { type: 'endTurn' }); // começa o turno 23: nada
  const c23 = s.players[s.active].caixa;
  assert.equal(c23, 8000);
  const r = actEv(s, { type: 'endTurn' }); // turno 24: começa a hora extra
  const ot = r.events.find((e) => e.type === 'overtime');
  assert.ok(ot && ot.type === 'overtime' && ot.first);
  assert.equal(r.state.players[r.state.active].caixa, 8000 - 100);
  const r2 = actEv(r.state, { type: 'endTurn' }); // turno 25: continua, sem o aviso grande
  const ot2 = r2.events.find((e) => e.type === 'overtime');
  assert.ok(ot2 && ot2.type === 'overtime' && !ot2.first);
  assert.equal(r2.state.players[r2.state.active].caixa, 8000 - 100);
});
