// Força de cada carta: deck aleatório com 3 cópias da carta contra decks aleatórios (IA padrão dos dois lados).
// Uso: node scripts/card-power.ts [partidas por carta=300]. Serve para montar os grupos weak/medium/good de data/campaign.json.
import { applyAction } from '../src/engine/engine.ts';
import { createGame, TEST_DECK_RULES } from '../src/engine/setup.ts';
import { CARDS } from '../src/engine/cards.ts';
import { chooseWithProfile, DEFAULT_WEIGHTS } from '../src/ai/ai.ts';
import { randomDeck } from '../src/sim/randomDeck.ts';
const G = Number(process.argv[2] ?? 300);
const P = { weights: DEFAULT_WEIGHTS, mistake: 0 };
const out: [string, string, number][] = [];
for (const card of CARDS) {
  let w = 0, dec = 0;
  for (let g = 0; g < G; g++) {
    const seed = 1000 + g * 7919, r = { rng: seed };
    let x = seed; const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const a = randomDeck(r, TEST_DECK_RULES).filter((id) => id !== card.id).slice(0, 37).concat([card.id, card.id, card.id]);
    const b = randomDeck(r, TEST_DECK_RULES).filter((id) => id !== card.id);
    while (b.length < 40) { const y = randomDeck(r, TEST_DECK_RULES).find((id) => id !== card.id && b.filter((z) => z === id).length < 3); if (y) b.push(y); }
    const swap = g % 2 === 1, decks: [string[], string[]] = swap ? [b, a] : [a, b], me = swap ? 1 : 0;
    let s = createGame({ seed, decks, deckRules: TEST_DECK_RULES }).state, n = 0;
    while (s.phase !== 'over' && n++ < 5000) s = applyAction(s, chooseWithProfile(s, P, rnd)).state;
    if (s.winner === 'draw' || s.winner === null) continue;
    dec++; if (s.winner === me) w++;
  }
  out.push([card.id, card.name, w / Math.max(1, dec)]);
  console.error(card.id, (w / dec * 100).toFixed(0));
}
out.sort((a, b) => b[2] - a[2]);
for (const [id, name, v] of out) console.log(id, (v * 100).toFixed(1), name);
