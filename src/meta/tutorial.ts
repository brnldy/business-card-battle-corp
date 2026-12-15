// Primeira partida guiada (15/12/2026): tudo montado. Os dois decks têm ordem fixa, você começa, e o rival segue
// o roteiro. Cada passo seu só libera a jogada certa (a tela destaca a carta), com uma dica explicando o porquê.
// Ao final você sempre vence: o rival começa com $3.000 e o roteiro fecha a conta.
// Passa por: invocar, armadilha, efeito (com alvo), efeito guardado virado, batalha, combate contra defesa,
// combate contra ataque (dano no CAIXA), ataque direto e vitória.
// Conferido de ponta a ponta em tests/tutorial.test.ts.
import { legalActions } from '../engine/engine.ts';
import type { Action, GameState, Mode, PlayerId } from '../engine/types.ts';

export interface TutStep {
  who: PlayerId;
  type: Action['type'];
  /** carta da jogada (cardId) */
  card?: string;
  /** alvo (cardId), ou null para ataque direto */
  target?: string | null;
  mode?: Mode;
  /** dica na tela (só nos seus passos) */
  title?: string;
  text?: string;
}

const RALPH = 'BCB-007', CESAR = 'BCB-012', PAULO = 'BCB-013', ROGER = 'BCB-009';
const CAFE = 'BCB-016', KITKAT = 'BCB-024', PSD = 'BCB-033';
const fill = (top: string[], filler: string) => [...top, ...Array<string>(40 - top.length).fill(filler)];

export const TUTORIAL = {
  rival: 'ESTAGIÁRIO DO RH',
  seed: 20261215,
  /** CAIXA inicial: [você, rival] */
  caixa: [8000, 3000] as [number, number],
  /** decks na ordem de compra (índice 0 = topo). Mão inicial = as 5 primeiras; uma compra por turno. */
  decks: [
    fill([RALPH, PSD, CAFE, KITKAT, CESAR], PAULO),
    fill([ROGER, PAULO, CESAR, CESAR, CESAR], CESAR),
  ] as [string[], string[]],
  steps: [
    // turno 1 (seu)
    { who: 0, type: 'summon', card: RALPH, mode: 'ATK', title: 'Invocar uma criatura', text: 'Clique no <b>Ralph</b> na sua mão e escolha <b>Em pé</b>. Criaturas em pé atacam. Você pode invocar <b>1 por turno</b>.' },
    { who: 0, type: 'setTrap', card: PSD, title: 'Armar uma armadilha', text: 'Clique no <b>PSD. Bagunçado</b> e arme-o. A armadilha fica <b>virada</b> na mesa e dispara sozinha quando o rival atacar com alguém da <b>Criação</b>.' },
    { who: 0, type: 'endTurn', title: 'Encerrar o turno', text: 'No 1º turno de cada um ninguém ataca. Clique em <b>Encerrar turno</b> (ou aperte Espaço).' },
    // turno 2 (rival)
    { who: 1, type: 'summon', card: ROGER, mode: 'ATK' },
    { who: 1, type: 'endTurn' },
    // turno 3 (seu): efeito, efeito guardado e o primeiro dano
    { who: 0, type: 'playEffect', card: CAFE, target: RALPH, title: 'Usar um efeito', text: 'Use o <b>Café com 8 colheres</b> no <b>Ralph</b>: +600 de ataque (e −1.000 de defesa, nada é de graça).' },
    { who: 0, type: 'setEffect', card: KITKAT, title: 'Guardar um efeito', text: 'Nem todo efeito precisa ser usado na hora. Clique no <b>Kit Kat</b> e escolha <b>Guardar virado para baixo</b>. O rival não sabe se é efeito ou armadilha.' },
    { who: 0, type: 'attack', card: RALPH, target: ROGER, title: 'Atacar e causar dano', text: 'Clique no <b>Ralph</b> e ataque o <b>Roger</b>. Os dois estão <b>em pé</b>: quem perde vai para o Morto e o dono paga a diferença no CAIXA. O Ralph ainda <b>dobra</b> essa diferença.' },
    { who: 0, type: 'endTurn', title: 'Encerrar o turno', text: 'O CAIXA do rival despencou. Encerre o turno e veja a armadilha trabalhar.' },
    // turno 4 (rival): ataca e cai na armadilha
    { who: 1, type: 'summon', card: PAULO, mode: 'ATK' },
    { who: 1, type: 'attack', card: PAULO, target: RALPH },
    { who: 1, type: 'endTurn' },
    // turno 5 (seu): a conta fecha
    { who: 0, type: 'summon', card: CESAR, mode: 'ATK', title: 'Mais uma criatura', text: 'A armadilha cancelou o ataque e deitou o Paulo. Invoque o seu <b>César Malandro</b> em pé.' },
    { who: 0, type: 'playEffect', card: KITKAT, title: 'Usar o efeito guardado', text: 'Clique no <b>Kit Kat</b> que você guardou na mesa e use: <b>+$1.000</b> no seu CAIXA.' },
    { who: 0, type: 'attack', card: RALPH, target: PAULO, title: 'Atacar quem está deitado', text: 'Ralph ataca o <b>Paulo</b>. Ele está <b>deitado</b> (defesa): vai para o Morto, mas o CAIXA do rival não sofre dano.' },
    { who: 0, type: 'attack', card: CESAR, target: null, title: 'Ataque direto', text: 'A mesa do rival ficou vazia: o seu <b>César</b> ataca direto o CAIXA dele. Feche a conta!' },
  ] as TutStep[],
};

/** cardId de uma carta pelo uid, onde quer que ela esteja */
export function cardIdOf(s: GameState, uid: string | null | undefined): string | null {
  if (!uid) return null;
  for (const p of s.players) {
    for (const c of [...p.hand, ...p.deck, ...p.dead]) if (c.uid === uid) return c.cardId;
    for (const c of p.creatures) if (c?.uid === uid) return c.cardId;
    for (const c of p.effects) if (c?.uid === uid) return c.cardId;
  }
  return null;
}

/** A jogada `a` é a que o passo pede? */
export function matchesStep(s: GameState, a: Action, st: TutStep): boolean {
  if (a.type !== st.type) return false;
  if (st.card && (!('uid' in a) || cardIdOf(s, a.uid) !== st.card)) return false;
  if (st.mode && a.type === 'summon' && a.mode !== st.mode) return false;
  if (a.type === 'summon' && a.sacrifices.length) return false;
  if (st.target !== undefined && 'target' in a) {
    if (st.target === null ? a.target != null : cardIdOf(s, a.target) !== st.target) return false;
  }
  return true;
}

/** As jogadas permitidas agora no passo `st` (entrar na batalha antes de um ataque também vale). */
export function stepActions(s: GameState, st: TutStep): Action[] {
  return legalActions(s).filter((a) => matchesStep(s, a, st) || (st.type === 'attack' && a.type === 'enterBattle'));
}
