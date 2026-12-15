// Tipos e carregamento dos dados das cartas (data/cards.json).
// Sem dependência do Phaser: o motor de regras e os testes usam o mesmo arquivo.
import cardsData from '../../data/cards.json' with { type: 'json' };

export type CardKind = 'creature' | 'entity' | 'effect_instant' | 'effect_trap';

export interface CardAbility {
  name: string;
  trigger: string;
  [key: string]: unknown;
}

export interface CardDef {
  id: string;
  name: string;
  kind: CardKind;
  element: string;
  department: string;
  cost?: number;
  atk?: number;
  def?: number;
  durationTurns?: number;
  immunities?: string[];
  rarity?: 'common' | 'rare' | 'legendary' | null;
  /** Carta única: só 1 cópia por deck (Sorteio, Anderson). */
  unique?: boolean;
  abilities: CardAbility[];
  art: string;
}

export const CARDS: readonly CardDef[] = (cardsData as { cards: CardDef[] }).cards;

export const CARDS_BY_ID: ReadonlyMap<string, CardDef> = new Map(CARDS.map((c) => [c.id, c]));

export function isCreature(card: CardDef): boolean {
  return card.kind === 'creature' || card.kind === 'entity';
}

/** Quantas cópias desta carta cabem num deck: 1 se for única, senão o limite da regra. */
export const copyLimit = (cardId: string, max: number): number => (CARDS_BY_ID.get(cardId)?.unique ? 1 : max);
