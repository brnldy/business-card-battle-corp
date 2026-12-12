// Números do corpo humano que o rig usa. Tudo em radianos (escrito em graus por legibilidade) e em frações da
// altura H. Fontes em docs/PERSONAGENS.md:
//   - amplitudes articulares: AAOS (Greene & Heckman 1994) / Norkin & White, "Measurement of Joint Motion";
//     Soucie et al. 2011 (Haemophilia 17:500, normais por idade e sexo);
//   - amplitude funcional (o que se usa no dia a dia): Ryu et al. 1991 (punho), Morrey et al. 1981 (cotovelo e
//     antebraço), Palmer et al. 1985 (punho);
//   - postura neutra / confortável do punho e do ombro: McAtamney & Corlett 1993 (RULA), Hignett & McAtamney 2000
//     (REBA), Kee & Karwowski 2001 (LUBA);
//   - comprimento dos segmentos: Drillis & Contini 1966, via Winter, "Biomechanics and Motor Control of Human
//     Movement" (fig. 4.1);
//   - ritmo escapuloumeral: Inman et al. 1944 (≈ 2:1 glenoumeral : escapular acima de ~30° de elevação).
const D = Math.PI / 180;
const deg = (a, b) => [a * D, b * D];

/**
 * Amplitudes por articulação. Cada grau de liberdade: [mínimo, máximo] (o sentido positivo está em joints.js).
 * cone: par de graus que forma um limite elíptico por quadrante (Baerlocher & Boulic 2001) em vez de dois
 * intervalos independentes. comfort: a faixa em que a articulação trabalha sem esforço (custo 0 no IK).
 * weight: o quanto sair dessa faixa incomoda (o punho incomoda mais que o ombro, por exemplo).
 */
export const ROM = {
  // tronco inteiro inclinando nos quadris (a pelve gira sobre as cabeças do fêmur; as pernas compensam com IK)
  pelvis: { flex: deg(-15, 70), lat: deg(-15, 15), rot: deg(-35, 35), comfort: { flex: deg(-3, 12), lat: deg(-4, 4), rot: deg(-10, 10) }, weight: { flex: 1, lat: 3, rot: 1.2 } },
  // coluna: a soma lombar + torácica + peito dá ~ flexão 80°, extensão 30°, inclinação 35°, rotação 45° (AAOS)
  // rotação: lombar ~7° para cada lado (Troke 2005), torácica T1–L1 ~25° (Fujimori 2012) — aqui Torso + Chest
  lumbar: { flex: deg(-15, 45), lat: deg(-15, 15), rot: deg(-7, 7), comfort: { flex: deg(-3, 15), lat: deg(-4, 4), rot: deg(-2, 2) }, weight: { flex: 1, lat: 2, rot: 2 } },
  thoracic: { flex: deg(-10, 25), lat: deg(-12, 12), rot: deg(-15, 15), comfort: { flex: deg(-3, 10), lat: deg(-4, 4), rot: deg(-7, 7) }, weight: { flex: 1, lat: 2, rot: 1 } },
  chest: { flex: deg(-5, 15), lat: deg(-8, 8), rot: deg(-10, 10), comfort: { flex: deg(-3, 6), lat: deg(-3, 3), rot: deg(-5, 5) }, weight: { flex: 1, lat: 2, rot: 1 } },
  // cervical (AAOS: flexão 45°, extensão 45°, inclinação 45°, rotação 60–80°), dividida entre pescoço e cabeça
  neck: { flex: deg(-25, 25), lat: deg(-20, 20), rot: deg(-35, 35), comfort: { flex: deg(-5, 15), lat: deg(-5, 5), rot: deg(-20, 20) } },
  head: { flex: deg(-25, 25), lat: deg(-20, 20), rot: deg(-40, 40), comfort: { flex: deg(-5, 15), lat: deg(-5, 5), rot: deg(-25, 25) } },
  // cintura escapular (Rettig 2015: protração 35°, retração 8°, elevação 32°; Ludewig 2009)
  clavicle: { elev: deg(-8, 32), prot: deg(-10, 32), cone: ['elev', 'prot'], comfort: { elev: deg(-2, 6), prot: deg(-4, 8) }, weight: { elev: 2, prot: 1.5 } },
  // ombro (glenoumeral + escápula, menos a clavícula): flexão 180°, extensão 60°, abdução 180°, rotação
  // interna 70°, externa 90° (AAOS). A adução cruzando o corpo vem pela combinação flexão + adução (cone).
  shoulder: {
    flex: deg(-55, 170), abd: deg(-75, 165), rot: deg(-85, 75), cone: ['flex', 'abd'],
    // RULA: ombro entre 0 e 20° conta 1 ponto (neutro); 20–45° conta 2. Rotação interna leve é a postura de
    // repouso de quem trabalha em mesa.
    comfort: { flex: deg(-5, 35), abd: deg(-10, 25), rot: deg(-10, 40) }, weight: { flex: 1, abd: 1.3, rot: 0.8 },
  },
  // cotovelo: AAOS 150°, medido 148 ± 6° e hiperextensão ~4° (Soucie 2011); funcional 30–130° (Morrey 1981)
  // RULA: antebraço entre 60 e 100° de flexão é a postura neutra
  elbow: { flex: deg(-4, 148), comfort: { flex: deg(55, 105) }, weight: { flex: 0.5 } },
  // antebraço + punho. pron: pronação + / supinação − a partir do polegar para cima (Soucie 2011: 80 ± 7 / 87 ± 8;
  // funcional ±50, Morrey 1981). flex: flexão + / extensão − (Neumann 2024: 70 / 60). dev: radial + / ulnar −
  // (15 / 35). Conforto: Palmer 1985 (5° flexão a 30° extensão, 10° radial, 15° ulnar) e Ryu 1991; o punho em
  // repouso fica perto de 12° de extensão.
  wrist: {
    pron: deg(-87, 80), flex: deg(-60, 70), dev: deg(-35, 15), cone: ['flex', 'dev'],
    comfort: { pron: deg(-50, 50), flex: deg(-30, 5), dev: deg(-15, 5) }, weight: { pron: 1, flex: 12, dev: 14 },
  },
  // quadril e joelho (só para as pernas acompanharem a pelve com os pés no chão)
  hip: { flex: deg(-20, 120), abd: deg(-25, 45), rot: deg(-40, 40), cone: ['flex', 'abd'], comfort: { flex: deg(-5, 30), abd: deg(-5, 10), rot: deg(-10, 10) } },
  knee: { flex: deg(0, 140), comfort: { flex: deg(0, 30) } },
};

// Dedos (Hume et al. 1990; AAOS): MCP 0–90°, PIP 0–110°, DIP 0–80°; abdução das MCP ±20°. Polegar: CMC, MCP 0–50°,
// IP 0–80°. Acoplamento DIP ≈ 2/3 PIP (Hahn 1995) — a mão relaxada e a pegada seguem essa razão.
export const FINGER_ROM = {
  mcp: deg(-20, 90), pip: deg(0, 110), dip: deg(0, 80), abd: deg(-20, 20), dipPip: 2 / 3,
  thumb: { cmcFlex: deg(-15, 45), cmcAbd: deg(0, 60), mcp: deg(0, 50), ip: deg(-10, 80) },
};

/**
 * Comprimentos dos segmentos em frações da altura H (Drillis & Contini 1966, via Winter). Os bonecos do arquivo
 * têm o braço curto e a mão grande (braço 0,098 H, antebraço 0,127 H, mão ~0,14 H): o cotovelo fica na altura do
 * peito e a mão parece um remo — é isso que faz os braços "parecerem compridos". body.js refaz o esqueleto com
 * estes números.
 */
export const SEGMENTS = {
  upperArm: 0.186, foreArm: 0.146, hand: 0.108, // ombro→cotovelo, cotovelo→punho, punho→ponta do dedo médio
  shoulderWidth: 0.259, // biacromial
  heights: { shoulder: 0.818, elbow: 0.63, wrist: 0.485, fingertip: 0.377, hip: 0.53, knee: 0.285, eye: 0.936, chin: 0.87 },
};

/**
 * Faixas de altura de bancada (ergonomia; Grandjean "Fitting the Task to the Man"; ANSI/HFES 100): trabalho leve
 * em pé com as mãos 5–10 cm abaixo do cotovelo; sentado, o tampo na altura do cotovelo relaxado.
 */
export const ERGO = { standingLightBelowElbow: [0.05, 0.10], reachComfortFracOfArm: 0.8 };

/** ritmo escapuloumeral: quanto da elevação do braço acima de 30° fica com a escápula/clavícula (Inman: ~1/3) */
export const SCAPULOHUMERAL = { onset: 30 * D, share: 1 / 3, clavicleShare: 0.4 };
