// Ata da reunião (15/12/2026): tirinha de papel de impressora matricial ao lado do resultado da partida,
// só com o que aconteceu de fato (o contador vem de src/meta/meta.ts → track).
import { cardDef } from './engine.js';

const money = (v) => `$ ${Math.round(v).toLocaleString('pt-BR')}`;
const nameOf = (id) => {
  if (!id) return null;
  if (id === 'overtime') return 'hora extra';
  try { return cardDef(id).name.split(',')[0]; } catch { return null; }
};
const top = (rec) => Object.entries(rec ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0] ?? null;

/** Linhas da ata: [rótulo, valor]. No máximo `max`, na ordem de importância. */
export function ataLines(c, turns, max = 8) {
  if (!c) return [];
  const out = [];
  out.push(['Duração', `${turns} turno${turns === 1 ? '' : 's'}${c.overtime ? ' (com hora extra)' : ''}`]);
  const mvp = top(c.dmgBy), killer = top(c.killsBy);
  const same = mvp && killer && killer[0] === mvp[0];
  if (mvp) out.push(['Destaque', `${nameOf(mvp[0])}: ${money(mvp[1])} no caixa do rival${same ? `, derrubou ${killer[1]}` : ''}`]);
  if (killer && !same) out.push(['Mais derrubadas', `${nameOf(killer[0])} (${killer[1]})`]);
  if (c.destroy || c.lost) out.push(['Criaturas derrubadas', `${c.destroy} do rival · ${c.lost ?? 0} suas`]);
  if (c.biggestTaken) out.push(['Maior prejuízo', `${money(c.biggestTaken)}${nameOf(c.biggestTakenBy) ? ` (${nameOf(c.biggestTakenBy)})` : ''}`]);
  if (c.biggestHit && (!mvp || c.biggestHit !== mvp[1])) out.push(['Maior golpe seu', money(c.biggestHit)]);
  if (c.trapsHit) out.push(['Armadilhas suas que pegaram', `${c.trapsHit}`]);
  if (c.trapsTaken) out.push(['Armadilhas do rival em você', `${c.trapsTaken}`]);
  if (c.redirects) out.push(['Fake news do Filipe', `${c.redirects}`]);
  if (c.coins) out.push(['Moedas do Bruno', `${c.coins} (${c.coinWins ?? 0} coroa)`]);
  if (c.louro) out.push(['Louro José', 'Nath e Filipe juntos']);
  if (c.healed) out.push(['Caixa recuperado', money(c.healed)]);
  if (c.overtime) out.push(['Hora extra paga', money(c.overtime)]);
  if (c.effect) out.push(['Efeitos usados', `${c.effect}`]);
  return out.slice(0, max);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** HTML da tirinha. `when` = data e hora já formatadas. */
export function ataHtml(lines, { rival, when } = {}) {
  if (!lines.length) return '';
  return `<aside class="ov-ata" aria-label="Ata da reunião">
    <header><b>ATA DA REUNIÃO</b><span>${esc(when ?? '')}</span><span>PAUTA: ${esc((rival ?? 'RIVAL').toUpperCase())}</span></header>
    <ol>${lines.map(([k, v]) => `<li><span class="k">${esc(k.toUpperCase())}</span><i></i><span class="v">${esc(String(v).toUpperCase())}</span></li>`).join('')}</ol>
    <footer>--- FIM DA IMPRESSÃO ---</footer>
  </aside>`;
}
