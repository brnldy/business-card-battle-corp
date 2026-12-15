// Campanha: 30 batalhas contra empresas sorteadas, com a dificuldade subindo de 10 em 10 e um chefe na 30ª.
// Lógica pura (sem tela): quem grava é o save (src/meta/meta.ts → applyMatch) e quem mostra é o lobby.
// Números e nomes em data/campaign.json; calibragem em docs/CAMPAIGN.md (scripts/campaign-sim.ts).
import data from '../../data/campaign.json' with { type: 'json' };
import { DEFAULT_WEIGHTS, SHARP_WEIGHTS, type AIProfile } from '../ai/ai.ts';
import { random, shuffle } from '../engine/rng.ts';
import { TEST_DECK_RULES } from '../engine/setup.ts';
import { copyLimit } from '../engine/cards.ts';
import { randomDeck } from '../sim/randomDeck.ts';

type DeckMap = Record<string, number>;
/**
 * Uma faixa de batalhas. `deck`: "pools" = sorteado entre os grupos de cartas em `pools` (fracas, médias, fortes);
 * "pool" = entre as cartas do jogador; "market" = entre todas; "theme" = um dos decks temáticos.
 * `mistake`: [na 1ª batalha da faixa, na última]: a rival erra menos a cada batalha (sobrescreve o erro do perfil).
 */
/** Regra especial de chefe: CAIXA inicial e cartas a mais na mão do rival. */
export interface BossRule { rule: string; text: string; caixa: number; hand: number }
/** Mini-chefe numa batalha (10, 20, 29): o executivo da empresa da vez, com regra, deck e IA próprios. */
export interface MiniBoss extends BossRule { stage: number; title: string; pools: string[]; ai: string; mistake: number; reward: number }
interface TierDef { from: number; to: number; name: string; ai: string; deck: 'pools' | 'pool' | 'market' | 'theme'; pools?: string[]; reward: number; mistake?: [number, number] }
export const CAMPAIGN = data as unknown as {
  length: number; companies: string[]; tiers: TierDef[];
  boss: { name: string; ai: string; reward: number; deck: DeckMap | null } & BossRule;
  miniBosses: MiniBoss[];
  ai: Record<string, { mistake: number; weights: 'default' | 'sharp' }>;
  themeDecks: { name: string; cards: DeckMap }[];
  /** as cartas em grupos de força (medida em docs/CAMPAIGN.md): weak, medium, good */
  pools: Record<string, string[]>;
};
/** Todas as rivais da campanha (as 29 sorteadas + o chefe). */
export const ALL_RIVALS = [...CAMPAIGN.companies, CAMPAIGN.boss.name];

/** Onde o jogador está: `stage` = batalhas já vencidas (0 a 30); `order` = as 30 rivais na ordem desta empresa. */
export interface CampaignState { order: string[]; stage: number; cleared: boolean }

export const expandDeck = (m: DeckMap): string[] => Object.entries(m).flatMap(([id, n]) => Array<string>(n).fill(id));

/** Campanha nova: as 29 empresas embaralhadas e o chefe sempre no fim. */
export function newCampaign(seed = 1): CampaignState {
  const r = { rng: seed | 0 || 1 }, list = [...CAMPAIGN.companies];
  shuffle(r, list);
  return { order: [...list, CAMPAIGN.boss.name], stage: 0, cleared: false };
}
/** Conserta campanhas antigas ou incompletas (empresas novas no arquivo, chefe trocado). */
export function fixCampaign(c: Partial<CampaignState> | undefined, seed = 1): CampaignState {
  if (!c || !Array.isArray(c.order)) return newCampaign(seed);
  const known = new Set(CAMPAIGN.companies), keep = c.order.filter((n) => known.has(n));
  const missing = CAMPAIGN.companies.filter((n) => !keep.includes(n));
  const order = [...keep, ...missing].slice(0, CAMPAIGN.length - 1).concat(CAMPAIGN.boss.name);
  const stage = Math.max(0, Math.min(CAMPAIGN.length, Number(c.stage) | 0));
  return { order, stage, cleared: !!c.cleared || stage >= CAMPAIGN.length };
}

export const isBossStage = (stage: number): boolean => stage === CAMPAIGN.length - 1;
/** Mini-chefe da batalha (0 = primeira), se houver. */
export const miniBossAt = (stage: number): MiniBoss | null => CAMPAIGN.miniBosses?.find((m) => m.stage === stage + 1) ?? null;
/** Faixa (0, 1, 2) ou 3 para o chefe, pela batalha (0 = primeira). */
export function tierOf(stage: number): number {
  if (isBossStage(stage)) return 3;
  const n = stage + 1;
  return Math.max(0, CAMPAIGN.tiers.findIndex((t) => n >= t.from && n <= t.to));
}
export function profileOf(key: string): AIProfile {
  const a = CAMPAIGN.ai[key] ?? CAMPAIGN.ai.normal;
  return { mistake: a.mistake, weights: a.weights === 'sharp' ? SHARP_WEIGHTS : DEFAULT_WEIGHTS };
}

/** Deck sorteado só entre as cartas de uma lista (até 3 cópias): as do jogador (modo "pool") ou os grupos de força da faixa ("pools"). */
export function deckFromPool(r: { rng: number }, ids: string[]): string[] {
  const pool = ids.flatMap((id) => Array<string>(copyLimit(id, TEST_DECK_RULES.maxCopies)).fill(id));
  if (pool.length < TEST_DECK_RULES.size) return randomDeck(r, TEST_DECK_RULES);
  const deck: string[] = [];
  while (deck.length < TEST_DECK_RULES.size) deck.push(pool.splice(Math.floor(random(r) * pool.length), 1)[0]);
  return deck;
}
/** Erro da rival numa batalha da faixa: vai do primeiro ao segundo valor de `mistake`, batalha a batalha. */
export function tierProfile(t: TierDef, stage: number): AIProfile {
  const p = profileOf(t.ai);
  if (!t.mistake) return p;
  const k = t.to > t.from ? Math.min(1, Math.max(0, (stage + 1 - t.from) / (t.to - t.from))) : 0;
  return { ...p, mistake: t.mistake[0] + (t.mistake[1] - t.mistake[0]) * k };
}
/** Deck da rival numa faixa. */
export function tierDeck(t: TierDef, r: { rng: number }, poolIds: string[]): { deck: string[]; deckName: string | null } {
  if (t.deck === 'pools') return { deck: deckFromPool(r, poolCards(t)), deckName: null };
  if (t.deck === 'pool') return { deck: deckFromPool(r, poolIds), deckName: null };
  if (t.deck === 'market') return { deck: randomDeck(r, TEST_DECK_RULES), deckName: null };
  const d = CAMPAIGN.themeDecks[Math.floor(random(r) * CAMPAIGN.themeDecks.length)];
  return { deck: expandDeck(d.cards), deckName: d.name };
}
/** As cartas de onde sai o deck de uma faixa "pools". */
export const poolCards = (t: TierDef): string[] => (t.pools ?? []).flatMap((k) => CAMPAIGN.pools[k] ?? []);
export const bossDeck = (): string[] => expandDeck(CAMPAIGN.boss.deck ?? CAMPAIGN.themeDecks[0].cards);

export interface RivalPlan {
  name: string; stage: number; total: number; tier: number; tierName: string; boss: boolean; free: boolean;
  ai: AIProfile; deck: string[]; deckName: string | null; reward: number;
  /** mini-chefe ou chefe: título (cargo), nome da regra e texto dela; caixa/hand do rival no começo */
  special?: { title: string; rule: string; text: string; caixa: number; hand: number } | null;
}
/**
 * A próxima reunião: quem é a rival, com que deck e que IA. Depois da campanha concluída, as reuniões são livres:
 * rival qualquer das 30, no nível mais alto, sem avançar nada.
 */
export function rivalPlan(c: CampaignState, poolIds: string[], seed: number): RivalPlan {
  const r = { rng: seed | 0 || 1 };
  const free = c.cleared || c.stage >= CAMPAIGN.length;
  const stage = free ? Math.floor(random(r) * (CAMPAIGN.length - 1)) : c.stage;
  const tier = free ? 2 : tierOf(stage), boss = !free && tier === 3;
  const name = free ? c.order[Math.floor(random(r) * c.order.length)] : c.order[stage];
  const B = CAMPAIGN.boss;
  if (boss) return { name, stage: stage + 1, total: CAMPAIGN.length, tier, tierName: 'Chefe final', boss, free, ai: profileOf(B.ai), deck: bossDeck(), deckName: null, reward: B.reward, special: B.rule ? { title: 'Chefe final', rule: B.rule, text: B.text, caixa: B.caixa, hand: B.hand } : null };
  const mini = free ? null : miniBossAt(stage);
  if (mini) return { name, stage: stage + 1, total: CAMPAIGN.length, tier, tierName: 'Mini-chefe', boss, free, ai: { ...profileOf(mini.ai), mistake: mini.mistake }, deck: deckFromPool(r, mini.pools.flatMap((k) => CAMPAIGN.pools[k] ?? [])), deckName: null, reward: mini.reward, special: { title: mini.title, rule: mini.rule, text: mini.text, caixa: mini.caixa, hand: mini.hand } };
  const t = CAMPAIGN.tiers[tier];
  const { deck, deckName } = tierDeck(t, r, poolIds);
  return { name, stage: stage + 1, total: CAMPAIGN.length, tier, tierName: t.name, boss, free, ai: free ? profileOf(t.ai) : tierProfile(t, stage), deck, deckName, reward: free ? 1 : t.reward };
}

/** Resultado de uma batalha da campanha: vitória avança uma casa; derrota e empate deixam na mesma. */
export function advanceCampaign(c: CampaignState, stagePlayed: number, result: 'win' | 'loss' | 'draw'): { campaign: CampaignState; advanced: boolean; finished: boolean } {
  if (c.cleared || result !== 'win' || stagePlayed !== c.stage + 1) return { campaign: c, advanced: false, finished: false };
  const stage = c.stage + 1, cleared = stage >= CAMPAIGN.length;
  return { campaign: { ...c, stage, cleared }, advanced: true, finished: cleared };
}
