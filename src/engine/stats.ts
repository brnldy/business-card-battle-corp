// Consultas ao estado e cálculo de ATQ/DEF efetivos.
// Os bônus contínuos (auras) não ficam gravados nas cartas: são recalculados a partir da mesa,
// então entram e saem sozinhos quando a carta que os causa entra ou sai.
import { CARDS_BY_ID, type CardAbility, type CardDef } from './cards.ts';
import type { FieldCreature, FieldEffect, GameState, PlayerId } from './types.ts';

export function cardDef(cardId: string): CardDef {
  const def = CARDS_BY_ID.get(cardId);
  if (!def) throw new Error(`Carta desconhecida: ${cardId}`);
  return def;
}

export function other(p: PlayerId): PlayerId {
  return p === 0 ? 1 : 0;
}

export interface CreatureLoc {
  c: FieldCreature;
  side: PlayerId;
  zone: number;
}

export function creaturesOf(s: GameState, side: PlayerId): CreatureLoc[] {
  const out: CreatureLoc[] = [];
  s.players[side].creatures.forEach((c, zone) => {
    if (c) out.push({ c, side, zone });
  });
  return out;
}

export function allCreatures(s: GameState): CreatureLoc[] {
  return [...creaturesOf(s, s.active), ...creaturesOf(s, other(s.active))];
}

export function findCreature(s: GameState, uid: string): CreatureLoc | null {
  for (const side of [0, 1] as const) {
    const zone = s.players[side].creatures.findIndex((c) => c?.uid === uid);
    if (zone >= 0) return { c: s.players[side].creatures[zone]!, side, zone };
  }
  return null;
}

export function faceUpEffects(s: GameState): { e: FieldEffect; side: PlayerId }[] {
  const out: { e: FieldEffect; side: PlayerId }[] = [];
  for (const side of [0, 1] as const) {
    for (const e of s.players[side].effects) if (e && !e.faceDown) out.push({ e, side });
  }
  return out;
}

/** A carta está na mesa (criatura ou efeito virado para cima), em qualquer lado? */
export function cardOnField(s: GameState, cardId: string): boolean {
  return (
    allCreatures(s).some(({ c }) => c.cardId === cardId) || faceUpEffects(s).some(({ e }) => e.cardId === cardId)
  );
}

export function abilities(cardId: string): CardAbility[] {
  return cardDef(cardId).abilities;
}

export function findAbility(cardId: string, pred: (a: CardAbility) => boolean): CardAbility | undefined {
  return abilities(cardId).find(pred);
}

/**
 * Imunidade (GDD §10): protege contra efeitos PREJUDICIAIS de cartas do elemento citado
 * (ou de uma carta específica, "card:ID"). Bônus continuam valendo. Combate não é afetado.
 */
export function isImmune(target: CardDef, source: CardDef): boolean {
  const imm = target.immunities ?? [];
  // Tati: "kind:effect" = imune a qualquer carta de efeito (efeitos e armadilhas).
  const isEffectCard = source.kind === 'effect_instant' || source.kind === 'effect_trap';
  return imm.includes(source.element) || imm.includes(`card:${source.id}`) || (isEffectCard && imm.includes('kind:effect'));
}

/** Alguma carta na mesa desliga as habilidades desta? (Gustavo: "Chega, Bruno!") */
export function suppressed(s: GameState, cardId: string): boolean {
  return allCreatures(s).some(({ c }) => cardDef(c.cardId).abilities.some((a) => a.suppressCard === cardId));
}

interface Aura {
  scope: 'self' | 'all_creatures' | 'card_named' | 'own_creatures';
  department?: string;
  cardId?: string;
  exceptImmuneTo?: string;
  /** a carta citada não sofre a aura (18 Horas: Gustavo) */
  exceptCardId?: string;
  excludeSelf?: boolean;
  /** Os Mascotes: o valor é multiplicado pelas rodadas na mesa */
  perStack?: boolean;
  atk?: number;
  def?: number;
}

interface Condition {
  cardOnField?: string;
  cardNotOnField?: string;
  /** a carta citada precisa estar na mesa do MESMO lado da fonte (ex.: Filipe + Nath) */
  cardOnOwnField?: string;
  selfMode?: 'ATK' | 'DEF';
}

function conditionMet(s: GameState, cond: Condition | undefined, source: FieldCreature | null, sourceSide: PlayerId | null = null): boolean {
  if (!cond) return true;
  if (cond.cardOnField && !cardOnField(s, cond.cardOnField)) return false;
  if (cond.cardNotOnField && cardOnField(s, cond.cardNotOnField)) return false;
  if (cond.cardOnOwnField && (sourceSide === null || !creaturesOf(s, sourceSide).some(({ c }) => c.cardId === cond.cardOnOwnField))) return false;
  if (cond.selfMode && source?.mode !== cond.selfMode) return false;
  return true;
}

function auraHits(aura: Aura, sourceUid: string, sourceSide: PlayerId, target: CreatureLoc): boolean {
  const tDef = cardDef(target.c.cardId);
  switch (aura.scope) {
    case 'self':
      return target.c.uid === sourceUid;
    case 'card_named':
      return target.c.cardId === aura.cardId;
    case 'own_creatures':
      return target.side === sourceSide && !(aura.excludeSelf && target.c.uid === sourceUid);
    case 'all_creatures':
      if (aura.excludeSelf && target.c.uid === sourceUid) return false;
      if (aura.exceptCardId && target.c.cardId === aura.exceptCardId) return false;
      if (aura.department && tDef.department !== aura.department) return false;
      if (aura.exceptImmuneTo && (tDef.immunities ?? []).includes(aura.exceptImmuneTo)) return false;
      return true;
  }
}

/** Contexto de combate: alguns ajustes só valem durante um ataque específico. */
export interface CombatCtx {
  attackerUid: string;
  defenderUid: string | null;
  secondAttack: boolean;
}

export interface Stats {
  atk: number;
  def: number;
}

export function stats(s: GameState, uid: string, ctx?: CombatCtx): Stats {
  const loc = findCreature(s, uid);
  if (!loc) throw new Error(`Criatura não está na mesa: ${uid}`);
  const tDef = cardDef(loc.c.cardId);
  let atk = tDef.atk ?? 0;
  let def = tDef.def ?? 0;

  const applyAura = (aura: Aura, sourceDef: CardDef, stacks = 1) => {
    const immune = isImmune(tDef, sourceDef);
    const k = aura.perStack ? stacks : 1;
    const a = (aura.atk ?? 0) * k;
    const d = (aura.def ?? 0) * k;
    if (!(immune && a < 0)) atk += a;
    if (!(immune && d < 0)) def += d;
  };

  // Auras de criaturas na mesa.
  for (const src of allCreatures(s)) {
    const sDef = cardDef(src.c.cardId);
    for (const ab of sDef.abilities) {
      if (ab.trigger !== 'continuous' || !ab.aura) continue;
      const aura = ab.aura as Aura;
      if (!conditionMet(s, ab.condition as Condition | undefined, src.c, src.side)) continue;
      if (auraHits(aura, src.c.uid, src.side, loc)) applyAura(aura, sDef, src.c.stacks ?? 0);
    }
  }
  // Auras de efeitos virados para cima (ex.: Ar Condicionado).
  for (const { e, side } of faceUpEffects(s)) {
    const sDef = cardDef(e.cardId);
    for (const ab of sDef.abilities) {
      if (ab.trigger !== 'continuous' || !ab.aura) continue;
      const aura = ab.aura as Aura;
      if (!conditionMet(s, ab.condition as Condition | undefined, null, side)) continue;
      if (auraHits(aura, e.uid, side, loc)) applyAura(aura, sDef);
    }
  }

  // Bolsonaro Jimin ("Maldito"): cresce com cada dano que o dono sofreu.
  const grow = tDef.abilities.find((a) => a.growsOnOwnerDamage)?.growsOnOwnerDamage as { atk: number; def: number } | undefined;
  if (grow) {
    const n = s.players[loc.c.owner].maldito?.[loc.c.uid] ?? 0;
    atk += grow.atk * n;
    def += grow.def * n;
  }

  // Modificadores presos na criatura.
  let mulAtk = 1;
  let mulDef = 1;
  for (const m of loc.c.mods) {
    atk += m.atk;
    def += m.def;
    mulAtk *= m.mulAtk ?? 1;
    mulDef *= m.mulDef ?? 1;
  }

  // Ajustes que só valem dentro de um combate.
  if (ctx && ctx.attackerUid === uid) {
    if (ctx.defenderUid) {
      const defender = findCreature(s, ctx.defenderUid);
      if (defender) {
        const dDef = cardDef(defender.c.cardId);
        for (const ab of dDef.abilities) {
          // Duda: "toda carta da Criação que a atacar perde -$250 de ATQ".
          if (ab.trigger !== 'on_attacked') continue;
          const cond = ab.condition as { attackerDepartment?: string } | undefined;
          if (cond?.attackerDepartment && cond.attackerDepartment !== tDef.department) continue;
          const eff = (ab.effect ?? {}) as { attackerAtk?: number };
          if (eff.attackerAtk && !(isImmune(tDef, dDef) && eff.attackerAtk < 0)) atk += eff.attackerAtk;
        }
      }
    }
    if (ctx.secondAttack) {
      const extra = findAbility(loc.c.cardId, (a) => typeof a.extraAttackAtkMultiplier === 'number');
      if (extra) mulAtk *= extra.extraAttackAtkMultiplier as number;
    }
  }

  // Gustavo ("Já liberei."): +$250 contra cartas do Atendimento, dentro do combate.
  if (ctx && (ctx.attackerUid === uid || ctx.defenderUid === uid)) {
    const foeUid = ctx.attackerUid === uid ? ctx.defenderUid : ctx.attackerUid;
    const foe = foeUid ? findCreature(s, foeUid) : null;
    for (const ab of tDef.abilities) {
      const b = ab.combatBonusVsDepartment as { department: string; atk: number; def: number } | undefined;
      if (b && foe && cardDef(foe.c.cardId).department === b.department) { atk += b.atk; def += b.def; }
    }
  }

  let out = { atk: Math.max(0, Math.round(atk * mulAtk)), def: Math.max(0, Math.round(def * mulDef)) };
  // 18 Horas ("Quando o relógio bate às seis..."): ATQ e DEF trocam de lugar (menos no Gustavo e em quem é imune).
  // Duas 18 Horas na mesa não destrocam: a troca vale uma vez só.
  const swapped = faceUpEffects(s).some(({ e }) => {
    const eDef = cardDef(e.cardId);
    const swap = eDef.abilities.find((a) => a.swapAtkDef)?.swapAtkDef as { exceptCardId?: string } | undefined;
    return !!swap && swap.exceptCardId !== loc.c.cardId && !isImmune(tDef, eDef);
  });
  if (swapped) out = { atk: out.def, def: out.atk };
  return out;
}

/** Quantos ataques por turno a criatura tem (Nath: 2). */
export function attacksAllowed(cardId: string): number {
  const extra = findAbility(cardId, (a) => typeof a.extraAttacks === 'number');
  return 1 + ((extra?.extraAttacks as number | undefined) ?? 0);
}

export function canAttackNow(s: GameState, loc: CreatureLoc): boolean {
  const owner = s.players[loc.side];
  if (s.peaceUntilTurn !== undefined && s.turn <= s.peaceUntilTurn) return false; // Happy Oro
  if (owner.waitUntilTurn !== undefined && owner.turnsStarted <= owner.waitUntilTurn) return false; // Fila das Marmitas
  return (
    loc.c.mode === 'ATK' &&
    loc.c.attacksThisTurn < attacksAllowed(loc.c.cardId) &&
    s.players[loc.side].turnsStarted > loc.c.lockedUntilOwnerTurn
  );
}
