// Carta em tamanho grande: clique com o botão do scroll, ou Shift + clique, numa carta.
// A imagem original da carta (788×1100) aparece no centro, até o tamanho original se a tela deixar.
// O fundo escurece de leve e bloqueia tudo atrás (cliques e teclas) até fechar no X do canto da carta.
import { CARDS } from './cards.js';
import { asset } from './assets.js';
import { sfx } from './audio.js';

let el = null;
const stop = (e) => { e.stopPropagation(); if (e.type === 'contextmenu' || e.type === 'wheel' || (e.type === 'pointerdown' && e.target === el)) e.preventDefault(); };
const keys = (e) => { e.stopPropagation(); if (e.key === ' ' || e.key === 'Tab') e.preventDefault(); };

/** botão do scroll ou Shift + clique esquerdo */
export const isZoomClick = (e) => e.button === 1 || (e.button === 0 && e.shiftKey);
export const zoomOpen = () => !!el;

export function zoomCard(cardId) {
  const def = CARDS.find((c) => c.id === cardId); if (!def) return;
  closeZoom(true);
  el = document.createElement('div'); el.className = 'cz'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', def.name);
  el.innerHTML = `<figure class="cz__card"><img src="${asset(def.art)}" alt="${def.name.replace(/"/g, '&quot;')}" draggable="false"><button class="cz__x" type="button" aria-label="Fechar" title="Fechar">✕</button></figure>`;
  for (const t of ['pointerdown', 'pointerup', 'click', 'auxclick', 'dblclick', 'wheel', 'contextmenu', 'pointermove']) el.addEventListener(t, stop);
  el.querySelector('.cz__x').addEventListener('click', () => closeZoom());
  el.addEventListener('contextmenu', () => closeZoom()); // botão direito em qualquer lugar também fecha
  window.addEventListener('keydown', keys, true);
  document.body.appendChild(el);
  el.querySelector('.cz__x').focus({ preventScroll: true });
  sfx('nav');
}

export function closeZoom(silent = false) {
  if (!el) return;
  el.remove(); el = null;
  window.removeEventListener('keydown', keys, true);
  if (!silent) sfx('navBack');
}
