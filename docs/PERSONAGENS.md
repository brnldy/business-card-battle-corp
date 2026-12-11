# Personagens: como são construídos

> Atualizado em 11/12/2026. Código em `remake/src/chars/`, **fora do jogo**: nada aqui é usado por `characters.js`, `duel.js` ou `scene.js` ainda.
> Estúdio (só no build de desenvolvimento): `http://localhost:5178/dist/estudio.html`.

Os rivais foram refeitos em camadas, como se monta um personagem riggado de jogo:

- um esqueleto com proporções humanas;
- articulações com graus de liberdade anatômicos e amplitudes medidas;
- cinemática inversa que escolhe a postura mais confortável;
- movimentos planejados como uma pessoa planeja.

A meta é que pegar, levar e pousar uma carta (e, no futuro, cutscenes antes e depois dos duelos) saiam de um corpo que se comporta como um corpo, não de ajustes caso a caso.

## 1. Por que refazer

O que estava errado, medido nos modelos da Quaternius (CC0, `business_man` e `business_woman`):

- **Braço curto, antebraço e mão compridos.**
  - O braço (ombro→cotovelo) tem 0,098 H no homem e 0,118 H na mulher, contra 0,186 H no corpo humano (Drillis & Contini).
  - A mão chega a 0,146 H, contra 0,108 H.
  - Em pé e com os braços soltos, o cotovelo fica na altura do peito e a mão parece um remo. É isso que fazia os braços "parecerem compridos".
- **Sem osso de torção no antebraço.** Girar a mão só pelo punho torce a malha como papel de bala (o "candy wrapper" do linear blend skinning).
- **IK sem anatomia.** O braço antigo girava ossos pelo caminho mais curto e não sabia o que é pronação, desvio ou extensão do punho. Por isso o punho "quebrava" no meio do movimento.
- **Tronco travado e em pé, colado na mesa.** Todo o alcance ficava com o braço, e o punho compensava.

## 2. Camadas

| Arquivo | O que faz |
|---|---|
| `anatomy.js` | Números do corpo: amplitudes articulares (normais e confortáveis), pesos de desconforto e comprimentos dos segmentos em frações de H. Cada número tem fonte (seção 9). |
| `body.js` | Refaz o esqueleto no bind. Detalhes logo abaixo da tabela. |
| `joints.js` | Articulações anatômicas. Detalhes logo abaixo da tabela. |
| `ik.js` | Braço analítico de 7 graus, pernas de dois ossos e tronco por sinergias. Base sentada (`sit`): pelve sobre o assento, coxas no banco, pés no chão. |
| `hand.js` | Dedos com eixos anatômicos (MCP, PIP, DIP; polegar CMC/MCP/IP) e formas de mão em ângulos (solta, aberta, pinça, leque). A DIP acompanha 2/3 da PIP. A pinça lateral ("key pinch") é medida em cada corpo. `pointsInWrist` dá os vértices da mão no referencial do punho, para medir folga contra a mesa. |
| `motion.js` | Executor. Detalhes logo abaixo da tabela. |
| `tasks.js` | Tarefas de mesa: leque na mão esquerda, jogar uma carta numa casa, alcançar um ponto. |
| `character.js` | Fachada única: `loadCharacter`, `setStance({ table, standOff, seated })`, `play(tarefa)`, poses de conferência e teste de amplitude. É o que o jogo vai importar. |
| `studio.js` | Bancada de conferência. Detalhes na seção 8. |

- **`body.js`**
  - Braço 0,15 H, antebraço 0,13 H e mão 0,105 H. Ficam abaixo da referência humana porque o corpo é estilizado: a cabeça é grande e o ombro fica a 0,77–0,78 H.
  - A deformação é aplicada com o próprio skinning, e o bind é refeito.
  - Cria os ossos de torção `LowerArmTwist1..3`, que dividem a pronação ao longo do antebraço como no manequim da Unreal.
  - Mede cápsulas de colisão na malha.
- **`joints.js`**
  - Graus de liberdade com nome e eixos presos ao segmento de cima.
  - Pose zero anatômica.
  - Decomposição swing–twist com limites em cone (Baerlocher & Boulic).
  - `comfort()` e `limit()` dizem quanto uma pose incomoda ou se é possível.
- **`motion.js`**
  - Quadros-chave com o tronco otimizado.
  - Caminhos de mínimo solavanco.
  - Interpolação no espaço das juntas.
  - Olhar e respiração.

## 3. Postura: sentado

O padrão do estúdio é **sentado** (cadeira medida nas pernas, tampo a 0,40 H, ~0,74 m no homem). A postura em pé continua disponível no painel.

Sentado, o tampo fica na altura do cotovelo, o que é a ergonomia de trabalho em mesa (HSE; Das & Grady): o antebraço trabalha quase na horizontal e o punho fica perto do neutro.

Em pé, com a mesa alta, o braço descia em diagonal até o tampo e o punho tinha de se estender para deixar a carta deitada.

- **Base sentada (`ik.js`, `sit`):**
  - a pelve desce até as coxas apoiarem no assento;
  - as coxas inclinam 4° e as canelas 8°;
  - os pés ficam no chão, abertos 2,5 cm;
  - as pernas seguem a pelve por IK quando o tronco se mexe.
- **Tronco:** sentado, a pelve só rola sobre os ísquios (sem o recuo de equilíbrio de quem está em pé). A torção sai mais da coluna (85%).
- **Esforço do tronco:**
  - inclinar para a frente custa `5·sen²(inclinação)` (torque do peso do tronco nos quadris);
  - inclinar de lado e torcer também custam;
  - a pessoa só se inclina quando o braço sozinho não chega bem.

## 4. Braço e punho

- **IK analítico** (Tolani, Goswami & Badler 2000; Kallmann 2008):
  - com ombro e punho fixos, o cotovelo só pode estar num círculo;
  - o ângulo nesse círculo é o giro φ (φ = 0 com o cotovelo para baixo).
- **Escolha de φ:** para cada φ o resto é conta fechada. Fica o φ de menor custo:
  - desconforto das articulações;
  - passar do limite;
  - erro de orientação da mão;
  - cotovelo ou antebraço entrando no corpo (cápsulas) ou na mesa;
  - pular de φ entre quadros.
- **O que não dá para fazer sem quebrar o punho** vira erro de orientação, nunca punho torto.
- **Punho:**
  - Amplitude: flexão 70°, extensão 60°, desvio radial 15°, ulnar 35° (Neumann 2024).
  - Faixa confortável: 5° de flexão a 30° de extensão, 5° radial e 15° ulnar (Palmer 1985; Ryu 1991).
  - Pesos altos (flexão 12, desvio 14): o IK prefere mexer o ombro e o cotovelo a dobrar o punho.
- **Interpolação no espaço das juntas:**
  - Durante um movimento, a mão segue um caminho cartesiano (onde ela está).
  - O giro do cotovelo e os ângulos do punho são interpolados entre as posturas de saída e de chegada, que o IK escolheu.
  - Como a amplitude é convexa, o caminho entre duas posturas possíveis também é possível. É isso que impede o cotovelo de "virar" no meio do transporte e o punho de quebrar.

## 5. Mão, leque e jogada

- **Leque (mão esquerda):**
  - A postura é achada direto nas juntas (busca nos 7 graus do braço), não pedindo um ponto ao IK.
  - O custo soma:
    - o conforto;
    - a face das cartas virada para os olhos;
    - o leque em pé;
    - uma caixa de posição em frente ao peito;
    - a folga do antebraço e das cartas para o tronco e a mesa.
  - A pegada fica no referencial do peito: o leque acompanha o tronco quando ele se inclina.
- **Escolha da pegada (`playCard`):**
  - **Candidatos:** cada pegada candidata é a carta entre o polegar e o lado do indicador, em ângulos de 22,5°, nas duas faces.
  - **Custo da pegada:** sai do conforto da postura de pegar (no leque) e da postura de pousar (na casa, com o tronco que alcança a casa).
  - **Pares:** pegar e pousar são escolhidos em par. A carta pode girar na pinça no caminho, e esse giro custa pelo tamanho. É o efeito "end-state comfort" (Rosenbaum 1990): a mão aceita uma pegada um pouco pior no começo para não torcer o punho no fim.
- **Pouso inclinado:** ninguém encaixa uma carta deitada no ar.
  - A carta pode chegar inclinada até 36° (β), com o bico para baixo, girando sobre a borda de longe.
  - Isso tira do punho a inclinação do antebraço.
  - β entra na escolha da pegada.
- **Soltura medida na malha:**
  - a altura de soltura deixa o ponto mais baixo da mão (vértices reais da pinça) 8 mm acima do tampo;
  - a carta cai o resto em queda livre (t = √(2h/g)) até tocar a borda;
  - depois ela deita girando sobre a borda.
- **Sequência:**
  1. alcance (sai da mesa, gira no ar, chega acima da carta com a mão abrindo);
  2. pinça;
  3. puxa a carta ao longo do leque;
  4. leva (a carta pivota na pinça);
  5. pousa;
  6. solta (abre só o necessário e sobe junto);
  7. volta ao repouso olhando o oponente.
- **Repouso da mão direita:**
  - palma para baixo, um palmo além da borda;
  - a altura sai da malha da mão relaxada naquela orientação (ponto mais baixo 2 mm acima do tampo), então ela pousa sem afundar nem flutuar.
- **Leitura da carta:** o padrão `readable: 'opponent'` põe o topo da carta virado para o personagem, legível pelo jogador do outro lado. É a convenção do `slotPose` do duelo (Q_UP dos dois lados).

## 6. Clipping: por que não física de corpo rígido

Um motor de física brigaria com a animação. O corpo é cinemático (posto por IK), então a física só poderia empurrá-lo depois, e isso dá tremedeira e mãos "quicando".

O que se faz é **planejar sem colidir** e **medir**:

- **Colisão evitada no planejamento:**
  - cápsulas do tronco e a mesa entram no custo do IK;
  - a folga dos dedos é checada contra a carta;
  - a altura da mão no pouso e no repouso sai dos vértices da malha;
  - a mão sobe antes de girar.
- **Física só na carta solta:** a carta solta tem queda com gravidade e deita sobre a borda.
- **Medição quadro a quadro, a 30 Hz:** a penetração dos vértices da mão e dos cantos da carta abaixo do tampo.

## 7. Medições (11/12/2026)

As medições foram feitas no estúdio, com o personagem sentado, a carta do leque indo para cada uma das 10 casas e passos de 1/30 s. Ângulos em graus: extensão do punho é negativa.

- **Clipping:**
  - Mão (todos os vértices do punho e dos dedos) e carta abaixo do tampo: **0,0 mm** em todas as 10 casas, no homem.
  - Na mulher (casas 0, 4, 9) e em pé (casas 0, 4, 9): também **0,0 mm**.
- **Punho no homem, por fase:**

| Fase | Flexão/extensão | Desvio | Pronação | Erro do IK |
|---|---|---|---|---|
| alcance, pinça, puxa | 6..15 | −16..7 | −30..39 | ≤ 0,1° |
| leva | −35..15 | −20..7 | −30..55 | 0,0° |
| pousa / solta | −36..4 | −16..3 | 17..56 | ≤ 0,1° |
| volta | −34..11 | −16..−6 | 20..45 | 0,0° |

- As 10 casas foram jogadas em sequência, com o leque esvaziando. Numa rodada anterior, em outra sequência, os números diferiram em até 2°.
- Extensão máxima do punho: **36°**. A faixa funcional do dia a dia é de ~40° de extensão (Ryu 1991).
- **O "punho quebrado" de 1,4 a 2,6 s** tinha duas causas, medidas e corrigidas:
  - no pouso, o punho chegava a 50–57° de extensão;
  - na volta, um bug mandava a pose do punho como se fosse a da pinça, e o braço ia aos limites.
- O tronco se inclina até 5° e torce até 6°.
- O cotovelo fica entre 37° (casa mais longe) e 118°.
- **Tempo:** planejar uma jogada (escolha da pegada e posturas-chave) leva 50–78 ms, uma vez, no começo da jogada. Executar custa ~0,5 ms por quadro.
- **Testes:** `npm test` (85) e `npm run typecheck` passam, mas os dois cobrem o motor (`src/`), não `remake/`. Para os personagens, a verificação é o build de desenvolvimento e as medições acima. O teste de fumaça do estúdio também passa sem erro no console: alcance com as duas mãos, jogada, poses T, zero e descanso, varredura de amplitude, comparação lado a lado, troca de postura e os dois corpos.

## 8. Estúdio e automação

`estudio.html` é uma bancada neutra:

- palco cinza com grade e mesa de teste;
- cadeira, quando sentado;
- câmeras de conferência, inclusive ortográficas;
- camadas de depuração: esqueleto, eixos, cápsulas, rastros das mãos, alvos, linhas antropométricas e malha transparente;
- teste de amplitude por articulação;
- tarefas de mesa;
- tabela viva das articulações.

**Automação:** `window.__STUDIO__`.

- O relógio manual é determinístico: `advance(s, passo)`.
- Funções disponíveis: `setBody`, `setTable({ seated, topFrac, standOff })`, `setMode`, `play({ kind: 'carta', from: 'leque', to, faceUp })`, `pose`, `setRom`, `sweep`, `setCompare`.
- `globalThis.__CHAR_DEBUG__ = 1` liga o registro da escolha de pegada e da postura do leque.

## 9. Pendências antes de levar para a mesa do jogo

- **Integração (não feita, de propósito):** `characters.js`, `duel.js` e `scene.js` não mudaram.
  - O jogo deve importar `chars/character.js`, chamar `setStance` com a mesa da cena (sentado) e trocar `R.opp.playCard` por `play({ kind: 'carta', … })`.
  - Ligar a `TaskHandle.done` às esperas do duelo.
- **Engasgo no início da jogada:** os 50–78 ms de planejamento podem custar 3–4 quadros. Dá para planejar durante o quadro anterior ou repartir o cálculo entre quadros.
- **Em pé, casa mais longe:**
  - o punho chega a 52° de extensão e o cotovelo quase estica (18°);
  - em pé o tronco ainda se inclina pouco (5°);
  - sentado, que é o padrão, isso não acontece.
- **Pronação na mulher, casa mais perto:** a pronação chega a 63–64° no pouso. Está dentro da amplitude (80°) e acima da faixa funcional (50°).
- **Leque:** fica pequeno e numa pinça lateral fechada. Vale conferir com o olho do autor antes da integração.

## 10. Referências

Números com fonte, por chave. As anotações completas da pesquisa estão nos comentários de `anatomy.js`, `body.js`, `joints.js`, `ik.js`, `hand.js` e `motion.js`.

- **Proporções:**
  - Drillis & Contini 1966 (via Winter, *Biomechanics and Motor Control of Human Movement*).
  - ANSUR II (Gordon et al. 2014), dados públicos: https://www.openlab.psu.edu/ansur2/
- **Amplitudes:**
  - AAOS (tabela em Hendriks et al. 2020).
  - Soucie et al. 2011 (normais por idade e sexo): https://stacks.cdc.gov/view/cdc/153156/cdc_153156_DS1.pdf
  - Neumann 2024 (punho): https://sites.uwm.edu/wihand/files/2024/04/01-Thursday-Neumann-Anatomy-and-Kinesiology-of-the-Wrist-Reviewing-the-Essentials-9647c935db580609.pdf
  - Rettig et al. 2015 (cintura escapular): https://bmcmusculoskeletdisord.biomedcentral.com/articles/10.1186/s12891-015-0840-7
  - Ludewig et al. 2009 (ritmo escapuloumeral): https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311
  - Fujimori et al. 2012 e Troke et al. 2005 (rotação da coluna).
- **Amplitude funcional:**
  - Morrey et al. 1981 (cotovelo e antebraço): https://europepmc.org/article/MED/7240327
  - Ryu et al. 1991 (punho): https://europepmc.org/article/MED/1861019
  - Palmer et al. 1985 (punho): https://europepmc.org/article/MED/3968403
  - Hume et al. 1990 (dedos).
- **IK e limites:**
  - Tolani, Goswami & Badler 2000: https://doi.org/10.1006/gmod.2000.0528
  - Kallmann 2008 (IK analítico com controle de postura).
  - Baerlocher & Boulic 2001 (limites em cone, swing–twist).
  - Kim, Li, Milutinović & Rosen 2012 (redundância do braço).
- **Torção e skinning:**
  - Kavan et al. 2007: https://users.cs.utah.edu/~ladislav/kavan07skinning/kavan07skinning.pdf
  - Ossos de torção na Unreal, na Unity (`lowerArmTwist`) e no Cascadeur.
- **Movimento:**
  - Flash & Hogan 1985 (mínimo solavanco).
  - Desmurget et al. 1996.
  - Jeannerod 1984 (abertura dos dedos no alcance).
  - Kaminski, Bock & Gentile 1995 e Rossi et al. 2002 (tronco no alcance).
  - Rosenbaum et al. 1990/2012 (end-state comfort).
  - Lasseter 1987 (princípios de animação).
- **Ergonomia:**
  - McAtamney & Corlett 1993 (RULA).
  - HSE, posturas: https://www.hse.gov.uk/msd/uld/art/posture.htm
  - Das & Grady 1983.
