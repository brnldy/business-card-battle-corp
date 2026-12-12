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
  - cotovelo levantado, cruzando o peito (mais de 5 cm para dentro do ombro) ou aberto em asa (mais de 6 cm para
    fora; oitava rodada — sem isso, para a mesma mão havia dois vales quase empatados e o IK caía no cotovelo
    aberto e alto, com o antebraço supinado);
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
  - **Oferecer a carta (numa jogada):** a mão esquerda para de seguir o tronco e vai para uma segunda postura, a de
    oferecer (`perf.fanPick`), enquanto a direita alcança. Depois que a carta sai, o leque volta a seguir o peito.
    - Sem isso o leque foge: o tronco gira para alcançar a carta, o leque gira junto e a mão direita persegue um
      alvo que anda (no jogo, 19 cm para a esquerda e 16 cm para baixo numa jogada da ponta do leque).
    - O alvo da mão direita é a carta presa à pinça esquerda de verdade, não a pose que o chamador informa (o jogo
      interpola as cartas e elas chegam atrasadas).
  - **No jogo:** em repouso o leque fica em pé (`fanFace = 0`, face na horizontal virada para ele), para a câmera
    do jogador ver os versos. Em pé assim nenhuma pegada da direita é confortável: o erro da pinça ao pegar ia de
    23° a 93° conforme a carta. Para pegar, a esquerda inclina o leque 29° para trás (`fanFace = 0,5` na postura
    de oferecer), e aí a pinça pega com erro de 0°.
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
- **Sequência no jogo (jogar, sétima rodada):** a mão não leva a carta até a casa.
  1. alcance (sai da mesa, gira no ar, chega acima da carta com a mão abrindo);
  2. pinça;
  3. num gesto só, sem parar: puxa a carta ao longo do leque e segue em curva até a soltura, chegando lá ainda em
     movimento; o tronco volta ao neutro no passo da mão. A soltura (`tossPose`, oitava rodada) é uma pose da
     **mão**, não da carta: pinça 8 cm acima do tampo e 3 cm antes da casa, palma para baixo virada para dentro,
     dedos para a casa, punho alinhado — o braço estica (cotovelo ~73° na casa da frente) com o cotovelo debaixo
     do ombro. A carta sai como estiver na pinça e deita no voo;
  4. solta: a carta voa sozinha (`Performer.spawn`, em paralelo), cai até encostar no tampo e desliza até a casa
     em 0,15–0,3 s;
  5. acompanhamento: a mão segue 3,5 cm abrindo os dedos e para um instante;
  6. volta ao repouso olhando o oponente.
- **Sequência ao mostrar antes de pousar (estúdio):** alcance, pinça, puxa, mostra, leva (a carta pivota na pinça),
  pousa, solta (abre só o necessário e sobe junto) e volta.
- **Repouso da mão direita:**
  - palma para baixo, um palmo além da borda (18 cm até o meio dos dedos; o antebraço apoia mais, e o cotovelo
    fica 6 cm para fora do ombro);
  - a altura sai da malha da mão relaxada naquela orientação (ponto mais baixo 2 mm acima do tampo), então ela pousa sem afundar nem flutuar.
- **Mostrar a carta na mão:** só quando ela não vai para a mesa (efeito que se desfaz na mão).
  - Mostrar "de pé, de frente para o oponente" pede girar a mão uns 180° em relação a como ela tirou a carta do
    leque (a face estava virada para quem segura), e nenhuma pegada chega lá.
  - Então a face fica entre "para cima" (α = 0) e "de pé" (α = 90°), com o topo para longe do oponente. O α sai da
    escolha da pegada, junto com ela: o mais perto de "para os olhos do oponente" que a mão alcança com conforto.
  - Carta que vai para a mesa se mostra na mesa: o jogo abre o detalhe quando ela sai do leque.
- **Cotovelo fora da mesa na varredura:** num trecho interpolado nas juntas o giro do cotovelo vai em linha reta. Logo
  depois de tirar a carta do leque o braço está dobrado e o círculo do cotovelo é grande, e girando cedo o cotovelo
  passava rente ao tampo (no jogo, até 4 cm abaixo da borda por 2 quadros). Antes de cada trecho a varredura é
  simulada. Se o cotovelo ou o antebraço passam a menos de 4,2 cm do tampo, o trecho procura, nesta ordem: girar o
  cotovelo mais tarde (com o braço já esticado), subir mais o caminho e trazer a postura de chegada para o lado da
  de saída.
- **Continuidade:** cada trecho parte da pinça onde a mão está de fato, não da última pose pedida. Se a pinça pegou
  a carta um pouco fora do planejado, a carta assenta na pegada planejada enquanto sai do leque.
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

## 9. No jogo (`remake/src/rival.js`)

- **Integrado:** o rival do duelo é o personagem novo (`createRival2`). O antigo continua em `characters.js` e
  abre com `?rival=antigo` (o laboratório `personagens.html` usa o antigo).
  - O contrato com o duelo é o mesmo do antigo (`holdCards`, `fanSlot`, `playCard` com `taken/showing/shown/released/landed/done`, `pose()`, `letGo()`).
  - O leque é "virtual": as cartas são as do jogo, posicionadas pela pinça esquerda (`fanSlot`).
  - Sentado numa cadeira alta, na escala da mesa (1 m = 7 unidades); a câmera do jogador é o "olho do oponente".
- **Medido no jogo (quadro a quadro, relógio falso, câmera do jogador):** ver `docs/STATE.md`.
- **Pendências:**
  - **Engasgo no início da jogada:** os 50–78 ms de planejamento podem custar 3–4 quadros. Dá para planejar
    durante o quadro anterior ou repartir o cálculo entre quadros.
  - **Cabeça fora do quadro:** na câmera do jogador a cabeça do rival fica acima da borda da tela.
  - **Leque em repouso:** o punho esquerdo fica em 44° de extensão para manter o leque em pé (a faixa funcional
    vai até ~35°). Desde a sétima rodada o leque alterna entre alto e baixo (perto da borda); o punho no leque
    baixo não foi medido.
  - **Troca de mão:** sugestão do autor, ainda não feita: jogar com a mão do lado da casa e passar o leque para a
    outra. Os dois lados já são simétricos no rig; falta a passagem do leque.
  - **Em pé, casa mais longe:**
    - o punho chega a 52° de extensão e o cotovelo quase estica (18°);
    - em pé o tronco ainda se inclina pouco (5°);
    - sentado, que é o padrão, isso não acontece.
  - **Pronação na mulher, casa mais perto:** a pronação chega a 63–64° no pouso. Está dentro da amplitude (80°) e
    acima da faixa funcional (50°).

## 10. Teste com a Quaternius (`remake/src/quat/`)

Teste do caminho "animação pronta + adaptação automática", no lugar da coreografia por caso. Abre com
`?duel&rival=quaternius`, só no build de desenvolvimento. Assets: `node remake/tools/pack-quaternius.mjs`.

- **`qbody.js`:** monta o corpo do pacote (Superhero Male/Female + cabelos) com as animações UAL.
  - Reaproveita o clipe no esqueleto do corpo pela rotação no mundo de cada osso a partir do repouso (T-pose).
  - Espelha clipes de um lado para o outro (`_l` ↔ `_r`, reflexão pelo plano do meio), como a Mirror Data Table da
    Unreal.
  - `sample(clip, t)` dá a pose de um instante.
- **`qagent.js`:** o agente. Nada aqui sabe de cartas. Por quadro:
  1. animação base;
  2. camada por braço (mão e dedos, ou o braço todo) tocando outro clipe num tempo controlado (a montage);
  3. efetor que segue o alvo por trajetória de mínimo solavanco, com arco e desvio da borda da mesa, e peso de IK
     que entra pela própria trajetória;
  4. tronco que ajuda além do alcance confortável;
  5. olhar;
  6. IK de dois ossos.
- **Eixos da mão no IK:**
  - um eixo pedido (na pegada, o eixo polegar–indicador de través à carta): o antebraço gira (até 110°, a
    12 rad/s) e o punho corrige o resto (até 35°);
  - um segundo eixo opcional, com peso (preferência, não obrigação), que o punho segue por desvio (até 30°).
- **Cotovelo:** gira em torno da linha ombro–punho procurando o punho neutro.
  - Busca o ângulo que a mão do clipe já tem com o antebraço, para que só girar o antebraço alinhe o eixo; com o
    segundo eixo, faz o mesmo para a direção dos dedos.
  - Prefere o cotovelo caído, nunca sobe acima do ombro nem entra no tampo, e tem velocidade limitada.
- **Medido no próprio clipe:** `learnGrab` (instantes de abrir e fechar, ponto e eixo da pegada) e `learnHold` (pose
  de segurar do `Driving_Loop`, usada no leque).
- **Socket:** `handPose` dá a pose do osso da mão no espaço do personagem. Quem segura guarda a pose do objeto em
  relação a ela no instante em que a mão fecha.
- **`qrival.js`:** o rival do duelo com o contrato de sempre.
  - O leque fica preso à mão esquerda.
  - A direita joga: abre a mão como no clipe e chega à borda de cima da carta, com os dedos descendo por ela;
    fecha (o trecho do clipe), prende a carta e tira do leque.
  - Para pousar: leva com a palma para baixo (polegar embaixo, dedos por cima) até a casa e abre a mão (o clipe de
    trás para a frente). O duelo assenta a carta.
  - Para mostrar: estende a carta sobre a mesa, inclinada para o jogador.
- **Medidas e limitações:** `docs/STATE.md` (sexta rodada).

## 11. Referências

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
