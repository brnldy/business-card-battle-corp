// Meta-jogo (o lobby): coleção, decks, loja, pacotes, reciclagem, metas do dia, conquistas, histórico.
// Lógica pura, sem tela nem navegador: recebe o save e devolve um save novo. Os números ficam em data/meta.json.
// Quem grava no navegador é remake/src/save.js; quem desenha é remake/src/lobbyui.js.
import metaData from '../../data/meta.json' with { type: 'json' };
import { CARDS, CARDS_BY_ID, copyLimit } from '../engine/cards.ts';
import { random } from '../engine/rng.ts';
import { TEST_DECK_RULES, validateDeck as validateList } from '../engine/setup.ts';
import type { DeckRules } from '../engine/setup.ts';
import type { GameEvent, GameState, PlayerId } from '../engine/types.ts';
import { newCampaign, fixCampaign, advanceCampaign, type CampaignState } from './campaign.ts';

export type Rarity = 'common' | 'rare' | 'legendary';
export type MissionKind = 'play' | 'win' | 'summon' | 'destroy' | 'damage' | 'effect' | 'trap' | 'sacrifice' | 'direct';
export interface MissionDef { id: string; kind: MissionKind; goal: number; reward: number; text: string }
export interface AchievementDef { id: string; name: string; text: string; reward: number }
export interface CosmeticDef { id: string; kind: 'logo' | 'back'; name: string; price: number }
export interface ReadyDeckDef { id: string; name: string; price: number; text: string; cards: Record<string, number> }

export const META = metaData as unknown as {
  startingPatrimonio: number; historyLimit: number; maxDecks: number; recycleRate: number; lossReward: number;
  singlePrice: Record<Rarity, number>;
  booster: { price: number; size: number; odds: Record<Rarity, number> };
  /** version sobe quando o kit muda; previous = o kit anterior (para trocar o deck de quem não mexeu nele) */
  starterDeck: { name: string; version?: number; previous?: Record<string, number>; cards: Record<string, number> };
  readyDecks: ReadyDeckDef[]; cosmetics: CosmeticDef[];
  missionsPerDay: number; missions: MissionDef[]; achievements: AchievementDef[];
};
/** Regras de deck do lobby: 40 cartas, até 3 cópias enquanto houver menos de 20 cartas diferentes (GDD §13). */
export const DECK_RULES: DeckRules = TEST_DECK_RULES;
export const RARITY_PT: Record<Rarity, string> = { common: 'Comum', rare: 'Rara', legendary: 'Lendária' };
export const rarityOf = (cardId: string): Rarity => (CARDS_BY_ID.get(cardId)?.rarity as Rarity | null | undefined) ?? 'common';

export interface Deck { name: string; cards: string[] }
export interface HistoryEntry { at: number; rival: string; result: 'win' | 'loss' | 'draw'; turns: number; caixa: [number, number]; reward: number }
export interface MissionState { id: string; progress: number; claimed: boolean }
export interface Stats {
  games: number; wins: number; losses: number; draws: number; streak: number; bestStreak: number;
  biggestHit: number; totalDamage: number; earned: number; packs: number; recycled: number;
  plays: Record<string, number>; rivals: Record<string, { w: number; l: number }>;
  // Currículo (15/12/2026): acumulado da carreira
  dmgBy: Record<string, number>; killsBy: Record<string, number>;
  kills: number; lost: number; taken: number; biggestTaken: number; biggestTakenBy: string | null;
  summons: number; effects: number; trapsHit: number; coins: number; coinWins: number; overtime: number; healed: number;
  turns: number; longest: number; quickestWin: number;
}
export interface Save {
  v: 1; rng: number; patrimonio: number;
  collection: Record<string, number>;
  decks: Deck[]; activeDeck: number;
  history: HistoryEntry[]; stats: Stats;
  missions: { day: string; list: MissionState[] };
  achievements: Record<string, number>;
  cosmetics: { owned: string[]; logo: string; back: string };
  /** campanha de 30 batalhas (src/meta/campaign.ts) */
  campaign: CampaignState;
  /** versão do kit do novato que este save já recebeu */
  kit?: number;
}

const expand = (cards: Record<string, number>): string[] => Object.entries(cards).flatMap(([id, n]) => Array<string>(n).fill(id));
/** a mesma lista de cartas, em qualquer ordem, dá a mesma chave */
const listKey = (cards: string[]): string => [...cards].sort().join();
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const freeCosmetics = () => META.cosmetics.filter((c) => c.price === 0).map((c) => c.id);
const emptyStats = (): Stats => ({
  games: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, biggestHit: 0, totalDamage: 0, earned: 0, packs: 0, recycled: 0, plays: {}, rivals: {},
  dmgBy: {}, killsBy: {}, kills: 0, lost: 0, taken: 0, biggestTaken: 0, biggestTakenBy: null,
  summons: 0, effects: 0, trapsHit: 0, coins: 0, coinWins: 0, overtime: 0, healed: 0, turns: 0, longest: 0, quickestWin: 0,
});

/** Save de quem entra pela primeira vez: o kit do novato (que nunca se perde) e um troco de PATRIMÔNIO. */
export function newSave(seed = 1): Save {
  const free = freeCosmetics();
  return {
    v: 1, rng: seed | 0, patrimonio: META.startingPatrimonio,
    collection: { ...META.starterDeck.cards },
    decks: [{ name: META.starterDeck.name, cards: expand(META.starterDeck.cards) }], activeDeck: 0,
    history: [], stats: emptyStats(), missions: { day: '', list: [] }, achievements: {},
    cosmetics: { owned: free, logo: free.find((id) => id.startsWith('logo-'))!, back: free.find((id) => id.startsWith('back-'))! },
    campaign: newCampaign(seed ^ 0x2c1b3c6d),
    kit: META.starterDeck.version ?? 1,
  };
}
/** Conserta saves antigos ou incompletos sem jogar fora o que o jogador já tem. */
export function migrate(raw: unknown, seed = 1): Save {
  const base = newSave(seed);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Save>;
  const s: Save = { ...base, ...r, stats: { ...base.stats, ...(r.stats ?? {}) }, cosmetics: { ...base.cosmetics, ...(r.cosmetics ?? {}) }, missions: r.missions ?? base.missions } as Save;
  s.v = 1;
  s.campaign = fixCampaign(r.campaign, seed ^ 0x2c1b3c6d);
  // cartas que deixaram de existir saem da coleção e dos decks
  s.collection = Object.fromEntries(Object.entries(s.collection ?? {}).filter(([id, n]) => CARDS_BY_ID.has(id) && n > 0));
  s.decks = (Array.isArray(s.decks) ? s.decks : []).map((d) => ({ name: String(d.name ?? 'Deck'), cards: (d.cards ?? []).filter((id) => CARDS_BY_ID.has(id)) }));
  if (!s.decks.length) { s.decks = base.decks; for (const [id, n] of Object.entries(META.starterDeck.cards)) s.collection[id] = Math.max(s.collection[id] ?? 0, n); }
  // Kit novo (13/12/2026: cartas BW_0020 a BW_0040): quem já jogava ganha as cartas do kit novo.
  // O deck do kit antigo, se ninguém mexeu nele, vira o kit novo; senão o kit novo entra como deck a mais (se couber).
  const kitV = META.starterDeck.version ?? 1;
  if ((r.kit ?? 1) < kitV) {
    for (const [id, n] of Object.entries(META.starterDeck.cards)) s.collection[id] = Math.max(s.collection[id] ?? 0, n);
    const kitList = expand(META.starterDeck.cards);
    const oldKey = META.starterDeck.previous ? listKey(expand(META.starterDeck.previous)) : null;
    const i = oldKey ? s.decks.findIndex((d) => listKey(d.cards) === oldKey) : -1;
    if (i >= 0) s.decks[i] = { name: META.starterDeck.name, cards: kitList };
    else if (!s.decks.some((d) => listKey(d.cards) === listKey(kitList)) && s.decks.length < META.maxDecks) s.decks.push({ name: META.starterDeck.name, cards: kitList });
  }
  s.kit = kitV;
  // Cartas únicas (15/12/2026: Sorteio e Anderson): deck salvo com cópia sobrando troca a sobra por outra carta livre.
  s.decks = s.decks.map((d) => {
    const over = [...new Set(d.cards)].some((id) => d.cards.filter((x) => x === id).length > maxCopiesOf(id));
    return over ? { ...d, cards: autoFill(s, d.cards) } : d;
  });
  s.activeDeck = Math.min(Math.max(0, s.activeDeck | 0), s.decks.length - 1);
  s.cosmetics.owned = [...new Set([...freeCosmetics(), ...(s.cosmetics.owned ?? [])])].filter((id) => META.cosmetics.some((c) => c.id === id));
  if (!s.cosmetics.owned.includes(s.cosmetics.logo)) s.cosmetics.logo = base.cosmetics.logo;
  if (!s.cosmetics.owned.includes(s.cosmetics.back)) s.cosmetics.back = base.cosmetics.back;
  return s;
}

// ───────── coleção e decks ─────────
export const owned = (s: Save, cardId: string): number => s.collection[cardId] ?? 0;
export const maxCopies = (): number => DECK_RULES.maxCopies;
/** Limite de cópias desta carta num deck (1 para as únicas). */
export const maxCopiesOf = (cardId: string): number => copyLimit(cardId, DECK_RULES.maxCopies);
/** Cópias além do limite de um deck: é o que dá para reciclar. */
export const extrasOf = (s: Save, cardId: string): number => Math.max(0, owned(s, cardId) - maxCopiesOf(cardId));
export const totalExtras = (s: Save): number => CARDS.reduce((n, c) => n + extrasOf(s, c.id), 0);
export const distinctOwned = (s: Save): number => CARDS.filter((c) => owned(s, c.id) > 0).length;
export const priceOf = (cardId: string): number => META.singlePrice[rarityOf(cardId)];
export const recycleValue = (cardId: string): number => Math.round(priceOf(cardId) * META.recycleRate);

/** Erros de um deck, já em frases para mostrar ao jogador. Lista vazia = deck válido. */
export function deckErrors(s: Save, cards: string[]): string[] {
  const errors: string[] = [];
  if (cards.length !== DECK_RULES.size) errors.push(cards.length < DECK_RULES.size ? `Faltam ${DECK_RULES.size - cards.length} cartas para fechar ${DECK_RULES.size}.` : `Tem ${cards.length - DECK_RULES.size} cartas a mais (o deck é de ${DECK_RULES.size}).`);
  const counts = new Map<string, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const name = CARDS_BY_ID.get(id)?.name ?? id;
    if (!CARDS_BY_ID.has(id)) errors.push(`Carta desconhecida: ${id}.`);
    else if (n > maxCopiesOf(id)) errors.push(maxCopiesOf(id) === 1 ? `${name} é única: só 1 por deck.` : `${name}: ${n} cópias (o máximo é ${maxCopiesOf(id)}).`);
    else if (n > owned(s, id)) errors.push(`${name}: o deck usa ${n}, você só tem ${owned(s, id)}.`);
  }
  return errors;
}
export const activeDeck = (s: Save): Deck => s.decks[s.activeDeck] ?? s.decks[0];
export const activeDeckValid = (s: Save): boolean => deckErrors(s, activeDeck(s).cards).length === 0 && validateList(activeDeck(s).cards, DECK_RULES).length === 0;

export type Result<T = object> = ({ ok: true; save: Save; unlocked: AchievementDef[] } & T) | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
function done<T extends object>(s: Save, now: number, extra: T): Result<T> {
  const unlocked = grantAchievements(s, now);
  return { ok: true, save: s, unlocked, ...extra };
}

/** Salva (ou cria, com index = -1) um deck. Aceita deck incompleto: só o deck ativo precisa estar válido para duelar. */
export function saveDeck(save: Save, index: number, deck: Deck, now = 0): Result<{ index: number }> {
  const s = clone(save);
  const name = deck.name.replace(/\s+/g, ' ').trim().slice(0, 24) || 'Deck sem nome';
  const cards = deck.cards.filter((id) => CARDS_BY_ID.has(id));
  if (index < 0) { if (s.decks.length >= META.maxDecks) return fail(`Você já tem ${META.maxDecks} decks. Apague um para criar outro.`); s.decks.push({ name, cards }); index = s.decks.length - 1; }
  else if (!s.decks[index]) return fail('Deck não encontrado.');
  else s.decks[index] = { name, cards };
  // "montar o próprio deck" (conquista) = salvar um deck de 40 válido, diferente do kit e dos decks prontos da loja;
  // deck em branco, rascunho ou só renomear um deck pronto não conta
  const key = listKey(cards), bought = [META.starterDeck, ...META.readyDecks].some((x) => listKey(expand(x.cards)) === key);
  if (cards.length === DECK_RULES.size && deckErrors(s, cards).length === 0 && !bought) (s as Save & { _built?: boolean })._built = true;
  return done(s, now, { index });
}
export function deleteDeck(save: Save, index: number): Result {
  if (save.decks.length <= 1) return fail('Você precisa ter pelo menos um deck.');
  const s = clone(save);
  s.decks.splice(index, 1);
  s.activeDeck = s.activeDeck === index ? 0 : s.activeDeck > index ? s.activeDeck - 1 : s.activeDeck;
  return { ok: true, save: s, unlocked: [] };
}
export function setActiveDeck(save: Save, index: number): Result {
  if (!save.decks[index]) return fail('Deck não encontrado.');
  return { ok: true, save: { ...clone(save), activeDeck: index }, unlocked: [] };
}
/** Copia um deck para uma gaveta nova, no fim da lista, com "(cópia)" no nome. */
export function duplicateDeck(save: Save, index: number, now = 0): Result<{ index: number }> {
  const d = save.decks[index];
  if (!d) return fail('Deck não encontrado.');
  if (save.decks.length >= META.maxDecks) return fail(`Você já tem ${META.maxDecks} decks. Apague um para copiar este.`);
  const tag = ' (cópia)';
  return saveDeck(save, -1, { name: d.name.slice(0, 24 - tag.length).trim() + tag, cards: [...d.cards] }, now);
}

/** Quanto cada tipo de carta pesa na montagem automática. */
const AUTO = { effectShare: 0.2, maxSacrifice: 6 };
const autoScore = (id: string): number => {
  const c = CARDS_BY_ID.get(id)!, r = rarityOf(id), bonus = r === 'legendary' ? 0.6 : r === 'rare' ? 0.3 : 0;
  if (c.kind === 'effect_instant' || c.kind === 'effect_trap') return 1 + bonus;
  return ((c.atk ?? 0) + (c.def ?? 0)) / 1000 + bonus - (c.cost ?? 0) * 0.9;
};
/**
 * Completa um deck até o tamanho oficial só com cartas da coleção, sem tirar nada do que já está nele.
 * Critério: as criaturas mais fortes (ATQ + DEF, raridade, menos sacrifício), cerca de 1 efeito a cada 5 cartas
 * e no máximo 6 cartas que pedem sacrifício. Se a coleção não fecha o deck, devolve o máximo possível.
 * Cópias que o jogador não tem (ou acima do limite) saem antes, e as vagas são preenchidas com cartas livres.
 */
export function autoFill(s: Save, cards: string[] = []): string[] {
  const seen = new Map<string, number>();
  const out = cards.filter((id) => {
    if (!CARDS_BY_ID.has(id)) return false;
    const n = (seen.get(id) ?? 0) + 1; seen.set(id, n);
    return n <= Math.min(owned(s, id), maxCopiesOf(id));
  }).slice(0, DECK_RULES.size);
  const inDeck = (id: string) => out.filter((x) => x === id).length;
  const free = (id: string) => Math.max(0, Math.min(owned(s, id), maxCopiesOf(id)) - inDeck(id));
  const isEffect = (id: string) => { const k = CARDS_BY_ID.get(id)!.kind; return k === 'effect_instant' || k === 'effect_trap'; };
  const needsSac = (id: string) => (CARDS_BY_ID.get(id)!.cost ?? 0) > 0;
  const ranked = CARDS.map((c) => c.id).filter((id) => free(id) > 0).sort((a, b) => autoScore(b) - autoScore(a) || a.localeCompare(b));
  const effectGoal = Math.round(DECK_RULES.size * AUTO.effectShare);
  const add = (pick: (id: string) => boolean) => {
    for (const id of ranked) {
      while (out.length < DECK_RULES.size && free(id) > 0 && pick(id)) out.push(id);
    }
  };
  // 1) efeitos até a cota, 2) criaturas, 3) o que sobrar (se faltar criatura ou efeito para fechar)
  add((id) => isEffect(id) && out.filter(isEffect).length < effectGoal);
  add((id) => !isEffect(id) && (!needsSac(id) || out.filter(needsSac).length < AUTO.maxSacrifice) && out.filter((x) => !isEffect(x)).length < DECK_RULES.size - effectGoal);
  add(() => true);
  return out.sort((a, b) => a.localeCompare(b));
}

// ───────── loja ─────────
export function buySingle(save: Save, cardId: string, now = 0): Result {
  if (!CARDS_BY_ID.has(cardId)) return fail('Carta desconhecida.');
  if (owned(save, cardId) >= maxCopiesOf(cardId)) return fail(maxCopiesOf(cardId) === 1 ? 'Carta única: você já tem a cópia que cabe num deck.' : `Você já tem as ${maxCopiesOf(cardId)} cópias que cabem num deck.`);
  const price = priceOf(cardId);
  if (save.patrimonio < price) return fail('PATRIMÔNIO insuficiente.');
  const s = clone(save);
  s.patrimonio -= price; s.collection[cardId] = owned(s, cardId) + 1;
  return done(s, now, {});
}

/** count = quantas cópias você tem depois desta carta (conta certo mesmo se a mesma carta vier 2 vezes no pacote) */
export interface PackCard { cardId: string; rarity: Rarity; isNew: boolean; extra: boolean; count: number }
/**
 * Abre um pacote. Cada carta sorteia a raridade pelas chances de data/meta.json e depois uma carta daquela raridade.
 * Proteção contra repetida: enquanto existir carta que você ainda não completou, o pacote não entrega cópia sobrando.
 */
export function buyBooster(save: Save, now = 0): Result<{ cards: PackCard[] }> {
  const { price, size, odds } = META.booster;
  if (save.patrimonio < price) return fail('PATRIMÔNIO insuficiente.');
  const s = clone(save);
  s.patrimonio -= price;
  const rng = { rng: s.rng };
  const cards: PackCard[] = [];
  const total = odds.common + odds.rare + odds.legendary;
  const open = (r?: Rarity) => CARDS.filter((c) => (!r || rarityOf(c.id) === r) && owned(s, c.id) < maxCopiesOf(c.id));
  for (let i = 0; i < size; i++) {
    const roll = random(rng) * total;
    const rarity: Rarity = roll < odds.legendary ? 'legendary' : roll < odds.legendary + odds.rare ? 'rare' : 'common';
    let pool = open(rarity);
    if (!pool.length) pool = open();
    const extra = pool.length === 0;
    if (extra) pool = CARDS.filter((c) => rarityOf(c.id) === rarity);
    const card = pool[Math.floor(random(rng) * pool.length)];
    s.collection[card.id] = owned(s, card.id) + 1;
    cards.push({ cardId: card.id, rarity: rarityOf(card.id), isNew: owned(s, card.id) === 1, extra, count: owned(s, card.id) });
  }
  s.rng = rng.rng; s.stats.packs += 1;
  return done(s, now, { cards });
}

/** Cartas de um deck pronto que ainda faltam na coleção. */
export function readyDeckMissing(s: Save, deckId: string): Record<string, number> {
  const d = META.readyDecks.find((x) => x.id === deckId);
  const out: Record<string, number> = {};
  if (d) for (const [id, n] of Object.entries(d.cards)) if (n > owned(s, id)) out[id] = n - owned(s, id);
  return out;
}
/** Preço de um deck pronto para este jogador: o preço cheio quando entrega carta, zero quando só guardaria a lista. */
export function readyDeckPrice(s: Save, deckId: string): number {
  const d = META.readyDecks.find((x) => x.id === deckId);
  if (!d) return 0;
  return Object.keys(readyDeckMissing(s, deckId)).length ? d.price : 0;
}
/** Quanto as cópias que faltam custariam compradas avulsas (referência de valor para a loja mostrar). */
export function readyDeckValue(s: Save, deckId: string): number {
  return Object.entries(readyDeckMissing(s, deckId)).reduce((n, [id, k]) => n + priceOf(id) * k, 0);
}
/** Índice do deck seu que já tem exatamente a lista deste deck pronto (-1 se nenhum). */
export function readyDeckOwnedIndex(s: Save, deckId: string): number {
  const d = META.readyDecks.find((x) => x.id === deckId);
  if (!d) return -1;
  const key = listKey(expand(d.cards));
  return s.decks.findIndex((x) => listKey(x.cards) === key);
}
/**
 * Compra um deck pronto: entrega as cartas que faltam e guarda a lista como um deck seu (já escolhido para duelar).
 * Nunca sobrescreve um deck seu: se já existe um com o mesmo nome e outra lista, o novo ganha "(2)".
 * Se você já tem todas as cartas, é grátis (só guarda a lista). Se a lista já está no arquivo, não faz nada.
 */
export function buyReadyDeck(save: Save, deckId: string, now = 0): Result<{ gained: Record<string, number>; index: number; price: number }> {
  const d = META.readyDecks.find((x) => x.id === deckId);
  if (!d) return fail('Deck não encontrado.');
  const gained = readyDeckMissing(save, deckId), price = readyDeckPrice(save, deckId), twin = readyDeckOwnedIndex(save, deckId);
  if (twin >= 0 && !Object.keys(gained).length) return fail(`Este deck já está no seu arquivo ("${save.decks[twin].name}").`);
  if (save.patrimonio < price) return fail('PATRIMÔNIO insuficiente.');
  if (twin < 0 && save.decks.length >= META.maxDecks) return fail(`Você já tem ${META.maxDecks} decks. Apague um para abrir espaço.`);
  const s = clone(save);
  s.patrimonio -= price;
  for (const [id, n] of Object.entries(gained)) s.collection[id] = owned(s, id) + n;
  let index = twin;
  if (index < 0) {
    let name = d.name;
    for (let k = 2; s.decks.some((x) => x.name === name); k++) name = `${d.name.slice(0, 24 - ` (${k})`.length).trim()} (${k})`; // nome de deck tem até 24 letras
    s.decks.push({ name, cards: expand(d.cards) }); index = s.decks.length - 1;
  }
  s.activeDeck = index;
  return done(s, now, { gained, index, price });
}

export function buyCosmetic(save: Save, id: string, now = 0): Result {
  const c = META.cosmetics.find((x) => x.id === id);
  if (!c) return fail('Item não encontrado.');
  if (save.cosmetics.owned.includes(id)) return fail('Você já tem este item.');
  if (save.patrimonio < c.price) return fail('PATRIMÔNIO insuficiente.');
  const s = clone(save);
  s.patrimonio -= c.price; s.cosmetics.owned.push(id);
  return done(s, now, {});
}
export function equipCosmetic(save: Save, id: string, now = 0): Result {
  const c = META.cosmetics.find((x) => x.id === id);
  if (!c || !save.cosmetics.owned.includes(id)) return fail('Você ainda não tem este item.');
  const s = clone(save) as Save & { _styled?: Record<string, boolean> };
  s.cosmetics[c.kind] = id;
  s._styled = { ...(s._styled ?? {}), [c.kind]: true };
  return done(s, now, {});
}

// ───────── reciclagem ─────────
/** Recicla cópias que passam do limite de um deck. Sem cardId, recicla todas as sobras de uma vez. */
export function recycle(save: Save, cardId: string | null, now = 0): Result<{ gained: number; count: number }> {
  const s = clone(save);
  const ids = cardId ? [cardId] : CARDS.map((c) => c.id);
  let gained = 0, count = 0;
  for (const id of ids) {
    const n = extrasOf(s, id);
    if (!n) continue;
    s.collection[id] = owned(s, id) - n; gained += recycleValue(id) * n; count += n;
  }
  if (!count) return fail('Não há cópias sobrando para reciclar.');
  s.patrimonio += gained; s.stats.recycled += count; s.stats.earned += gained;
  return done(s, now, { gained, count });
}

// ───────── metas do dia ─────────
export const missionDef = (id: string): MissionDef | undefined => META.missions.find((m) => m.id === id);
/** Garante as metas do dia: troca a lista quando o dia muda (as mesmas para o mesmo dia). */
export function rollMissions(save: Save, day: string): Save {
  if (save.missions.day === day && save.missions.list.length) return save;
  const s = clone(save);
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rng = { rng: h | 0 };
  const pool = [...META.missions];
  const list: MissionState[] = [];
  while (list.length < META.missionsPerDay && pool.length) list.push({ id: pool.splice(Math.floor(random(rng) * pool.length), 1)[0].id, progress: 0, claimed: false });
  s.missions = { day, list };
  return s;
}
export function claimMission(save: Save, index: number, now = 0): Result<{ reward: number }> {
  const m = save.missions.list[index], def = m && missionDef(m.id);
  if (!m || !def) return fail('Meta não encontrada.');
  if (m.claimed) return fail('Esta meta já foi resgatada.');
  if (m.progress < def.goal) return fail('Esta meta ainda não foi cumprida.');
  const s = clone(save);
  s.missions.list[index].claimed = true; s.patrimonio += def.reward; s.stats.earned += def.reward;
  return done(s, now, { reward: def.reward });
}
export const claimableMissions = (s: Save): number => s.missions.list.filter((m) => !m.claimed && m.progress >= (missionDef(m.id)?.goal ?? Infinity)).length;

// ───────── acompanhamento da partida ─────────
export interface Counters {
  summon: number; destroy: number; damage: number; biggestHit: number; effect: number; trap: number; sacrifice: number; direct: number;
  redirects: number; louro: boolean; plays: Record<string, number>;
  // Ata da partida e currículo (15/12/2026). Opcionais para saves e testes antigos.
  /** dano no CAIXA do rival por carta sua (cardId) */
  dmgBy?: Record<string, number>;
  /** criaturas do rival destruídas em combate por carta sua (cardId) */
  killsBy?: Record<string, number>;
  /** dano que você levou: total, o maior golpe e a carta que deu esse golpe */
  taken?: number; biggestTaken?: number; biggestTakenBy?: string | null;
  /** suas criaturas destruídas */
  lost?: number;
  /** moedas do seu Bruno e quantas deram COROA (a atacante do rival fica com metade da força) */
  coins?: number; coinWins?: number;
  /** suas armadilhas que dispararam e as do rival que pegaram você */
  trapsHit?: number; trapsTaken?: number;
  /** hora extra paga (fim do expediente) e CAIXA recuperado */
  overtime?: number; healed?: number;
}
export interface Tracker { me: PlayerId; owner: Record<string, PlayerId>; card: Record<string, string>; c: Counters; combat?: { attacker: string; defender: string | null } | null }
export function newTracker(state: GameState, me: PlayerId): Tracker {
  const owner: Record<string, PlayerId> = {}, card: Record<string, string> = {};
  for (const p of state.players) for (const c of [...p.deck, ...p.hand, ...p.dead]) { owner[c.uid] = c.owner; card[c.uid] = c.cardId; }
  return {
    me, owner, card, combat: null,
    c: { summon: 0, destroy: 0, damage: 0, biggestHit: 0, effect: 0, trap: 0, sacrifice: 0, direct: 0, redirects: 0, louro: false, plays: {},
      dmgBy: {}, killsBy: {}, taken: 0, biggestTaken: 0, biggestTakenBy: null, lost: 0, coins: 0, coinWins: 0, trapsHit: 0, trapsTaken: 0, overtime: 0, healed: 0 },
  };
}
/** Conta, a partir dos eventos do motor, o que o jogador fez na partida (para metas, conquistas e estatísticas). */
export function track(t: Tracker, events: GameEvent[], state: GameState): void {
  const { me, c } = t, mine = (uid: string) => t.owner[uid] === me;
  const play = (id: string) => { c.plays[id] = (c.plays[id] ?? 0) + 1; };
  for (const e of events) {
    switch (e.type) {
      case 'summon': t.card[e.uid] ??= e.cardId; if (e.player === me) { c.summon++; play(e.cardId); } break;
      case 'effectPlayed': if (e.player === me) { c.effect++; play(e.cardId); } break;
      case 'trapSet': if (e.player === me) c.trap++; break;
      case 'sacrifice': if (e.player === me) c.sacrifice++; break;
      case 'combat': t.combat = { attacker: e.attacker, defender: e.defender }; break;
      case 'destroy': {
        const k = CARDS_BY_ID.get(e.cardId)?.kind;
        if (k !== 'creature' && k !== 'entity') break;
        if (!mine(e.uid)) {
          c.destroy++;
          // quem destruiu: a carta sua que estava no último combate
          const cb = t.combat, killer = cb && (mine(cb.attacker) ? cb.attacker : cb.defender && mine(cb.defender) ? cb.defender : null);
          if (killer && t.card[killer] && c.killsBy) c.killsBy[t.card[killer]] = (c.killsBy[t.card[killer]] ?? 0) + 1;
        } else c.lost = (c.lost ?? 0) + 1;
        break;
      }
      case 'damage':
        if (e.player !== me) {
          c.damage += e.amount; c.biggestHit = Math.max(c.biggestHit, e.amount);
          // crédito à carta sua que causou (só se você jogou essa carta)
          if (e.source && c.dmgBy && (c.plays[e.source] ?? 0) > 0) c.dmgBy[e.source] = (c.dmgBy[e.source] ?? 0) + e.amount;
        } else {
          c.taken = (c.taken ?? 0) + e.amount;
          if (e.source === 'overtime') c.overtime = (c.overtime ?? 0) + e.amount;
          else if (e.amount > (c.biggestTaken ?? 0)) { c.biggestTaken = e.amount; c.biggestTakenBy = e.source; }
        }
        break;
      case 'heal': if (e.player === me) c.healed = (c.healed ?? 0) + e.amount; break;
      case 'coin': if (mine(e.source)) { c.coins = (c.coins ?? 0) + 1; if (e.result === 'coroa') c.coinWins = (c.coinWins ?? 0) + 1; } break;
      case 'trapTriggered': if (e.player === me) c.trapsHit = (c.trapsHit ?? 0) + 1; else c.trapsTaken = (c.trapsTaken ?? 0) + 1; break;

      case 'attack': if (e.target === null && mine(e.attacker)) c.direct++; break;
      case 'attackRedirected': if (mine(e.by)) c.redirects++; break;
      default: break;
    }
  }
  const ids = state.players[me].creatures.filter(Boolean).map((x) => x!.cardId);
  if (ids.includes('BCB-004') && ids.includes('BCB-019')) c.louro = true;
}

export interface MatchResult {
  rival: string; result: 'win' | 'loss' | 'draw'; turns: number; caixa: [number, number]; counters: Counters; training?: boolean; startingCaixa?: number;
  /** batalha da campanha jogada (1 a 30) e multiplicador da recompensa da faixa */
  campaignStage?: number; rewardMul?: number;
}
export interface MatchOutcome { save: Save; reward: number; unlocked: AchievementDef[]; missionsDone: MissionDef[]; advanced?: boolean; finished?: boolean }
/**
 * Fecha uma partida: paga a recompensa (o CAIXA que sobrou, só na vitória), grava histórico e estatísticas,
 * avança as metas do dia e confere as conquistas. Treino não paga, não grava e não conta para nada.
 */
export function applyMatch(save: Save, m: MatchResult, now: number, day: string, allRivals: string[] = []): MatchOutcome {
  if (m.training) return { save, reward: 0, unlocked: [], missionsDone: [], advanced: false, finished: false };
  const s = clone(rollMissions(save, day)) as Save & { _last?: MatchResult };
  const win = m.result === 'win';
  const reward = win ? Math.round(Math.max(0, m.caixa[0]) * (m.rewardMul ?? 1)) : META.lossReward;
  s.patrimonio += reward;
  s.history.unshift({ at: now, rival: m.rival, result: m.result, turns: m.turns, caixa: m.caixa, reward });
  s.history.length = Math.min(s.history.length, META.historyLimit);
  const st = s.stats;
  st.games++; st.earned += reward;
  if (win) { st.wins++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else { if (m.result === 'loss') st.losses++; else st.draws++; st.streak = 0; }
  st.biggestHit = Math.max(st.biggestHit, m.counters.biggestHit); st.totalDamage += m.counters.damage;
  for (const [id, n] of Object.entries(m.counters.plays)) st.plays[id] = (st.plays[id] ?? 0) + n;
  // currículo
  const k = m.counters, sum = (into: Record<string, number>, from?: Record<string, number>) => { for (const [id, n] of Object.entries(from ?? {})) into[id] = (into[id] ?? 0) + n; };
  sum(st.dmgBy, k.dmgBy); sum(st.killsBy, k.killsBy);
  st.kills += k.destroy; st.lost += k.lost ?? 0; st.taken += k.taken ?? 0; st.summons += k.summon; st.effects += k.effect;
  if ((k.biggestTaken ?? 0) > st.biggestTaken) { st.biggestTaken = k.biggestTaken ?? 0; st.biggestTakenBy = k.biggestTakenBy ?? null; }
  st.trapsHit += k.trapsHit ?? 0; st.coins += k.coins ?? 0; st.coinWins += k.coinWins ?? 0; st.overtime += k.overtime ?? 0; st.healed += k.healed ?? 0;
  st.turns += m.turns; st.longest = Math.max(st.longest, m.turns);
  if (win) st.quickestWin = st.quickestWin ? Math.min(st.quickestWin, m.turns) : m.turns;
  const rv = (st.rivals[m.rival] ??= { w: 0, l: 0 });
  if (win) rv.w++; else if (m.result === 'loss') rv.l++;
  // metas do dia
  const add: Record<MissionKind, number> = { play: 1, win: win ? 1 : 0, summon: m.counters.summon, destroy: m.counters.destroy, damage: m.counters.damage, effect: m.counters.effect, trap: m.counters.trap, sacrifice: m.counters.sacrifice, direct: m.counters.direct };
  const missionsDone: MissionDef[] = [];
  for (const ms of s.missions.list) {
    const def = missionDef(ms.id);
    if (!def || ms.claimed) continue;
    const before = ms.progress;
    ms.progress = Math.min(def.goal, ms.progress + add[def.kind]);
    if (before < def.goal && ms.progress >= def.goal) missionsDone.push(def);
  }
  s._last = { ...m, startingCaixa: m.startingCaixa ?? 8000 };
  (s as Save & { _rivals?: string[] })._rivals = allRivals;
  // campanha: vencer a batalha da vez avança uma casa
  let advanced = false, finished = false;
  if (m.campaignStage) { const r = advanceCampaign(s.campaign, m.campaignStage, m.result); s.campaign = r.campaign; advanced = r.advanced; finished = r.finished; }
  const unlocked = grantAchievements(s, now);
  return { save: s, reward, unlocked, missionsDone, advanced, finished };
}

// ───────── conquistas ─────────
type Scratch = Save & { _last?: MatchResult; _rivals?: string[]; _built?: boolean; _styled?: Record<string, boolean> };
const CHECKS: Record<string, (s: Scratch) => boolean> = {
  first_win: (s) => s.stats.wins >= 1,
  wins_5: (s) => s.stats.wins >= 5,
  wins_10: (s) => s.stats.wins >= 10,
  wins_25: (s) => s.stats.wins >= 25,
  streak_3: (s) => s.stats.bestStreak >= 3,
  flawless: (s) => !!s._last && s._last.result === 'win' && s._last.caixa[0] >= (s._last.startingCaixa ?? 8000),
  clutch: (s) => !!s._last && s._last.result === 'win' && s._last.caixa[0] <= 500,
  fast: (s) => !!s._last && s._last.result === 'win' && s._last.turns <= 10,
  big_hit: (s) => s.stats.biggestHit >= 2500,
  fake_news: (s) => (s._last?.counters.redirects ?? 0) > 0,
  louro: (s) => !!s._last?.counters.louro,
  collector: (s) => distinctOwned(s) >= CARDS.length,
  packs_10: (s) => s.stats.packs >= 10,
  recycler: (s) => s.stats.recycled >= 10,
  rivals_all: (s) => (s._rivals?.length ?? 0) > 0 && s._rivals!.every((r) => (s.stats.rivals[r]?.w ?? 0) > 0),
  deck_builder: (s) => !!s._built,
  stylist: (s) => !!s._styled?.logo && !!s._styled?.back,
};
/** Confere as conquistas, paga os bônus das novas e limpa as anotações temporárias. Altera o save recebido (já é uma cópia). */
function grantAchievements(s: Scratch, now: number): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (const a of META.achievements) {
    if (s.achievements[a.id] !== undefined || !CHECKS[a.id]?.(s)) continue;
    s.achievements[a.id] = now; s.patrimonio += a.reward; s.stats.earned += a.reward; out.push(a);
  }
  delete s._last; delete s._rivals; delete s._built;
  // "_styled" precisa sobreviver entre duas trocas (logo e verso); some quando a conquista sai
  if (s.achievements.stylist !== undefined) delete s._styled;
  return out;
}

// ───────── leitura para as telas ─────────
export function favoriteCard(s: Save): string | null {
  const top = Object.entries(s.stats.plays).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}
export const winRate = (s: Save): number => (s.stats.games ? Math.round((s.stats.wins / s.stats.games) * 100) : 0);
