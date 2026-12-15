// Motor de regras do Business Card Battle Corp (GDD v0.2).
//
// Uso: legalActions(estado) lista o que o jogador da vez pode fazer;
//      applyAction(estado, ação) devolve um NOVO estado + a lista de eventos para animar.
// O estado recebido nunca é alterado. Nada aqui depende do Phaser.
import { RULES } from './rules.ts';
import type { CardAbility } from './cards.ts';
import { flipCoin, random, shuffle } from './rng.ts';
import {
  allCreatures,
  canAttackNow,
  cardDef,
  cardOnField,
  creaturesOf,
  findAbility,
  findCreature,
  isImmune,
  other,
  stats,
  suppressed,
  type CombatCtx,
  type CreatureLoc,
} from './stats.ts';
import type {
  Action,
  ApplyResult,
  CardRef,
  FieldCreature,
  FieldEffect,
  GameEvent,
  GameState,
  Mode,
  PlayerId,
  PlayerState,
} from './types.ts';

export class IllegalActionError extends Error {}

// ───────────────────────── Ações válidas ─────────────────────────

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)];
}

function freeZones(arr: unknown[]): number {
  return arr.filter((x) => x === null).length;
}

/** Alvos possíveis de uma habilidade "ao ser invocada" com escolha. */
function summonTargets(
  s: GameState,
  ab: CardAbility,
  side: PlayerId,
  sourceCardId: string,
  excluded: Set<string>,
): string[] {
  const choose = ab.choose as { scope: string; department?: string; ignoreImmunity?: boolean } | undefined;
  if (!choose) return [];
  const sourceDef = cardDef(sourceCardId);
  const pool =
    choose.scope === 'opponent_creature' ? creaturesOf(s, other(side)) : choose.scope === 'any_creature' ? allCreatures(s) : [];
  return pool
    .filter(({ c }) => !excluded.has(c.uid))
    .filter(({ c }) => !choose.department || cardDef(c.cardId).department === choose.department)
    .filter(({ c }) => choose.ignoreImmunity || !isImmune(cardDef(c.cardId), sourceDef)) // efeitos de escolha são prejudiciais (o Mendigo ignora imunidade)
    .map(({ c }) => c.uid);
}

/** Fila das Marmitas: o jogador está esperando a vez (não invoca nem ataca)? */
function waiting(p: PlayerState): boolean {
  return p.waitUntilTurn !== undefined && p.turnsStarted <= p.waitUntilTurn;
}

/** Férias: a carta da mão ainda está de férias? */
function onVacation(p: PlayerState, uid: string): boolean {
  const until = p.vacation?.[uid];
  return until !== undefined && p.turnsStarted <= until;
}

/** Freela: as criaturas do Morto que podem voltar (ATQ impresso até o limite), uma por carta diferente. */
function reviveOptions(p: PlayerState, rule: { maxAtk: number }): CardRef[] {
  const seen = new Set<string>();
  return p.dead.filter((ref) => {
    const d = cardDef(ref.cardId);
    if ((d.kind !== 'creature' && d.kind !== 'entity') || (d.atk ?? 0) > rule.maxAtk || seen.has(ref.cardId)) return false;
    seen.add(ref.cardId); return true;
  });
}
/** Freela sem escolha (jogada antiga ou sem `revive`): a mais forte com ATQ impresso até o limite. */
function reviveCandidate(p: PlayerState, rule: { maxAtk: number }): CardRef | null {
  let best: CardRef | null = null;
  let bestScore = -1;
  for (const ref of p.dead) {
    const d = cardDef(ref.cardId);
    if (d.kind !== 'creature' && d.kind !== 'entity') continue;
    if ((d.atk ?? 0) > rule.maxAtk) continue;
    const score = (d.atk ?? 0) + (d.def ?? 0);
    if (score > bestScore) { bestScore = score; best = ref; }
  }
  return best;
}

export function legalActions(s: GameState): Action[] {
  if (s.phase === 'over') return [];
  const me = s.players[s.active];
  const out: Action[] = [];
  const handFull = me.pendingDraw;

  if (s.phase === 'main') {
    const mine = creaturesOf(s, s.active);

    // Invocação (1 por turno, custo pago com sacrifício). Fila das Marmitas: quem está na fila não invoca.
    if (me.summonsThisTurn < RULES.SUMMONS_PER_TURN && !waiting(me)) {
      const seen = new Set<string>();
      for (const card of me.hand) {
        const def = cardDef(card.cardId);
        if (def.kind !== 'creature' && def.kind !== 'entity') continue;
        if (onVacation(me, card.uid)) continue; // Férias: a carta ainda não pode voltar
        if (seen.has(card.cardId)) continue; // cópias iguais geram as mesmas opções
        seen.add(card.cardId);
        const cost = def.cost ?? 0;
        for (const sac of combinations(mine.map((m) => m.c.uid), cost)) {
          if (freeZones(me.creatures) + sac.length < 1) continue;
          const onSummon = def.abilities.find((a) => a.trigger === 'on_summon' && a.choose);
          let targets: (string | null)[] = [null];
          if (onSummon) {
            const t = summonTargets(s, onSummon, s.active, card.cardId, new Set(sac));
            targets = onSummon.optional || t.length === 0 ? [null, ...t] : t;
          }
          // Matte: efeito opcional sem alvo, então a invocação sai com e sem o efeito.
          const optional = def.abilities.some((a) => a.trigger === 'on_summon' && a.optional && !a.choose);
          for (const mode of ['ATK', 'DEF'] as Mode[]) {
            for (const target of targets) {
              if (!optional) out.push({ type: 'summon', uid: card.uid, mode, sacrifices: [...sac].sort(), target });
              else for (const fx of [true, false]) out.push({ type: 'summon', uid: card.uid, mode, sacrifices: [...sac].sort(), target, fx });
            }
          }
        }
      }
    }

    // Efeitos instantâneos e armadilhas.
    const seenFx = new Set<string>();
    for (const card of me.hand) {
      const def = cardDef(card.cardId);
      if (seenFx.has(card.cardId)) continue;
      if (def.kind === 'effect_trap') {
        seenFx.add(card.cardId);
        if (freeZones(me.effects) > 0) out.push({ type: 'setTrap', uid: card.uid });
        continue;
      }
      if (def.kind !== 'effect_instant') continue;
      seenFx.add(card.cardId);
      if (!(def.durationTurns && freeZones(me.effects) === 0)) effectPlays(s, card, out);
      // Guardar virado para baixo: vai para a mesa sem efeito e pode ser usado a partir do próximo turno.
      if (freeZones(me.effects) > 0) out.push({ type: 'setEffect', uid: card.uid });
    }
    // Efeitos guardados virados para baixo na mesa (do turno anterior em diante).
    const seenSet = new Set<string>();
    for (const e of me.effects) {
      if (!e || !e.faceDown || e.setTurn >= s.turn || seenSet.has(e.cardId) || cardDef(e.cardId).kind !== 'effect_instant') continue;
      seenSet.add(e.cardId);
      effectPlays(s, e, out);
    }

    // Troca de modo: 1 vez por turno, não no turno em que entrou.
    for (const { c } of mine) {
      if (c.enteredTurn !== s.turn && c.modeChangedTurn !== s.turn) out.push({ type: 'changeMode', uid: c.uid });
    }

    // Quem começa não ataca no primeiro turno.
    if (!handFull && s.turn > 1) out.push({ type: 'enterBattle' });
  }

  if (s.phase === 'battle') {
    const opp = creaturesOf(s, other(s.active));
    for (const loc of creaturesOf(s, s.active)) {
      if (!canAttackNow(s, loc)) continue;
      if (opp.length === 0) out.push({ type: 'attack', uid: loc.c.uid, target: null });
      for (const o of opp) out.push({ type: 'attack', uid: loc.c.uid, target: o.c.uid });
    }
  }

  if (handFull) {
    const seen = new Set<string>();
    for (const card of me.hand) {
      if (seen.has(card.cardId)) continue;
      seen.add(card.cardId);
      out.push({ type: 'discard', uid: card.uid });
    }
  } else {
    out.push({ type: 'endTurn' });
  }
  return out;
}

/** Forma canônica de uma ação, para comparar sem depender da ordem dos campos. */
/** As jogadas possíveis de um efeito instantâneo (da mão ou guardado virado na mesa): alvos, custos ou a carta do Morto. */
function effectPlays(s: GameState, card: CardRef, out: Action[]): void {
  const me = s.players[s.active];
  const mine = creaturesOf(s, s.active);
  const def = cardDef(card.cardId);
  const ab = def.abilities.find((a) => a.trigger === 'on_play');
  const playCost = ab?.playCost as { sendOwnCreaturesToDead?: number } | undefined;
  const choose = ab?.choose as { scope: string; department?: string } | undefined;
  const eff = (ab?.effect ?? {}) as Record<string, unknown>;
  if (eff.reviveFromDead) { // Freela: o jogador escolhe qual carta do Morto volta
    if (freeZones(me.creatures) > 0) for (const ref of reviveOptions(me, eff.reviveFromDead as { maxAtk: number })) out.push({ type: 'playEffect', uid: card.uid, revive: ref.uid });
    return;
  }
  if (playCost?.sendOwnCreaturesToDead) {
    for (const costs of combinations(mine.map((m) => m.c.uid), playCost.sendOwnCreaturesToDead)) {
      out.push({ type: 'playEffect', uid: card.uid, costs: [...costs].sort() });
    }
  } else if (choose) {
    // Alvo: qualquer criatura (Café, PIT) ou só as do rival (Férias). Quem é imune não pode ser alvo de efeito que prejudica.
    const atk = (eff.atk as number | undefined) ?? 0;
    const dfn = (eff.def as number | undefined) ?? 0;
    const harmful = !!eff.vacation || atk < 0 || (dfn < 0 && atk <= 0);
    const pool = choose.scope === 'opponent_creature' ? creaturesOf(s, other(s.active)) : allCreatures(s);
    const targets = pool
      .filter(({ c }) => !choose.department || cardDef(c.cardId).department === choose.department)
      .filter(({ c }) => !harmful || !isImmune(cardDef(c.cardId), def))
      .map(({ c }) => c.uid);
    if (ab?.optional) out.push({ type: 'playEffect', uid: card.uid, target: null });
    for (const t of targets) out.push({ type: 'playEffect', uid: card.uid, target: t });
  } else {
    out.push({ type: 'playEffect', uid: card.uid });
  }
}

function actionKey(s: GameState, a: Action): string {
  // Cópias da mesma carta na mão são equivalentes: compara pelo cardId.
  const handCardId = (uid: string) => s.players[s.active].hand.find((c) => c.uid === uid)?.cardId ?? uid;
  switch (a.type) {
    case 'summon':
      return `summon|${handCardId(a.uid)}|${a.mode}|${[...a.sacrifices].sort().join(',')}|${a.target ?? ''}|${a.fx === false ? 'nofx' : ''}`;
    case 'playEffect':
      return `play|${handCardId(a.uid)}|${a.target ?? ''}|${[...(a.costs ?? [])].sort().join(',')}|${a.revive ? s.players[s.active].dead.find((c) => c.uid === a.revive)?.cardId ?? a.revive : ''}`;
    case 'setTrap':
      return `trap|${handCardId(a.uid)}`;
    case 'setEffect':
      return `seteff|${handCardId(a.uid)}`;
    case 'discard':
      return `discard|${handCardId(a.uid)}`;
    case 'changeMode':
      return `mode|${a.uid}`;
    case 'attack':
      return `attack|${a.uid}|${a.target ?? ''}`;
    default:
      return a.type;
  }
}

export function isLegal(s: GameState, a: Action): boolean {
  if (a.type === 'summon' || a.type === 'setTrap' || a.type === 'setEffect' || a.type === 'discard') {
    if (!s.players[s.active].hand.some((c) => c.uid === a.uid)) return false;
  }
  if (a.type === 'playEffect') {
    const p = s.players[s.active];
    if (!p.hand.some((c) => c.uid === a.uid) && !p.effects.some((e) => e?.uid === a.uid && e.faceDown)) return false;
  }
  if (a.type === 'summon' && onVacation(s.players[s.active], a.uid)) return false;
  const key = actionKey(s, a);
  return legalActions(s).some((l) => actionKey(s, l) === key);
}

// ───────────────────────── Aplicar ação ─────────────────────────

export function applyAction(state: GameState, action: Action): ApplyResult {
  if (!isLegal(state, action)) throw new IllegalActionError(`Ação inválida: ${JSON.stringify(action)}`);
  const s = structuredClone(state);
  const ev: GameEvent[] = [];
  const me = s.active;

  switch (action.type) {
    case 'summon':
      doSummon(s, ev, action.uid, action.mode, action.sacrifices, action.target ?? null, action.fx !== false);
      break;
    case 'playEffect':
      doPlayEffect(s, ev, action.uid, action.target ?? null, action.costs ?? [], action.revive);
      break;
    case 'setTrap':
    case 'setEffect': {
      const p = s.players[me];
      const card = takeFromHand(p, action.uid);
      const zone = p.effects.indexOf(null);
      p.effects[zone] = { ...card, faceDown: true, turnsLeft: null, setTurn: s.turn };
      ev.push({ type: 'trapSet', player: me, uid: card.uid, zone });
      break;
    }
    case 'changeMode': {
      const loc = findCreature(s, action.uid)!;
      loc.c.mode = loc.c.mode === 'ATK' ? 'DEF' : 'ATK';
      loc.c.modeChangedTurn = s.turn;
      ev.push({ type: 'modeChange', uid: loc.c.uid, mode: loc.c.mode });
      break;
    }
    case 'enterBattle':
      s.phase = 'battle';
      ev.push({ type: 'phase', phase: 'battle' });
      break;
    case 'attack':
      doAttack(s, ev, action.uid, action.target);
      break;
    case 'discard': {
      const p = s.players[me];
      const card = takeFromHand(p, action.uid);
      p.dead.push(card);
      ev.push({ type: 'discard', player: me, uid: card.uid, cardId: card.cardId });
      break;
    }
    case 'endTurn':
      endTurn(s, ev);
      break;
  }

  resolvePendingDraw(s, ev);
  return { state: s, events: ev };
}

// ───────────────────────── Turnos ─────────────────────────

/** Começo do turno do jogador ativo: frio, compra. Exportado para setup.ts. */
export function startTurn(s: GameState, ev: GameEvent[]): void {
  const p = s.players[s.active];
  p.turnsStarted++;
  p.summonsThisTurn = 0;
  s.phase = 'main';
  for (const { c } of creaturesOf(s, s.active)) {
    c.attacksThisTurn = 0;
    // Os Mascotes: mais uma rodada na mesa, mais irritação na Criação.
    if (cardDef(c.cardId).abilities.some((a) => a.stackEachOwnerTurn)) c.stacks = (c.stacks ?? 0) + 1;
  }
  ev.push({ type: 'turnStart', player: p.id, turn: s.turn });

  // Caio: frio acumulado.
  const counters = Object.values(p.frio).reduce((a, b) => a + b, 0);
  if (counters > 0) {
    ev.push({ type: 'frio', player: p.id, counters });
    damage(s, ev, p.id, 100 * counters, 'BCB-002');
    if (s.winner !== null) return;
  }

  // Fim do expediente: hora extra custa CAIXA a cada turno.
  if (s.turn >= RULES.OVERTIME_FROM_TURN) {
    ev.push({ type: 'overtime', player: p.id, amount: RULES.OVERTIME_DAMAGE, first: s.turn === RULES.OVERTIME_FROM_TURN });
    damage(s, ev, p.id, RULES.OVERTIME_DAMAGE, 'overtime');
    if (s.winner !== null) return;
  }

  if (RULES.FIRST_PLAYER_SKIPS_DRAW && s.turn === 1 && s.active === s.firstPlayer) {
    ev.push({ type: 'drawSkipped', player: p.id, reason: 'first_turn' });
  } else if (p.hand.length >= RULES.HAND_LIMIT) {
    p.pendingDraw = true;
    ev.push({ type: 'drawSkipped', player: p.id, reason: 'hand_limit' });
  } else {
    draw(s, ev, p.id);
  }
}

function endTurn(s: GameState, ev: GameEvent[]): void {
  const me = s.players[s.active];
  // Gri ("Tosse perpétua"): no fim de cada turno, o dono recupera.
  for (const loc of allCreatures(s)) {
    const ab = cardDef(loc.c.cardId).abilities.find((a) => typeof a.healOwnerEndOfTurn === 'number');
    if (ab) heal(s, ev, loc.side, ab.healOwnerEndOfTurn as number, loc.c.cardId);
  }
  // Kemp ("E aí, pessoal?"): dura uma rodada e vai embora sozinho.
  for (const loc of allCreatures(s)) {
    if (loc.c.expiresAtTurn !== undefined && loc.c.expiresAtTurn <= s.turn) {
      ev.push({ type: 'leave', uid: loc.c.uid, cardId: loc.c.cardId, source: loc.c.cardId });
      leaveField(s, ev, loc.c.uid, 'discarded');
    }
  }
  // Modificadores "até o fim do turno" acabam.
  for (const { c } of allCreatures(s)) c.mods = c.mods.filter((m) => m.until !== 'end_of_turn');
  // Efeitos com duração contam os turnos do dono.
  me.effects.forEach((e, i) => {
    if (!e || e.faceDown || e.turnsLeft === null) return;
    e.turnsLeft--;
    if (e.turnsLeft <= 0) {
      me.effects[i] = null;
      s.players[e.owner].dead.push(toRef(e));
      ev.push({ type: 'effectExpired', uid: e.uid, cardId: e.cardId });
    }
  });

  s.active = other(s.active);
  s.turn++;
  if (s.turn > RULES.MAX_TURNS) {
    const [a, b] = s.players;
    finish(s, ev, a.caixa === b.caixa ? 'draw' : a.caixa > b.caixa ? 0 : 1, 'turn_limit');
    return;
  }
  startTurn(s, ev);
}

function draw(s: GameState, ev: GameEvent[], player: PlayerId): void {
  const p = s.players[player];
  const card = p.deck.shift();
  if (!card) {
    ev.push({ type: 'drawSkipped', player, reason: 'deck_empty' });
    return;
  }
  p.hand.push(card);
  ev.push({ type: 'draw', player, uid: card.uid, cardId: card.cardId });
}

/** Mão estava no limite: assim que abrir espaço, a compra do turno acontece. */
function resolvePendingDraw(s: GameState, ev: GameEvent[]): void {
  const p = s.players[s.active];
  if (s.phase !== 'over' && p.pendingDraw && p.hand.length < RULES.HAND_LIMIT) {
    p.pendingDraw = false;
    draw(s, ev, p.id);
  }
}

// ───────────────────────── CAIXA e fim de jogo ─────────────────────────

function finish(s: GameState, ev: GameEvent[], winner: PlayerId | 'draw', reason: 'caixa' | 'turn_limit'): void {
  // Dani ("Rindo de nervoso"): na mesa de quem vence, o CAIXA final ganha um extra.
  if (winner !== 'draw') {
    const dani = creaturesOf(s, winner)
      .map((l) => cardDef(l.c.cardId).abilities.find((a) => a.trigger === 'on_victory'))
      .find(Boolean);
    const pct = (dani?.effect as { healOwnerPercent?: number } | undefined)?.healOwnerPercent;
    if (dani && pct) heal(s, ev, winner, Math.round((s.players[winner].caixa * pct) / 100), 'BCB-036');
  }
  s.winner = winner;
  s.endReason = reason;
  s.phase = 'over';
  ev.push({ type: 'gameOver', winner, reason });
}

function damage(s: GameState, ev: GameEvent[], player: PlayerId, amount: number, source: string | null): void {
  if (amount <= 0 || s.phase === 'over') return;
  const p = s.players[player];
  p.caixa = Math.max(0, p.caixa - amount);
  ev.push({ type: 'damage', player, amount, source, caixa: p.caixa });
  // Bolsonaro Jimin ("Maldito"): toda vez que o dono sofre dano, cresce, esteja no deck, na mão ou na mesa.
  const cursed = [...p.deck, ...p.hand, ...creaturesOf(s, player).map((l) => l.c)].filter((c) =>
    cardDef(c.cardId).abilities.some((a) => a.growsOnOwnerDamage),
  );
  if (cursed.length) {
    p.maldito = { ...(p.maldito ?? {}) };
    for (const c of cursed) p.maldito[c.uid] = (p.maldito[c.uid] ?? 0) + 1;
  }
  if (p.caixa <= 0) finish(s, ev, other(player), 'caixa');
}

function heal(s: GameState, ev: GameEvent[], player: PlayerId, amount: number, source: string): void {
  if (amount <= 0 || s.phase === 'over') return;
  const p = s.players[player];
  p.caixa += amount;
  ev.push({ type: 'heal', player, amount, source, caixa: p.caixa });
}

// ───────────────────────── Movimento de cartas ─────────────────────────

function toRef(c: CardRef): CardRef {
  return { uid: c.uid, cardId: c.cardId, owner: c.owner };
}

function takeFromHand(p: PlayerState, uid: string): CardRef {
  const i = p.hand.findIndex((c) => c.uid === uid);
  return p.hand.splice(i, 1)[0];
}

type LeaveReason = 'destroyed' | 'sacrificed' | 'bounced' | 'discarded';

/** Tira uma criatura da mesa e manda para o lugar certo (Morto, deck ou mão). `combat`: destruída num ataque. */
function leaveField(s: GameState, ev: GameEvent[], uid: string, reason: LeaveReason, combat = false): void {
  const loc = findCreature(s, uid);
  if (!loc) return;
  s.players[loc.side].creatures[loc.zone] = null;
  const ref = toRef(loc.c);
  const owner = s.players[ref.owner];

  // Caio: os marcadores de frio somem quando ele sai.
  for (const p of s.players) delete p.frio[uid];

  // Mendigo por cima: a carta de baixo e o Mendigo vão juntos para o Morto, seja qual for o motivo (não se desfaz).
  if (loc.c.coveredBy) {
    const under = { ...ref, cardId: loc.c.coveredCardId ?? ref.cardId };
    owner.dead.push(under);
    s.players[loc.c.coveredBy.owner].dead.push(toRef(loc.c.coveredBy));
    if (reason === 'sacrificed') ev.push({ type: 'sacrifice', player: ref.owner, uid, cardId: under.cardId });
    else ev.push({ type: 'destroy', uid, cardId: under.cardId });
    ev.push({ type: 'destroy', uid: loc.c.coveredBy.uid, cardId: loc.c.coveredBy.cardId });
    return;
  }

  if (reason === 'discarded') {
    owner.dead.push(ref);
    ev.push({ type: 'destroy', uid, cardId: ref.cardId });
    return;
  }

  if (reason === 'bounced') {
    if (owner.hand.length < RULES.HAND_LIMIT) {
      owner.hand.push(ref);
      ev.push({ type: 'toHand', uid, cardId: ref.cardId });
    } else {
      owner.dead.push(ref);
      ev.push({ type: 'destroy', uid, cardId: ref.cardId });
    }
    return;
  }

  if (reason === 'destroyed') {
    // Chat GPT: "Estou na nuvem, otário." Destruída, volta para o deck.
    const cloud = findAbility(ref.cardId, (a) => a.trigger === 'on_destroyed' && a.replace === 'shuffle_into_owner_deck');
    if (cloud) {
      owner.deck.push(ref);
      shuffle(s, owner.deck);
      ev.push({ type: 'toDeck', uid, cardId: ref.cardId });
      return;
    }
    owner.dead.push(ref);
    ev.push({ type: 'destroy', uid, cardId: ref.cardId });
    // Gustavo ("Férias de novo?"): destruído num ataque, o dono compra 2.
    const holiday = findAbility(ref.cardId, (a) => a.trigger === 'on_destroyed_in_combat');
    const n = (holiday?.effect as { ownerDraws?: number } | undefined)?.ownerDraws ?? 0;
    if (combat && n) for (let i = 0; i < n && owner.hand.length < RULES.HAND_LIMIT; i++) draw(s, ev, ref.owner);
    return;
  }

  owner.dead.push(ref);
  ev.push({ type: 'sacrifice', player: ref.owner, uid, cardId: ref.cardId });
}

// ───────────────────────── Invocação ─────────────────────────

function doSummon(
  s: GameState,
  ev: GameEvent[],
  uid: string,
  mode: Mode,
  sacrifices: string[],
  target: string | null,
  fxOn = true,
): void {
  const side = s.active;
  const p = s.players[side];
  for (const sac of sacrifices) leaveField(s, ev, sac, 'sacrificed');

  const card = takeFromHand(p, uid);
  p.summonsThisTurn++;

  // Mendigo ("Alá, o mendigo!"): pousa por cima da criatura do rival, que vira o Mendigo até sair da mesa.
  const cover = cardDef(card.cardId).abilities.find((a) => a.trigger === 'on_summon' && (a.effect as { coverTarget?: boolean } | undefined)?.coverTarget);
  if (cover && target) {
    const t = findCreature(s, target);
    if (t) {
      for (const pl of s.players) delete pl.frio[target];
      const was = t.c.cardId;
      t.c.coveredCardId = was;
      t.c.cardId = card.cardId;
      t.c.coveredBy = toRef(card);
      t.c.mods = [];
      t.c.flags = {};
      delete t.c.stacks;
      delete t.c.expiresAtTurn;
      ev.push({ type: 'cover', player: side, uid: card.uid, target, cardId: card.cardId, was });
      return;
    }
  }

  const creature = placeCreature(s, ev, side, card, mode, 'hand');

  // Thays ("Carona"): guarda se o gatilho já estava na mesa quando ela entrou.
  const carona = findAbility(card.cardId, (a) => a.on === 'opponent_summons');
  if (carona) {
    const id = (carona.condition as { summonedCardId: string }).summonedCardId;
    creature.flags.caronaBlocked = allCreatures(s).some(({ c }) => c.cardId === id && c.uid !== creature.uid);
  }

  const endAfter = onSummonAbilities(s, ev, side, creature, target, fxOn);
  if (s.phase === 'over') return;

  // Carona: se este card dispara a troca de lado de uma Thays do oponente.
  for (const o of creaturesOf(s, other(side))) {
    const ab = findAbility(o.c.cardId, (a) => a.on === 'opponent_summons');
    if (!ab || o.c.flags.caronaBlocked) continue;
    if ((ab.condition as { summonedCardId: string }).summonedCardId !== card.cardId) continue;
    const free = p.creatures.indexOf(null);
    if (free < 0) continue;
    s.players[o.side].creatures[o.zone] = null;
    p.creatures[free] = o.c;
    ev.push({ type: 'controlChange', uid: o.c.uid, to: side });
  }

  // Matte: o turno de quem invocou acaba na hora.
  if (endAfter) endTurn(s, ev);
}

/** Põe uma carta na primeira casa livre de criaturas (vinda da mão ou do Morto). */
function placeCreature(s: GameState, ev: GameEvent[], side: PlayerId, card: CardRef, mode: Mode, from: 'hand' | 'dead'): FieldCreature {
  const p = s.players[side];
  const zone = p.creatures.indexOf(null);
  const def = cardDef(card.cardId);
  const creature: FieldCreature = {
    ...toRef(card),
    mode,
    enteredTurn: s.turn,
    modeChangedTurn: -1,
    attacksThisTurn: 0,
    lockedUntilOwnerTurn: 0,
    mods: [],
    flags: {},
  };
  // Kemp: sai no fim do turno seguinte (o do rival).
  if (def.abilities.some((a) => a.leavesAfterOpponentTurn)) creature.expiresAtTurn = s.turn + 1;
  // Os Mascotes: começam a irritar já na entrada.
  if (def.abilities.some((a) => a.stackEachOwnerTurn)) creature.stacks = 1;
  p.creatures[zone] = creature;
  ev.push({ type: 'summon', player: side, uid: card.uid, cardId: card.cardId, mode, zone, ...(from === 'dead' ? { from } : {}) });
  return creature;
}

/** Habilidades "ao ser invocada". Devolve true se o turno de quem invocou deve acabar (Matte). */
function onSummonAbilities(s: GameState, ev: GameEvent[], side: PlayerId, creature: FieldCreature, target: string | null, fxOn: boolean): boolean {
  const p = s.players[side];
  const oppSide = other(side);
  const opp = s.players[oppSide];
  let endAfter = false;
  for (const ab of cardDef(creature.cardId).abilities) {
    if (ab.trigger !== 'on_summon') continue;
    if (s.phase === 'over') return false;
    const cond = ab.condition as { cardNotOnField?: string } | undefined;
    if (cond?.cardNotOnField && cardOnField(s, cond.cardNotOnField)) continue; // Jade: com Gustavo na mesa, nada
    const eff = (ab.effect ?? {}) as Record<string, unknown>;
    if (typeof eff.millSelf === 'number') {
      for (let i = 0; i < eff.millSelf && p.deck.length; i++) {
        const milled = p.deck.shift()!;
        p.dead.push(milled);
        ev.push({ type: 'mill', player: side, uid: milled.uid, cardId: milled.cardId });
      }
    }
    // Tênia: compra cartas do topo do próprio deck para a mão. Com a mão no limite, o resto fica no deck.
    if (typeof eff.drawSelf === 'number') {
      for (let i = 0; i < eff.drawSelf && p.deck.length && p.hand.length < RULES.HAND_LIMIT; i++) draw(s, ev, side);
    }
    if (ab.choose && target && !eff.coverTarget) {
      const tLoc = findCreature(s, target);
      if (!tLoc) continue;
      if (eff.cannotAttack && typeof eff.forTargetOwnerTurns === 'number') {
        const until = s.players[tLoc.side].turnsStarted + eff.forTargetOwnerTurns;
        tLoc.c.lockedUntilOwnerTurn = Math.max(tLoc.c.lockedUntilOwnerTurn, until);
        ev.push({ type: 'lock', uid: target, untilOwnerTurn: until, source: creature.cardId });
      }
      if (eff.returnToHand) leaveField(s, ev, target, 'bounced');
    }
    // Matte ("Tá feio isso aí, faz de novo."): mesa e mão do rival para o Morto, o rival compra 5 e o turno acaba.
    if (eff.wipeOpponent && fxOn) {
      ev.push({ type: 'wipe', player: oppSide, source: creature.cardId });
      for (const o of creaturesOf(s, oppSide)) leaveField(s, ev, o.c.uid, 'discarded');
      clearEffects(s, ev, oppSide);
      for (const c of [...opp.hand]) {
        opp.hand.splice(opp.hand.indexOf(c), 1);
        opp.dead.push(c);
        ev.push({ type: 'discard', player: oppSide, uid: c.uid, cardId: c.cardId });
      }
      for (let i = 0; i < ((eff.opponentDraws as number | undefined) ?? 0); i++) draw(s, ev, oppSide);
      if (eff.endTurn) endAfter = true;
    }
    // Gri ("Toque de Midas"): as armadilhas e os efeitos do rival vão para o Morto.
    if (eff.clearOpponentEffects) clearEffects(s, ev, oppSide);
    // Jade ("Já tava na sua pauta"): metade do ATQ direto no CAIXA do rival.
    if (eff.damageOpponentHalfAtk) damage(s, ev, oppSide, Math.floor(stats(s, creature.uid).atk / 2), creature.cardId);
    // Bolsonaro Jimin ("Bolsa de cocô"): dano nos dois CAIXAS (primeiro no rival).
    if (typeof eff.damageBoth === 'number') {
      damage(s, ev, oppSide, eff.damageBoth, creature.cardId);
      damage(s, ev, side, eff.damageBoth, creature.cardId);
    }
    // Anderson: cura e trava a mesa do rival.
    if (typeof eff.healOwner === 'number') heal(s, ev, side, eff.healOwner, creature.cardId);
    if (typeof eff.lockAllOpponentCreatures === 'number') {
      const until = opp.turnsStarted + eff.lockAllOpponentCreatures;
      for (const o of creaturesOf(s, oppSide)) {
        o.c.lockedUntilOwnerTurn = Math.max(o.c.lockedUntilOwnerTurn, until);
        ev.push({ type: 'lock', uid: o.c.uid, untilOwnerTurn: until, source: creature.cardId });
      }
    }
  }
  return endAfter;
}

/** Manda todos os efeitos e armadilhas de um lado da mesa para o Morto. */
function clearEffects(s: GameState, ev: GameEvent[], side: PlayerId): void {
  const p = s.players[side];
  p.effects.forEach((e, i) => {
    if (!e) return;
    p.effects[i] = null;
    s.players[e.owner].dead.push(toRef(e));
    ev.push({ type: 'destroy', uid: e.uid, cardId: e.cardId });
  });
}

// ───────────────────────── Efeitos ─────────────────────────

function doPlayEffect(s: GameState, ev: GameEvent[], uid: string, target: string | null, costs: string[], revive?: string): void {
  const side = s.active;
  const p = s.players[side];
  // da mão ou de um efeito guardado virado na mesa
  const zoneSet = p.effects.findIndex((e) => e?.uid === uid);
  const card = zoneSet >= 0 ? toRef(p.effects[zoneSet]!) : takeFromHand(p, uid);
  if (zoneSet >= 0) p.effects[zoneSet] = null;
  const def = cardDef(card.cardId);
  ev.push({ type: 'effectPlayed', player: side, uid, cardId: card.cardId, target });

  if (def.durationTurns) {
    // Fica na mesa (ex.: Ar Condicionado). A aura é calculada em stats.ts.
    const zone = p.effects.indexOf(null);
    p.effects[zone] = { ...card, faceDown: false, turnsLeft: def.durationTurns, setTurn: s.turn };
    return;
  }

  const ab = def.abilities.find((a) => a.trigger === 'on_play');
  const eff = (ab?.effect ?? {}) as Record<string, unknown>;
  for (const c of costs) leaveField(s, ev, c, 'sacrificed');
  const oppSide = other(side);
  const opp = s.players[oppSide];

  // Cura (Pão com Requeijão; Kit Kat cura mais com o Gustavo na mesa).
  if (typeof eff.healOwner === 'number') {
    const bonus = eff.healIfCardOnField as { cardId: string; amount: number } | undefined;
    heal(s, ev, side, bonus && cardOnField(s, bonus.cardId) ? bonus.amount : eff.healOwner, card.cardId);
  }

  if (target && (typeof eff.atk === 'number' || typeof eff.def === 'number')) {
    const tLoc = findCreature(s, target)!;
    const tDef = cardDef(tLoc.c.cardId);
    const immuneList = (eff.defReductionImmune as string[] | undefined) ?? [];
    let atk = (eff.atk as number | undefined) ?? 0;
    let defMod = (eff.def as number | undefined) ?? 0;
    if (atk < 0 && isImmune(tDef, def)) atk = 0;
    if (defMod < 0 && (immuneList.includes(tLoc.c.cardId) || isImmune(tDef, def))) defMod = 0;
    tLoc.c.mods.push({ atk, def: defMod, until: 'permanent', source: card.cardId });
    ev.push({ type: 'statMod', uid: target, source: card.cardId, atk, def: defMod });
  }

  for (const auto of def.abilities.filter((a) => a.trigger === 'on_play_auto')) {
    // PIT nefasto: a sua melhor carta do Atendimento ganha o bônus.
    const buff = (auto.effect as { buffOwnDepartment?: { department: string; atk: number; def: number } } | undefined)?.buffOwnDepartment;
    if (buff) {
      const best = creaturesOf(s, side)
        .filter(({ c }) => cardDef(c.cardId).department === buff.department)
        .sort((a, b) => stats(s, b.c.uid).atk - stats(s, a.c.uid).atk)[0];
      if (best) {
        best.c.mods.push({ atk: buff.atk, def: buff.def, until: 'permanent', source: card.cardId });
        ev.push({ type: 'statMod', uid: best.c.uid, source: card.cardId, atk: buff.atk, def: buff.def });
      }
    }
  }

  // Férias ("Até!"): a criatura volta para a mão do dono e fica de férias por N turnos dele.
  if (target && typeof eff.vacation === 'number') {
    const tLoc = findCreature(s, target);
    if (tLoc) {
      const group = (def.abilities.find((a) => Array.isArray(a.vacationGroup))?.vacationGroup as string[] | undefined) ?? [];
      const uids = [target];
      // Férias conjuntas: Gustavo, Matte e Thays saem juntos.
      if (group.includes(tLoc.c.cardId)) {
        for (const o of creaturesOf(s, tLoc.side)) {
          if (o.c.uid !== target && group.includes(o.c.cardId) && !isImmune(cardDef(o.c.cardId), def)) uids.push(o.c.uid);
        }
      }
      for (const u of uids) {
        const loc = findCreature(s, u);
        if (!loc) continue;
        const owner = s.players[loc.c.owner];
        leaveField(s, ev, u, 'bounced');
        if (owner.hand.some((c) => c.uid === u)) {
          const until = owner.turnsStarted + eff.vacation;
          owner.vacation = { ...(owner.vacation ?? {}), [u]: until };
          ev.push({ type: 'vacation', uid: u, cardId: loc.c.coveredCardId ?? loc.c.cardId, untilOwnerTurn: until });
        }
      }
    }
  }

  // Freela ("Uai, você de novo?"): a criatura volta do Morto direto para a mesa, em ataque.
  if (eff.reviveFromDead) {
    const rule = eff.reviveFromDead as { maxAtk: number };
    const picked = revive ? p.dead.find((c) => c.uid === revive) : undefined;
    const ref = picked && reviveOptions(p, rule).some((o) => o.cardId === picked.cardId) ? picked : reviveCandidate(p, rule);
    if (ref && p.creatures.includes(null)) {
      p.dead.splice(p.dead.indexOf(ref), 1);
      const c = placeCreature(s, ev, side, ref, 'ATK', 'dead');
      onSummonAbilities(s, ev, side, c, null, false);
    }
  }

  // Fila das Marmitas: o rival passa os próximos turnos só comprando.
  if (typeof eff.opponentSkipTurns === 'number') {
    opp.waitUntilTurn = opp.turnsStarted + eff.opponentSkipTurns;
    ev.push({ type: 'wait', player: oppSide, untilOwnerTurn: opp.waitUntilTurn, source: card.cardId });
  }

  // Happy Oro: todas as mágicas e armadilhas da mesa vão para o Morto e ninguém ataca por N rodadas.
  if (eff.clearAllEffects) {
    clearEffects(s, ev, side);
    clearEffects(s, ev, oppSide);
  }
  if (typeof eff.peaceRounds === 'number') {
    s.peaceUntilTurn = s.turn + eff.peaceRounds * 2 - 1;
    ev.push({ type: 'peace', untilTurn: s.peaceUntilTurn, source: card.cardId });
  }

  p.dead.push(card);

  // Kemp ("Hoje é Happy Oro?"): quando a carta citada é usada por qualquer um, ele volta do Morto.
  for (const pl of s.players) {
    for (const ref of [...pl.dead]) {
      const back = findAbility(ref.cardId, (a) => a.trigger === 'on_card_played' && a.cardId === card.cardId);
      if (!back || ref.uid === card.uid) continue;
      pl.dead.splice(pl.dead.indexOf(ref), 1);
      if (pl.creatures.includes(null)) placeCreature(s, ev, pl.id, ref, 'ATK', 'dead');
      else if (pl.hand.length < RULES.HAND_LIMIT) {
        pl.hand.push(ref);
        ev.push({ type: 'toHand', uid: ref.uid, cardId: ref.cardId });
      } else pl.dead.push(ref);
    }
  }
}

// ───────────────────────── Combate ─────────────────────────

/** Filipe pode desviar o ataque? (habilidade, usos restantes na partida e outra criatura do lado de quem ataca) */
export function redirectAvailable(s: GameState, attackerUid: string, targetUid: string | null): boolean {
  if (targetUid === null) return false;
  const t = findCreature(s, targetUid);
  const att = findCreature(s, attackerUid);
  if (!t || !att) return false;
  const ab = cardDef(t.c.cardId).abilities.find((a) => a.trigger === 'on_attacked' && a.redirectAttack);
  if (!ab) return false;
  const max = (ab.redirectAttack as { usesPerGame?: number }).usesPerGame ?? Infinity;
  if ((s.uses?.[t.c.uid] ?? 0) >= max) return false;
  return creaturesOf(s, att.side).some((f) => f.c.uid !== attackerUid);
}

/**
 * Filipe ("Gente, eu vi isso num insta..."): o ataque volta contra outra criatura do próprio atacante.
 * O alvo é o pior para quem atacou (é o que o dono do Filipe escolheria): mais CAIXA perdido e mais cartas destruídas.
 */
function redirectAttack(s: GameState, ev: GameEvent[], attackerUid: string, targetUid: string, second: boolean): string {
  if (!redirectAvailable(s, attackerUid, targetUid)) return targetUid;
  const t = findCreature(s, targetUid)!;
  const att = findCreature(s, attackerUid)!;
  let best: CreatureLoc | null = null;
  let bestScore = -Infinity;
  for (const ally of creaturesOf(s, att.side)) {
    if (ally.c.uid === attackerUid) continue;
    const ctx: CombatCtx = { attackerUid, defenderUid: ally.c.uid, secondAttack: second };
    const A = stats(s, attackerUid, ctx).atk;
    const st = stats(s, ally.c.uid, ctx);
    const D = ally.c.mode === 'ATK' ? st.atk : st.def;
    let loss = 0;
    let killed = 0;
    if (ally.c.mode === 'ATK') {
      if (A > D) { killed = 1; loss = A - D; } else if (A < D) { killed = 1; loss = D - A; } else killed = 2;
    } else if (A > D) killed = 1;
    else if (A < D) loss = D - A;
    const score = loss + killed * 1500 + D * 0.001;
    if (score > bestScore) { bestScore = score; best = ally; }
  }
  s.uses = { ...(s.uses ?? {}), [t.c.uid]: (s.uses?.[t.c.uid] ?? 0) + 1 };
  ev.push({ type: 'attackRedirected', attacker: attackerUid, from: targetUid, to: best!.c.uid, by: t.c.cardId });
  return best!.c.uid;
}

function doAttack(s: GameState, ev: GameEvent[], attackerUid: string, targetUid: string | null): void {
  const side = s.active;
  const oppSide = other(side);
  const att = findCreature(s, attackerUid)!;
  const attDef = cardDef(att.c.cardId);
  const second = att.c.attacksThisTurn >= 1;
  att.c.attacksThisTurn++;
  ev.push({ type: 'attack', attacker: attackerUid, target: targetUid, second });

  // 1) Armadilhas do oponente.
  const opp = s.players[oppSide];
  for (let i = 0; i < opp.effects.length; i++) {
    const trap = opp.effects[i];
    if (!trap || !trap.faceDown) continue;
    const tDef = cardDef(trap.cardId);
    const ab = tDef.abilities.find((a) => a.trigger === 'trap' && a.on === 'enemy_attack_declared');
    if (!ab) continue;
    const cond = ab.condition as { attackerDepartment?: string } | undefined;
    if (cond?.attackerDepartment && cond.attackerDepartment !== attDef.department) continue;
    if (isImmune(attDef, tDef)) continue;
    opp.effects[i] = null;
    opp.dead.push(toRef(trap));
    ev.push({ type: 'trapTriggered', player: oppSide, uid: trap.uid, cardId: trap.cardId, against: attackerUid });
    const eff = ab.effect as { negateAttack?: boolean; endTurn?: boolean; attackerToDef?: boolean; destroyAttacker?: boolean; destroyOneMore?: boolean };
    if (eff.negateAttack) ev.push({ type: 'attackNegated', attacker: attackerUid, by: trap.cardId });
    // PSD. Bagunçado: quem atacou deita em defesa.
    if (eff.attackerToDef && att.c.mode === 'ATK') {
      att.c.mode = 'DEF';
      att.c.modeChangedTurn = s.turn;
      ev.push({ type: 'modeChange', uid: attackerUid, mode: 'DEF' });
    }
    // Sorteio ("Um par"): destrói quem atacou e mais uma carta do atacante (a criatura mais forte; senão, um efeito).
    if (eff.destroyAttacker) leaveField(s, ev, attackerUid, 'destroyed');
    if (eff.destroyOneMore) {
      const strongest = creaturesOf(s, side).sort((a, b) => stats(s, b.c.uid).atk - stats(s, a.c.uid).atk)[0];
      if (strongest) leaveField(s, ev, strongest.c.uid, 'destroyed');
      else {
        const fx = s.players[side].effects.findIndex((e) => e !== null);
        if (fx >= 0) {
          const e = s.players[side].effects[fx] as FieldEffect;
          s.players[side].effects[fx] = null;
          s.players[e.owner].dead.push(toRef(e));
          ev.push({ type: 'destroy', uid: e.uid, cardId: e.cardId });
        }
      }
    }
    if (eff.endTurn) endTurn(s, ev);
    if (eff.negateAttack) return;
  }

  // 1b) Filipe: a "fake news" desvia o ataque para um colega de quem atacou.
  if (targetUid !== null) targetUid = redirectAttack(s, ev, attackerUid, targetUid, second);

  // 1c) Carniça do Banheiro: a fumaça esconde e embaralha a mesa dela; o alvo real é sorteado.
  if (targetUid !== null) {
    const hidden = creaturesOf(s, oppSide);
    if (hidden.some(({ c }) => cardDef(c.cardId).abilities.some((a) => a.hideOwnField)) && hidden.length > 1) {
      const pick = hidden[Math.floor(random(s) * hidden.length)].c.uid;
      if (pick !== targetUid) ev.push({ type: 'shuffleTarget', attacker: attackerUid, from: targetUid, to: pick, by: 'BCB-028' });
      targetUid = pick;
    }
  }

  // 2) Gatilhos "quando o inimigo ataca" (Bruno: moeda).
  for (const o of creaturesOf(s, oppSide)) {
    const oDef = cardDef(o.c.cardId);
    for (const ab of oDef.abilities) {
      if (ab.trigger !== 'continuous' || ab.on !== 'enemy_attack_declared' || !ab.coinFlip) continue;
      if (isImmune(attDef, oDef)) continue;
      if (suppressed(s, oDef.id)) continue; // Gustavo: "Chega, Bruno!"
      const result = flipCoin(s);
      ev.push({ type: 'coin', source: o.c.uid, result, target: attackerUid });
      if (result === 'coroa') {
        const onLose = ab.onLose as { multiplyAtk?: number; multiplyDef?: number };
        att.c.mods.push({ atk: 0, def: 0, mulAtk: onLose.multiplyAtk, mulDef: onLose.multiplyDef, until: 'end_of_turn', source: oDef.id });
        ev.push({ type: 'statMod', uid: attackerUid, source: oDef.id, atk: 0, def: 0, mul: onLose.multiplyAtk });
      }
    }
  }

  // 3) Gatilhos "ao atacar" do próprio atacante (Caio: frio).
  for (const ab of attDef.abilities) {
    if (ab.trigger !== 'on_attack') continue;
    const eff = ab.effect as { addCounterToOpponent?: string; amount?: number };
    if (eff.addCounterToOpponent === 'frio') {
      opp.frio[attackerUid] = (opp.frio[attackerUid] ?? 0) + (eff.amount ?? 1);
      ev.push({ type: 'frio', player: oppSide, counters: Object.values(opp.frio).reduce((a, b) => a + b, 0) });
    }
  }

  // 4) Resolução.
  const ctx: CombatCtx = { attackerUid, defenderUid: targetUid, secondAttack: second };
  const A = stats(s, attackerUid, ctx).atk;

  if (targetUid === null) {
    ev.push({ type: 'combat', attacker: attackerUid, defender: null, atk: A, against: 0, defenderMode: null });
    dealCombatDamage(s, ev, att, null, oppSide, A, true);
    return;
  }

  const dLoc = findCreature(s, targetUid)!;
  const defMode = dLoc.c.mode;
  const dStats = stats(s, targetUid, ctx);
  const D = defMode === 'ATK' ? dStats.atk : dStats.def;
  ev.push({ type: 'combat', attacker: attackerUid, defender: targetUid, atk: A, against: D, defenderMode: defMode });

  if (defMode === 'ATK') {
    if (A > D) {
      leaveField(s, ev, targetUid, 'destroyed', true);
      dealCombatDamage(s, ev, att, dLoc, dLoc.side, A - D, false);
    } else if (A < D) {
      leaveField(s, ev, attackerUid, 'destroyed', true);
      dealCombatDamage(s, ev, dLoc, att, side, D - A, false);
    } else {
      leaveField(s, ev, targetUid, 'destroyed', true);
      leaveField(s, ev, attackerUid, 'destroyed', true);
    }
  } else {
    if (A > D) {
      leaveField(s, ev, targetUid, 'destroyed', true);
    } else if (A < D) {
      dealCombatDamage(s, ev, dLoc, att, side, D - A, false);
    }
  }
}

/**
 * Dano de combate ao CAIXA. `winner` é a criatura que "causou" o dano.
 * Ralph dobra a diferença quando ele vence (nunca em ataque direto). Siamesas devolvem o dano como cura.
 */
function dealCombatDamage(
  s: GameState,
  ev: GameEvent[],
  winner: CreatureLoc,
  _loser: CreatureLoc | null,
  victim: PlayerId,
  amount: number,
  direct: boolean,
): void {
  const wDef = cardDef(winner.c.cardId);
  let dmg = amount;
  const ralph = wDef.abilities.find((a) => a.trigger === 'on_combat_won' && typeof a.combatDifferenceMultiplier === 'number');
  if (ralph && !(direct && ralph.excludesDirectAttack)) dmg *= ralph.combatDifferenceMultiplier as number;
  damage(s, ev, victim, dmg, winner.c.cardId);
  if (wDef.abilities.some((a) => a.lifelink)) heal(s, ev, winner.side, dmg, winner.c.cardId);
}

// ───────────────────────── Utilidades para a tela e a IA ─────────────────────────

/** Situação do limite de mão, para a tela mostrar os avisos do GDD §7.1. */
export function handLimitStatus(s: GameState): 'ok' | 'play_cards' | 'must_discard' {
  const p = s.players[s.active];
  if (!p.pendingDraw) return 'ok';
  const fieldFull = freeZones(p.creatures) === 0 && freeZones(p.effects) === 0;
  return fieldFull ? 'must_discard' : 'play_cards';
}
