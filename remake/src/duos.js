// Aviso de dupla (15/12/2026): cartas que combinam. Quando uma carta da sua mão forma dupla com outra já em jogo,
// aparece uma etiqueta em cima dela e, com o mouse por cima, a parceira brilha na mesa.
// Só as combinações que AJUDAM quem junta as duas (as que atrapalham, como Roger × Nath, ficam de fora).
// where: onde a parceira precisa estar — 'mine' (sua mesa), 'any' (qualquer mesa) ou 'myDead' (seu Morto).

export const DUOS = [
  { a: 'BCB-004', b: 'BCB-019', where: 'mine', text: 'Louro José: +$100 para os dois' },          // Nath + Filipe
  { a: 'BCB-019', b: 'BCB-004', where: 'mine', text: 'Louro José: +$100 para os dois' },
  { a: 'BCB-004', b: 'BCB-001', where: 'any', text: 'Cala a boca, Bruno!: Nath +$300' },            // Nath + Bruno
  { a: 'BCB-001', b: 'BCB-004', where: 'mine', text: 'Cala a boca, Bruno!: Nath +$300' },
  { a: 'BCB-006', b: 'BCB-023', where: 'any', text: 'Horário de pico: 2104 +$500' },                // 2104 + 18 Horas
  { a: 'BCB-023', b: 'BCB-006', where: 'mine', text: 'Horário de pico: 2104 +$500' },
  { a: 'BCB-008', b: 'BCB-005', where: 'any', text: 'Máquina de reels: Lucas mais forte' },         // Lucas + Chat GPT
  { a: 'BCB-005', b: 'BCB-008', where: 'mine', text: 'Máquina de reels: Lucas mais forte' },
  { a: 'BCB-003', b: 'BCB-002', where: 'mine', text: 'O controle tá com quem?: Caio +$350' },        // Ar Condicionado + Caio
  { a: 'BCB-002', b: 'BCB-003', where: 'mine', text: 'O controle tá com quem?: Caio +$350' },
  { a: 'BCB-024', b: 'BCB-020', where: 'any', text: 'Chocolatinho: o Kit Kat cura mais' },           // Kit Kat + Gustavo
  { a: 'BCB-032', b: 'BCB-037', where: 'myDead', text: 'Hoje é Happy Oro?: o Kemp volta do Morto' }, // Happy Oro + Kemp
];

/** Cartas em jogo visíveis para o jogador `me` (criaturas e efeitos virados para cima; o Morto só o seu). */
function inPlay(state, me, where) {
  const sides = where === 'mine' || where === 'myDead' ? [me] : [0, 1];
  const out = [];
  for (const sd of sides) {
    const p = state.players[sd];
    if (where === 'myDead') { for (const c of p.dead) out.push(c); continue; }
    for (const c of p.creatures) if (c) out.push(c);
    for (const e of p.effects) if (e && !e.faceDown) out.push(e);
  }
  return out;
}

/** Duplas que a carta `cardId` (na mão de `me`) formaria agora: [{ partner: uid, partnerId, text }]. */
export function duoHints(state, me, cardId) {
  const out = [];
  for (const d of DUOS) {
    if (d.a !== cardId) continue;
    const found = inPlay(state, me, d.where).find((c) => c.cardId === d.b);
    if (found) out.push({ partner: found.uid, partnerId: d.b, text: d.text, dead: d.where === 'myDead' });
  }
  return out;
}
