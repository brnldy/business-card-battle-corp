# Estado do projeto

> Atualizado em 11/12/2026. Lido no começo de cada sessão de trabalho.

## Repositório unificado (23/11/2026) — github.com/brnldy/business-card-battle-corp
O projeto passou a viver neste repositório, juntando as duas frentes:
- **Daqui:** motor de regras + IA + simulador + testes (`src/`, `tests/`, `scripts/`), dados (`data/`), documentação (`docs/`), PDFs (`reference/`) e todos os arquivos do autor em resolução cheia (`assets-originais/`).
- **De lá:** o remake visual em three.js (`remake/`), com o visual Buckshot e o HUD em design system. É a cara oficial do jogo.
- **Ponte:** o remake usa o motor oficial (`remake/src/engine.js` e `cards.js` reexportam `src/engine`). Antes da troca, os dois motores foram comparados em 300 partidas (51.890 jogadas) e 10.730 previsões de ataque: nenhuma diferença.
- A previsão de ataque criada lá virou `src/engine/preview.ts`, com testes. As constantes de regra estão em `src/engine/rules.ts`.
- **Áudio:** as trilhas do autor são o padrão. Os efeitos gravados pelo autor tocam onde existe arquivo e os gerados por código preenchem o resto, sempre (a opção "Efeitos: gravados / gerados" saiu das configurações em 24/11). A opção "Trilha: original / gerada" também saiu, junto com a trilha gerada por código: a música é sempre a do autor.
- A versão Phaser e a 3D feita aqui (descritas abaixo) ficaram guardadas num ramo local, `historico-yugioro`, que não sobe para o GitHub. A estética oficial é a do remake.
- Regra de trabalho: tudo que fizermos sobe neste repositório.

### Personagens consertados e prontos para animar (11/12/2026)
Os rivais da mesa saíram de `scene.js` para **`remake/src/characters.js`** (corpo, rig, cabeças, roupas). Mesmos modelos da Quaternius (CC0), consertados:
- **Braços tortos, a causa:** o IK antigo partia da pose dos nós do arquivo (que é assimétrica, um quadro de animação), girava os ossos pelo caminho mais curto (torcendo o braço fora do plano do cotovelo) e usava um vetor de "pole" quase paralelo ao braço, então o cotovelo subia acima do ombro.
- **Rig novo (`Rig`):** os eixos de cada osso vêm da pose de bind (T-pose) gravada no arquivo; IK de dois ossos que dobra só no plano do cotovelo; mão orientada (dedos e palma); dedos e polegar que fecham; tudo com peso sobre as **24 animações do próprio arquivo** (Idle, Wave, Death, HitRecieve, Interact, Punch, Run…), tocadas por `rig.play(nome)`. Base para cutscenes antes e depois dos duelos.
- **Apoio na mesa medido na malha** (`rig.lowest()` + `plant()`): a altura das mãos é calculada pelos vértices já deformados, então mãos e mangas encostam no tampo sem atravessá-lo; na derrota, o quanto o tronco desaba é limitado pela borda da mesa. Mudou a pose? chamar `R.opp.plant()`.
- Correção no rig: o `AnimationMixer` do three só escreve num osso quando o valor muda; cada quadro agora parte da pose-base do quadro anterior (antes os canais parados da animação se perdiam).
- **Revamp visual:** mãos 14% menores (também na fila da rua e no estagiário do lobby); a Formal Woman ganhou mangas de terno e punho de camisa; barba, bigode, óculos e coque viraram cascas moldadas ao rosto (raio contra a malha da cabeça), em vez de caixas soltas; crachá preso ao osso do peito e TV ao da cabeça (acompanham o corpo); **derrota**: o rival desaba sobre a mesa, a cabeça tomba e as mãos escorregam para a frente.
- **Laboratório:** `http://localhost:5178/dist/personagens.html` (só no build de desenvolvimento): troca de look, câmeras (jogador, frente, rosto, lado, ¾, cima, costas), peso da pose e inclinação, aceno de cabeça, derrota, cartas na mão (o leque), jogar carta / baixar virada / efeito que some (escolhendo a casa 1–5), tocar qualquer animação do arquivo soltando a mesa e voltar. Gancho: `window.__LAB__`.

#### Rig refeito sem atalhos (11/12/2026, segunda rodada)
O rival agora **segura as cartas e joga com a mão**: o leque fica na mão esquerda (se adapta à quantidade e some quando a mão esvazia) e a direita tira a carta do leque, mostra e pousa na casa. O que mudou no rig (`remake/src/characters.js`):
- **Dedos pelas juntas certas.** No arquivo, o osso 1 de cada dedo é o metacarpo (nasce no punho, dentro da palma); os dedos dobram nos ossos 2, 3 e 4. O polegar tem base com dois eixos (aproximar do indicador e descer para a palma), meio e ponta. Poses em `HANDS` (espalmada, solta, aberta, pinça).
- **Pinça ("socket") medida na mão.** A carta fica entre a polpa do polegar e o lado do indicador dobrado. O polegar é resolvido numericamente para cada corpo até encostar no indicador (erro ≈ 0,02 em unidades do bind), e o socket é medido na mão já posada: posição e giro da carta presa saem dele, não de um deslocamento chutado.
- **Torção dividida.** Quanto a mão gira em torno do antebraço, 60% vai para o antebraço (como no corpo) e o resto para o punho, que tem limite de dobra (1,25 rad) e de torção (0,7 rad): a mão não "quebra".
- **Braço com folga.** O IK de dois ossos agora tem: clavícula que acompanha alcances longos (o ombro vai para a frente); um pole alternativo (cotovelo para baixo) quando o pole pedido fica na linha do braço; e uma função de folga: o plano do braço gira em torno do eixo ombro→punho o mínimo para o cotovelo ficar acima do tampo, o antebraço passar acima da borda e o cotovelo ficar fora do tronco (elipse em volta do eixo quadril→pescoço). Medido em todas as casas: nada do braço passa abaixo do tampo (pior caso −0,014, no descanso).
- **Ações por linha do tempo** (`R.opp.playCard({ card, to, faceUp, show, speed })`): quadros-chave da pinça (chegar por cima do leque, pegar, erguer, girar para mostrar, segurar, levar por cima da casa, baixar, soltar, sair e voltar), com promessas `taken`, `showing`, `shown`, `released`, `landed`, `done`. A carta presa segue a pinça medida depois do IK; solta, ela cai girando pela borda que encosta no tampo até a pose exata da casa. Mostrar e pousar são da mesma família de pose (o polegar fica sempre na face da carta): de face para cima, com a borda presa para o lado do rival, só mais ou menos inclinada. A armadilha vai de pé, de costas para o jogador, e deita para trás.
- **O corpo acompanha:** o tronco gira e só depois se inclina conforme a mão vai longe; a cabeça segue a mão que age; quando a mão direita leva a carta para o lado do leque, a esquerda sobe e recua para abrir caminho.
- **No duelo** (`remake/src/duel.js`): invocação, armadilha e efeito do rival usam a mão (`oppPlay`). Mudou o desenho: a carta do rival não voa mais até a câmera; ela é mostrada na mão dele, inclinada para o jogador, e o painel de detalhe mostra a carta como antes. Em defesa ele pousa a carta em pé e ela gira na mesa. Carta virada do rival fica com o topo para o lado dele (`Q_DOWN_OP`). Toda espera da mão tem prazo, então a linha do tempo nunca trava.

#### Mão de descanso e jogada polidas (11/12/2026, terceira rodada)
- **A mão repousada encosta de verdade.** `plant()` agora mede, por corpo e por lado, a curva de cada dedo e do polegar (bisseção nos vértices) até a ponta encostar no tampo; a palma (com os metacarpos) e o punho da manga também. Medido nos 3 corpos: palma, metacarpos, polegar e todas as pontas dos dedos a 0,012–0,015 do tampo (antes o dedo médio ficava a 0,086 e a palma a 0,034: parecia flutuar). A mão apoia um pouco mais do lado do mínimo, como a mão relaxada.
- **Abertura dos dedos** (`spread` nas poses de `HANDS`): no arquivo os dedos saem abertos em leque (T-pose); a mão de descanso e a solta os aproximam do médio (antes parecia um ancinho).
- **Jogada mais rápida e mais natural** (`playCard`): a mão chega à carta do leque de lado e um pouco acima da borda, com a pinça meio formada (antes subia acima do ombro e descia por cima, de mão escancarada); puxa a carta ao longo dela; pousa com a carta quase deitada (no máximo `pose.act.dropTilt` = 0,45 rad) e a solta um pouco acima do tampo, de onde ela cai deitando (antes a carta ficava a ~40° e a mão "cutucava" a mesa com o antebraço em pé); ao soltar, a pinça se desfaz sem abrir os dedos em leque e a mão sai girando para a pose de descanso (antes ficava pendurada). A carta mais nova do leque fica na ponta do lado da mão direita. Tempos: de ~4,1 s para ~2,9 s no ensaio (speed 1, do leque até a mão voltar); no duelo (`OPP_HAND_SPEED` 1,5 → 1,7, carta mostrada por 0,55 em vez de 0,9) do leque até a carta deitada na mesa caiu de ~2,3 s para ~1,45 s.
- **O cotovelo não salta:** quando a folga do braço deixa de pedir o giro do cotovelo (por exemplo, no primeiro quadro em que a mão sai do descanso), ele volta aos poucos (`SWIVEL_RATE`, 1,5 rad/s) em vez de cair ~0,2 num quadro; e a folga do cotovelo sobre o tampo subiu para 0,37 (dobrado, a ponta dele desce até ~0,36 abaixo da junta). Medido quadro a quadro nos 3 corpos, em todas as casas, virada e efeito que some: o pior ponto do braço fica a 0,006 abaixo do tampo (antes 0,023), punho e dedos sempre acima.
- **Laboratório com relógio manual:** `__LAB__.advance(segundos)` avança a simulação em passos fixos (para fotos quadro a quadro exatas; o render por software atrasa o relógio da tela) e `__LAB__.realtime()` volta ao relógio da tela.

#### Personagens reconstruídos fora do jogo (11/12/2026, quarta rodada)
Os personagens agora são montados do zero em **`remake/src/chars/`**, longe da mesa do jogo, e conferidos no **estúdio**: `http://localhost:5178/dist/estudio.html` (só no build de desenvolvimento). Especificação, medições e fontes em **`docs/PERSONAGENS.md`**.
- **Corpo:**
  - proporções do braço refeitas no bind (o braço do arquivo tinha metade do comprimento humano e a mão era grande demais);
  - ossos de torção no antebraço;
  - cápsulas de colisão medidas na malha.
- **Articulações e IK:**
  - articulações anatômicas com amplitudes e faixas de conforto de fonte (AAOS, Palmer, Ryu, Morrey);
  - braço por IK analítico com o giro do cotovelo escolhido por conforto;
  - tronco otimizado por sinergias, com custo de esforço.
- **Sentado por padrão:** cadeira e pernas por IK, tampo na altura do cotovelo.
- **Leque:** a postura do braço sai de uma busca direta nas juntas e acompanha o peito.
- **Jogada:**
  - a pegada de pegar e a de pousar são escolhidas em par (a carta gira na pinça no caminho);
  - a carta chega inclinada, é solta acima do tampo e cai deitando;
  - durante os movimentos, o giro do cotovelo e o punho são interpolados nas juntas, sem saltos.
- **Medido nas 10 casas:**
  - nenhum vértice da mão nem canto da carta abaixo do tampo;
  - extensão máxima do punho de 36° (antes chegava a 57°).
- **No jogo:** o rival do duelo já é o personagem novo (`remake/src/rival.js`, ver a seção seguinte). `?rival=antigo` abre o antigo.

#### Personagem novo na mesa do jogo (11/12/2026, quinta rodada)
O rival do duelo agora é o personagem de `remake/src/chars/`, montado por **`remake/src/rival.js`** (`createRival2`) com o mesmo contrato do antigo (`characters.js` continua lá; `?rival=antigo` abre o antigo e o laboratório `personagens.html` usa o antigo).
- **Na mesa:** sentado numa cadeira alta, com apoio para os pés, na escala da mesa (1 m = 7 unidades). O leque é "virtual": as cartas do jogo ficam na pinça esquerda. A cabeça (TV ou rosto) e o crachá vão nos ossos.
- **Leque:** em repouso fica em pé, com os versos para a câmera do jogador. Para jogar, a mão esquerda inclina o leque para trás e oferece a carta, sem acompanhar o tronco. A direita pega pela borda, leva, pousa inclinada e solta acima do tampo. Com a última carta, a esquerda volta para a mesa.
- **Mostrar a carta:** só na mão, e só quando a carta se desfaz ali. Carta que vai para a mesa se mostra na mesa (o detalhe abre quando ela sai do leque), e a jogada fica mais rápida.
- **Medido no jogo** (relógio falso, quadro a quadro, mão de 10 cartas → casa 5 e casa 1, e mão de 1 carta → casa 3, com a mulher):
  - erro da pinça ao pegar: 0,0 cm / 0° (antes: 23° a 93°, a carta ia torta ou flutuando);
  - tronco: no máximo ~10° (antes: 26° de inclinação e 29° de giro);
  - mão abaixo do tampo: 0 mm nas duas jogadas do leque cheio e 1,2 mm num quadro na do leque mínimo (antes: até 40 mm, o cotovelo raspava a borda ao girar);
  - punho: extensão máxima de 41–44° no pouso; pronação de 47–59°. Estão dentro da amplitude e acima da faixa funcional (~35° e 50°).
- **Pendências:** `docs/PERSONAGENS.md` §9. A principal é o engasgo de 50–78 ms no planejamento. Também: a cabeça fica acima da borda da tela na câmera do jogador, e a troca de mão do leque conforme o lado da casa (sugestão do autor) ainda não foi feita.

#### Braço na jogada: cotovelo que estica e punho alinhado (12/12/2026, oitava rodada)
O autor apontou na jogada da sétima rodada (leque mínimo, câmera do jogador): o cotovelo "parece quebrado" e a dobra do braço não muda com a posição da mão; até ~2,00 s a ação estava certa, depois o corpo todo se mexia e o punho dobrava antes do arremesso. Medido quadro a quadro (`DBG3` no harness de filmagem), o diagnóstico confirmou:
- o cotovelo ficava entre 91° e 127° do começo ao fim (nunca esticava) e, no descanso, 15 cm para fora do ombro ("asa");
- na soltura o punho dobrava 42–48° para trás, porque a soltura era uma pose da **carta** (deitada no ângulo da casa) e a mão se torcia para segurá-la, e porque a pegada era escolhida medindo o tronco inclinado do alcance do leque, enquanto o movimento já usava o tronco reto;
- o IK (`ik.js`) tinha **dois vales quase empatados** para a mesma mão: cotovelo debaixo do ombro com o antebraço pronado, ou cotovelo aberto e alto com o antebraço supinado; sem custo para o cotovelo ir para fora, caía no segundo.
Correções (`remake/src/chars/ik.js`, `tasks.js`, `motion.js`):
- **IK:** custo `elbowOut` para o cotovelo a mais de 6 cm para fora do ombro (o espelho do `elbowIn`).
- **Soltura = pose da mão** (`tossPose`): a pinça 8 cm acima do tampo, 3 cm antes da casa, de lado no máximo 8 cm para fora / 22 cm para dentro do ombro; palma para baixo virada para dentro (meia pronação), dedos para a casa levemente para baixo. A carta sai como estiver na pinça e deita no voo (o voo já girava a carta até o ângulo da casa); a pegada só escolhe para onde a carta aponta, sem sair de ponta-cabeça.
- O tronco volta ao neutro **junto com a mão**, no passo dela (nunca antes): quem leva a carta é o braço.
- **Descanso:** a mão direita 5 cm mais à frente na mesa (antebraço mais apoiado); o cotovelo fica 6 cm para fora do ombro (antes 15 cm), com 78° (antes 91°).
- **Medido no jogo** (leque de 1 → casa 2, câmera do jogador, 30 Hz): na soltura cotovelo **73°** (antes 92–100°; ao pegar a carta no leque continua ~124°, então a dobra agora acompanha a mão), punho 30° de pronação, 13° de flexão e 21° de desvio ulnar (antes 48° dobrado para trás), cotovelo debaixo do ombro; tronco a zero na soltura. Leque de 10 → casa 4 (do outro lado do corpo): cotovelo **63°** na soltura, debaixo do ombro e à frente, punho 32° de supinação e 24° de extensão. Tempos: leque de 1 igual à sétima rodada (quadros 48 → 58 → 69 → 77); leque de 10 dois quadros mais rápido (42 → 52 → 63 → 71, antes → 65 → 73). A carta termina na casa nos dois. Vídeos de antes e agora (câmera do jogador e lateral) entregues ao autor.
- **Não medido:** a flexão de 22° do punho no descanso (era 11°) — a mão pende um pouco sobre a mesa; o alcance ao leque (até 2,00 s) mudou pouco (o giro do cotovelo começa em 22° em vez de 52°).

#### Jogada rápida: o rival joga a carta e ela vai sozinha para a casa (11/12/2026, sétima rodada)
Depois do estudo de referências (`docs/REFERENCIAS_CARTEADO.md`: Capote, Liar's Bar e outros), o autor decidiu: são muitas jogadas por partida, então a ação tem de ser rápida e discreta; o segredo é **jogar a carta e ela preencher a casa sozinha**, sem a mão levá-la até o lugar; sem gesto de preparo; o leque pode ficar alto ou baixo conforme a situação. Aplicado no rival da quinta rodada (`remake/src/chars/tasks.js` `cardPlay`, `motion.js`, `rival.js`):
- **Jogar:** alcança a carta (0,45 s no ritmo do estúdio, antes 0,62), pinça (0,16, antes 0,24) e, **num gesto só e sem parar**, puxa a carta do leque ao longo dela e segue em curva até a soltura à frente do corpo (`tossPose`: um terço do caminho entre o ombro direito e a casa, no máximo 24 cm depois da borda, 9 cm acima do tampo), chegando lá ainda em movimento. A carta sai da mão e **voa sozinha** (`Performer.spawn`, em paralelo com a mão): cai até encostar no tampo e desliza freando até a casa, em 0,15–0,3 s pela distância. A mão segue 3,5 cm na direção do arremesso abrindo os dedos, para um instante e volta (0,42 s, antes 0,55). O olhar vai para o oponente durante o arremesso.
- **Fica igual:** a escolha da pegada pelo conforto (agora medida na soltura, mais perto do corpo, sem as inclinações de pouso), a carta presa na pinça, a mão esquerda oferecendo a carta. Mostrar a carta antes de pousar (só no estúdio) continua levando a carta até a casa.
- **Leque alto ou baixo:** a cada 3–8 s, parado e fora de uma jogada, o rival sorteia entre o leque alto (o de antes) e um baixo, perto da borda (`fanLo`, caixa 4–10 cm acima do tampo).
- **Medido no jogo** (relógio falso a 30 Hz, câmera do jogador, mesma cena da quinta rodada, do início da jogada até o rival ficar livre): leque de 10 → casa 4: **0,93 s (antes 1,94 s)**; pegar → carta na casa 0,43 s (antes 1,12 s). Leque de 1 → casa 2: **0,94 s (antes 1,94 s)**. A carta termina exatamente na casa (é código). Vídeos de antes e depois entregues ao autor.

#### Teste: rival da Quaternius com animação pronta + IK automático (11/12/2026, sexta rodada)
Teste pedido pelo autor ("era pra ser automático toda essa adaptação"), **fora do caminho padrão**: abre com `?duel&rival=quaternius`, **só no build de desenvolvimento** (o build de produção não embute os modelos `q_*`; sem eles o jogo volta ao rival novo). Código em **`remake/src/quat/`**, explicado em `docs/PERSONAGENS.md` §10.
- **Assets (CC0, Quaternius):** corpos Superhero Male/Female (de roupa íntima, por escolha do autor para o teste), cabelos do pacote e as animações UAL1/UAL2 (esqueleto de 65 ossos com nomes do manequim da Unreal). Empacotados por `node remake/tools/pack-quaternius.mjs` em `remake/assets/models/q_*.glb` (~7 MB).
- **Como funciona (o padrão da Unreal):** animação base sentada no corpo todo; **camada por braço** (Layered Blend per Bone) que toca o trecho de pegar do clipe `PickUp_Table` (espelhado para a mão direita, como a Mirror Data Table) num tempo controlado; **IK com curva de peso** que leva o ponto de pegada (medido no próprio clipe: entre polegar e indicador) ao alvo por uma trajetória de mínimo solavanco; **socket**: no instante em que a mão fecha, a carta guarda a pose em relação ao osso da mão e passa a segui-lo. Nada de pose de dedo escrita à mão.
- **Correções desta rodada:**
  - bug de aliasing em `qToR` (a rotação da mão saía nula): a carta e o leque só transladavam com a mão, sem girar junto. Corrigido; a carta agora acompanha a mão com erro 0;
  - segundo eixo da mão (preferência com peso) e cotovelo que escolhe sozinho o giro em torno da linha ombro–punho pelo punho neutro (abaixo do ombro, fora do tampo, velocidade limitada): a pinça passa a ser por cima da borda da carta, com os dedos descendo por ela (antes a carta ficava embaixo da palma);
  - mesa na altura ergonômica (assento + 28 cm; antes ficava 40 cm acima do assento, com o ombro a 18 cm do tampo);
  - pinça de pousar com o polegar embaixo e os dedos por cima (palma para baixo); mostrar = estender a carta sobre a mesa, inclinada para o jogador.
- **Correções da revisão independente** (depois do primeiro vídeo):
  - a mão reabria logo depois de fechar na carta e a levava aberta até a casa: o retorno de progresso do motor da pegada continuava rodando depois do fim e devolvia o clipe ao tempo da mão aberta. Agora só roda enquanto o motor anda; a mão fica fechada (tempo do clipe parado no ponto de pegada) até soltar;
  - `reach()` não sobrescreve mais o peso do segundo eixo nem o do cotovelo quando a chamada não os passa (o `release()` trocava o cotovelo de 0 para 1 no começo da volta);
  - `release()` só limpa o próprio motor; a camada antiga resolve a promessa pendente ao ser trocada ou largada;
  - mostrar sem casa e sem tempo de exibição resolve "showing"/"shown";
  - sem motor nem trava, o alvo do IK acompanha a mão animada; com o braço sem peso, giro e cotovelo voltam a zero.
- **Medido no jogo** (relógio falso, câmera do jogador, leque de 10 → casas 0, 2 e 4; leque de 1 → casa 2):
  - pegada: dedos·topo da carta = −0,72 (dedos descendo pela carta);
  - erro do IK no transporte: < 2 cm, com 3 cm num quadro do alcance;
  - ao soltar: a 0,3–1,0 cm da casa; normal 1° na casa 4 e 17–20° nas casas 0 e 2 (punho no limite de 35°); giro no plano da mesa de 38–64°, que o duelo assenta em ~0,3 s;
  - remedido depois das correções da revisão: os mesmos números.
- **Limitações:**
  - não há clipe gratuito de pegar sentado: o `PickUp_Table` (em pé) só dá a forma e o tempo da mão;
  - na casa do outro lado (4) o braço chega no limite do alcance;
  - ao mostrar, a carta fica de cabeça para baixo do ponto de vista do jogador;
  - a cabeça fica fora do quadro na câmera do jogador;
  - a troca de mão conforme o lado da casa ainda não foi feita.

### Arquivo de decks refeito (27/11/2026)
A tela "Decks e coleção" (`remake/src/lobbyui.js`, seção *arquivo*; estilos em `lobby.css`) virou três telas:
- **Meus decks:** os até 6 decks lado a lado, como pastas, cada uma com 3 cartas de capa, contagem, criaturas/efeitos e se está pronto. O deck do duelo tem a aba ★. Ações por pasta: Editar, Usar no duelo, Duplicar, Apagar. A pasta vazia cria deck **em branco** ou **montado automático**.
- **Editor:** coleção à esquerda (busca por nome/elemento/depto., filtro Criaturas/Efeitos/Armadilhas, "Só as que tenho", ordem por número/nome/ATQ/DEF/raridade) e deck à direita agrupado por tipo, com − e + em cada linha e em cada carta (clique põe, botão direito tira). Barra de composição, ATQ médio, quantas pedem sacrifício e todos os erros. **Grava sozinho** a cada mudança; "Desfazer alterações" volta ao deck como estava ao abrir. Esc volta para os decks. Linha em vermelho = o deck usa mais cópias do que você tem.
- **Coleção:** a mesma grade com busca e filtros, bolinhas de cópia (cheia = no deck, contorno = tenho, tracejada = não tenho) e atalho para a loja.
- A ficha da carta abre flutuando ao lado do mouse (vale também na loja), no lugar da coluna fixa de antes.
- Regras novas em `src/meta/meta.ts`, com testes: `duplicateDeck` e `autoFill` (completa até 40 só com a coleção: ~1 efeito a cada 5 cartas, no máximo 6 cartas de sacrifício, criaturas por ATQ+DEF e raridade).
- Correção: a janela do lobby descia quando o conteúdo passava da altura (linha da grade sem altura definida).
- Referências usadas: Hearthstone ("Complete My Deck", lista à direita), Legends of Runeterra (40 cartas/3 cópias, deck inválido pode ser salvo, carta que falta destacada) e a seleção de decks do Balatro (um cartão grande por deck, tudo à vista).

### Saves, animações, campanha e rivais (26/11/2026)
- **Saves em 3 gavetas** (`remake/src/save.js`): menu com *Continuar expediente*, *Novo jogo* e *Carregar*; no lobby, botão *Salvar / Carregar* (tecla S). Cada gaveta é uma empresa inteira (nome, cartas, PATRIMÔNIO, campanha). A gaveta em uso salva sozinha a cada mudança; *Salvar aqui* copia para outra gaveta. Salvar só no lobby (decisão do autor). O progresso antigo virou a gaveta 1.
- **Animações próprias das cartas** (`remake/src/cardfx.js`), em 3D low poly, só as aprovadas pelo autor: palma do Bruno, cruz do Paulo (em defesa), celular REC do Lucas, bocarra da Tênia, carimbo "FALTOU UM TCHAN!" da Thays, nuvem do Chat GPT, pilha AA descarregando e caneca de café. Saíram: olho da Duda, post do Filipe, ×2 do Ralph e etiqueta do pão.
- **Ar Condicionado no Talo** (`remake/src/frost.js`): a tela esfria e congela mais a cada turno do dono (4 níveis) e descongela ao contrário quando a carta sai. Usa as imagens de gelo do autor (`assets-originais/ui/1..4.png` → `remake/assets/img/FROZEN_1..4.jpg`) em modo *screen*, dentro do filtro de imagem.
- **Campanha de 30 batalhas** (`src/meta/campaign.ts`, `data/campaign.json`, 6 testes em `tests/campaign.test.ts`): 29 empresas fictícias sorteadas por Novo jogo + **O CONSELHO** como chefe na 30ª. 1–10: deck das suas cartas e IA que erra 22%; 11–20: decks do mercado; 21–29: decks temáticos e IA afiada (`SHARP_WEIGHTS` em `src/ai/ai.ts`); 30: deck mais forte achado pelo simulador e trilha do duelo mais lenta e grave. Derrota = tenta de novo. Recompensa ×1 / ×1,5 / ×2 / ×4. Calibragem em `docs/CAMPAIGN.md`.
- **Cutscene final: MARCAÇÃO.** `ui.ending()` mostra "[CUTSCENE FINAL · EM PRODUÇÃO]" quando a campanha termina; o autor vai mandar a ideia. Depois, a sala de reunião vira "reuniões livres".
- **Rivais da mesa** (hoje em `remake/src/characters.js → RIVAL_LOOKS`; ver 11/12/2026): sorteados a cada partida entre o cabeça de monitor e 7 pessoas de terno com o crachá da empresa: careca de barba preta (pele marrom), loiro sem barba (pele branca), cabelo preto de óculos (pele marrom clara), chanel ruivo (pele branca), cabelo preso preto (pele marrom), cabelo longo preto (pele marrom clara) e idoso de pele amarela, cabelo e bigode brancos. Mulheres usam o modelo Formal Woman (Quaternius, CC0, baixado de poly.pizza), mesmo esqueleto do Business Man. Careca = malha do cabelo escondida; chanel e preso = cabelo longo "cortado" na malha; barba, bigode, óculos e coque são peças low poly presas ao osso da cabeça.
- Ganchos de teste novos: `window.__STEP__(ms)` avança as animações sem a tela, `window.__CAMOVR__` fixa a câmera, `window.__R__.previewLook({...})` monta um rival avulso.

### Sons de interface (24/11/2026)
- O lobby e as janelas (abrir área, abas, filtros, configurações, registro) ganharam um som próprio, gerado por código: um "toc" abafado de pasta de papelão, curto e grave, com leve variação de altura para não cansar (`nav`; ao fechar, `navBack`, um tom abaixo). Antes usavam o som de escolher carta.
- O som de escolher carta (`CHOSING_CARD.mp3`) crescia devagar por ~0,3 s e soava arrastado. Agora toca só o trecho perto do pico, 25% mais rápido (~0,17 s). O arquivo original não foi alterado; o recorte fica em `FILE_SFX` (`from`, `to`, `rate`) em `remake/src/audio.js`.

### Correções de 24/11/2026
- **Tênia do Lucas:** o verme come as 3 cartas do topo do seu deck **para a sua mão** (antes iam para o Morto, leitura errada da carta). Com a mão no limite de 10, as que sobram ficam no deck. Efeito `drawSelf` em `data/cards.json`.
- **Pasta de CAIXA do rival** desceu (de 16 px para 60 px do topo) para a etiqueta vermelha/verde de dano/cura, que sobe por trás da pasta, não sair da tela.

### Lobby 3D (23/11/2026)
Entre o menu (a rua) e o duelo agora existe o **lobby**: a recepção da empresa por dentro, em 3D, no clima de escritório decadente, pós-apocalíptico e amaldiçoado. Cada área é um objeto clicável da sala (e também um atalho numérico na barra de baixo):

| Objeto | Área | O que faz |
|---|---|---|
| Porta dupla "Sala de reunião" | Duelo | Entra num duelo valendo, com o deck escolhido |
| Arquivos de aço | Decks e coleção | Pastas com os decks (até 6), editor com busca/filtros e "Completar automático", coleção com contador e ficha de cada carta |
| Máquina de benefícios | Loja | Pacotes (com abertura carta a carta), cartas avulsas, decks prontos e visual |
| Mural de cortiça | Metas do dia | 3 metas por dia que pagam mesmo na derrota |
| Prateleira de troféus | Conquistas | 17 conquistas, cada uma com bônus |
| Recepção (monitor de tubo) | Perfil | Nome da empresa, estatísticas, histórico de batalhas e visual (logo e verso das cartas) |
| Estagiário de caixa na cabeça | Treino | Partida contra uma IA que erra; não vale nada |
| Trituradora | Reciclar | Cópias além do limite viram PATRIMÔNIO |
| Quadro de luz | Configurações | A janela de configurações de sempre |

- **Regras e números:** `src/meta/meta.ts` (lógica pura, 16 testes em `tests/meta.test.ts`) e `data/meta.json` (preços, chances do pacote, kit do novato, decks prontos, metas, conquistas, itens de visual). A raridade de cada carta está em `data/cards.json`.
- **Telas:** `remake/src/lobby.js` (sala 3D), `remake/src/lobbyui.js` + `lobby.css` (janelas), `remake/src/cosmetics.js` (5 logos e 5 versos desenhados por código), `remake/src/save.js` (progresso no navegador, chave `bcbc:save`).
- **Economia:** começa com o kit do novato (40 cartas, 14 diferentes) e $3.000. Vitória paga o CAIXA que sobrou; derrota não paga; abandonar conta como derrota.
- **Rivais justos:** o deck do rival é sorteado **só entre as cartas que o jogador já tem**. Sem isso, o kit do novato vencia 11% das partidas contra rivais com as cartas raras; com isso, 59% (simulação de 300 partidas IA × IA).
- **Ficou de fora por decisão do autor:** o ranking em escada das 11 empresas (o rival segue sorteado).
- Para testar direto: `http://localhost:5178/dist/?lobby`.

### Cartas niveladas + carta 19 (23/11/2026)
- O autor reexportou as 18 cartas com valores mais baixos e quase todo custo zerado (só Chat GPT 2, Siamesas 1 e Thays 1). As cartas 13–16 trocaram de número: Paulo 13, Pão 14, Pilha 15, Café 16 (o ID segue o arquivo).
- Carta nova **BCB-019 Filipe, the Bear**: desvia o ataque para outra criatura de quem atacou (2 vezes na partida) e faz dupla com a Nath (+$100 ATQ/DEF para os dois). Detalhes em `docs/CARDS.md`.
- Os testes agora calculam a partir dos valores da carta (`ATK()`/`DEF()` em `tests/helpers.ts`), então rebalancear não quebra os testes. São 56 testes.
- Simulação #3 em `docs/BALANCE.md`: o problema do sacrifício acabou e as cartas ficaram niveladas, mas as partidas dobraram de duração (5% chegam ao limite de 60 turnos).

### Ajustes de 23/11/2026 (depois do primeiro teste no repositório novo)
- **HUD menor:** a interface crescia até 190% em telas grandes. Agora escala entre 80% e 125% conforme a tela, e os painéis, a ficha da carta, o menu de ação, a prévia de combate e as dicas ficaram mais compactos. Em Configurações → Tamanho da interface: Pequena / Média / Grande.
- **Ataques:** conferido no motor e na tela que cada criatura em ATQ ataca 1 vez por turno (a Nath, 2), como no GDD. Nada mudou.
- **Menu em 3D** (`remake/src/street.js`): a sede da Business Card Battle Corp. numa rua em ruínas, com letreiro no telhado, céu com redemoinho e números girando, janelas e postes que piscam, carros abandonados e uma fila de candidatos de terno (modelo Business Man com as animações Walk/Idle). A cada ~4,6 s o primeiro entra pela porta, a fila anda uma vaga e um candidato novo, com outras cores de terno, pele e cabelo, entra no fim, fora do quadro.


## Etapa 1 — Fundação ✅
- [x] Entrevista e plano aprovado
- [x] Repositório git, pastas de assets e referências em `reference/`
- [x] `docs/GDD.md` v0.1 (regras com itens **[CONFIRMAR]**)
- [x] `docs/CARDS.md` v0.1 + `data/cards.json` (18 cartas, habilidades em rascunho)
- [x] `docs/ASSETS.md` (o que entregar e onde)
- [x] Node.js v26.13.1 LTS instalado em `~/.local/node` (não está no PATH do terminal; ver nota abaixo)
- [x] Base Phaser 4 + Vite + TypeScript (estrutura do template `phaser-2d`) com cena de Galeria e testes (`npm test`)
- [x] 18 cartas em PNG em `public/assets/cards/full/BW_00NN.png` (ID BCB-0NN = número do arquivo)
- [x] 12 skills do game-creator em `.claude/skills/` (sem pixel art, 3D, Play.fun e vídeo)
- [x] Revisão do GDD e do CARDS.md com o usuário (GDD v0.2, CARDS v0.2), o que libera a etapa 2

## Etapa 2 — Motor de regras + IA ✅ (18/11/2026)
- [x] Motor puro e determinístico em `src/engine/` (types, rng, setup, stats, engine)
- [x] As 18 cartas implementadas a partir de `data/cards.json`
- [x] IA gulosa em `src/ai/ai.ts` (enxerga moedas e armadilhas ao simular: corrigir junto com os níveis de dificuldade)
- [x] 47 testes (`npm test`): regras gerais, cada carta, IA × IA
- [x] Simulador `npm run simulate -- 4000` → relatório em `docs/BALANCE.md`
- [x] Balanceamento #1: quem começa passa a comprar no 1º turno (51% de vitória). Status das cartas mantidos; sugestões de custo × força ficam em aberto no BALANCE.md
- Pendências que não bloqueiam: cartas 18HRS / Férias / Tiago Matte / Gustavo (o motor já tem os gatilhos), 2+ cartas para fechar 20 diferentes

## Etapa 3 — Duelo jogável com placeholders 🟡 primeira versão jogável (21/11/2026)
- [x] Mini-cartas montadas do template do autor (`src/game/cards/MiniCards.ts`): arte recortada da carta completa, nome, ATQ/DEF atuais (verde = bônus, vermelho = penalidade)
- [x] Mesa `DuelScene`: 5+5 casas por lado, deck, Morto, CAIXA, mão do oponente virada, zoom da carta e detalhes no painel da direita, registro da partida
- [x] Jogar com cliques: invocar em ATQ/DEF, escolher sacrifícios, efeitos com alvo, armadilhas viradas, trocar modo, batalha com escolha de alvo / ataque direto, encerrar turno (Esc ou botão direito cancela)
- [x] Mão com setinha (6 visíveis desde 22/11, revela ao passar o mouse) e os avisos de limite de mão do GDD §7.1
- [x] IA joga o turno dela com pausas; tela de vitória/falência com "Nova partida"
- [x] Fontes do autor (Apple Garamond, Roboto, Helvena) e verso da carta
- [x] Testes: partida completa no navegador sem erros; fluxos de sacrifício, alvo, ataque e Thays conferidos
- [ ] Decks ainda são sorteados (até 3 cópias): montador de deck é etapa 5
- [ ] Animações reais (comprar, invocar, combate, moeda) e estética Buckshot: etapa 4
- QA: `?autoplay=N` faz a IA jogar pelo seu lado nas primeiras N jogadas; `window.__DUEL__` expõe estado e jogadas legais

## Etapa 4 — Estética e animação 🟡 começou (22/11/2026)
- [x] Mesa pré-renderizada do autor como fundo (`TABLE.png`), seguindo o `TABLE-MARK.png`
- [x] Cartas do campo deitadas em perspectiva (Mesh2D + homografia por casa, `src/game/duel/CardMesh.ts`)
- [x] Pastas do CAIXA e etiquetas de dano/cura do autor (fundo branco recortado no jogo)
- [x] Trilha e 6 efeitos sonoros do autor, com volume equilibrado (`AUDIO` em Constants)
- [ ] Animações (compra, invocação, ataque, sacrifício, Thays, moeda): aguardando os GIFs/sequências do autor (PENDENCIAS §I)
- [ ] Filtro de tela (granulado/pontilhado), luz da luminária piscando, investidores ao fundo

## Reformulação 3D (23/11/2026) — Three.js
Decisão do autor: "3D de verdade" e tudo de uma vez. Referências: Buckshot Roulette × Severance (`docs/ART_DIRECTION.md`); UX validada contra os 12 card games mais jogados da Steam (`docs/UX_BENCHMARK.md`, `docs/UX_VALIDATION.md`).
- [x] Motor 3D próprio em `src/three/` (o Phaser saiu): palco com mundo em baixa resolução + filtro de tela (pontilhado PS1, cores reduzidas, granulado, vinheta, aberração, linhas) e camada nítida para a interface
- [x] Escritório gerado por código: escrivaninha de nogueira suja, mata-borrão com as casas impressas, luminária (luz e sombra reais), fluorescente falhando, parede com cartazes ("O CONSELHO ESTÁ SATISFEITO"), terminal CRT estilo MDR (registro + CAIXA), rival em silhueta com placa da empresa, investidores na escuridão, poeira no ar
- [x] Texturas procedurais (madeira, mata-borrão, papel, parede, carpete, metal, placas, moeda) e sons procedurais (zumbido fluorescente, tom de sala, papel, batida, carimbo, clique, moeda, impacto) somados aos arquivos do autor
- [x] Duelo: cartas 3D com arco, poeira, ataque com impacto, queima (sacrifício/destruição), moeda do Bruno em 3D, "FALTOU UM TCHAN!", etiquetas de dano/cura, alarme vermelho com CAIXA ≤ $2.000, câmera que respira e olha para o mouse
- [x] Menu (arte START_MENU), contrato de adesão (tela do nome, arte PLAYER_NAME_MENU_BG), galeria de cartas, configurações (volumes, velocidade, tremida, dicas)
- [x] Validação de UX rodada 1 (6 problemas corrigidos)
- Para testar: `?duel` vai direto à mesa; `?autoplay=N` faz a IA jogar por você; `window.__DUEL__` e `render_game_to_text()` para automação
- A mesa pintada `TABLE.png` e as marcações deixaram de ser usadas (a mesa agora é 3D); continuam no projeto como referência

## Próximas etapas
2. Motor de regras + IA, sem gráficos
3. Duelo jogável com placeholders
4. Estética e animação
5. Meta (empresa, ranking, loja, deck, save)
6. Áudio, acabamento, publicação
7. Online

## Decisões registradas
- ~~Phaser + Vite~~ → three.js + esbuild (remake, 23/11/2026). Motor em TypeScript.
- Motor de regras puro e determinístico em `src/engine/`, sem dependência do Phaser.
- Sem Strudel (licença AGPL). Áudio: arquivos do autor por padrão, sons gerados por código onde não há arquivo.
- As minis são montadas pelo jogo (template em branco + recorte da arte da carta completa).

## Como rodar
- Pelo Claude: servidor `remake-dev` em `.claude/launch.json` → http://localhost:5178/dist/ (rodar `npm run build` antes de mandar a alguém)
- No terminal: `export PATH="$HOME/.local/node/bin:$PATH"` e depois `npm test` / `npm run typecheck` / `npm run dev`
- Versão para mandar a alguém testar: `npm run build` → `BusinessCardBattleCorp.html` na raiz (um HTML só, com tudo dentro; abre com dois cliques, sem instalar nada e sem internet)
