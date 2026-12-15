import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction } from '../src/engine/engine.ts';
import { createGame } from '../src/engine/setup.ts';
import { TUTORIAL, stepActions } from '../src/meta/tutorial.ts';

test('tutorial (15/12/2026): o roteiro inteiro é legal passo a passo e termina com a sua vitória', () => {
  let s = createGame({ seed: TUTORIAL.seed, decks: TUTORIAL.decks, firstPlayer: 0, noShuffle: true, deckRules: null, caixa: TUTORIAL.caixa }).state;
  for (const [i, st] of TUTORIAL.steps.entries()) {
    assert.equal(s.active, st.who, `passo ${i + 1} (${st.type} ${st.card ?? ''}): é a vez de ${st.who}`);
    let opts = stepActions(s, st);
    // ataque: entra na batalha antes, se precisar
    if (opts.length && opts.every((a) => a.type === 'enterBattle')) { s = applyAction(s, opts[0]).state; opts = stepActions(s, st); }
    const a = opts.find((x) => x.type === st.type);
    assert.ok(a, `passo ${i + 1} (${st.type} ${st.card ?? ''} → ${st.target ?? ''}) não está entre as jogadas permitidas`);
    s = applyAction(s, a!).state;
  }
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 0);
});
