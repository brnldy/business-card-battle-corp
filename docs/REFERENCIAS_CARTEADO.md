# Referências de carteado: como os outros animam quem joga carta na mesa

> 11/12/2026. O estudo serve ao rival da **quinta rodada** (`remake/src/rival.js` + `remake/src/chars/`), não ao teste da Quaternius.
> Marcações: **[VI]** vi no quadro (fonte + tempo); **[LI]** li na fonte (URL); **[INF]** inferência minha; **[MED]** medido por script.
> Quando não achei algo, está escrito "não encontrei".
> As folhas de quadros e as notas completas estão em `/tmp/claude-0/s/721702076704/scratchpad/refs/` (`sheets/`, `notes/`, `vid/`). É uma pasta temporária: se for apagada, os links e tempos abaixo bastam para refazer quase tudo. A exceção são C-nube e L-s3, gravações de transmissão da Twitch que devem expirar (seção 11).

---

## 1. Fontes estudadas

Os códigos da primeira coluna são usados no resto do documento (ex.: "C-hero 1:15.77").

| Código | Jogo | Fonte | O que mostra | Baixado |
|---|---|---|---|---|
| C-hero | Capote | Twitch https://www.twitch.tv/videos/2858254761 (herozukyxd) | Truco 3v3 de dia: jogadas de Antenor e Lourdes, TRUCO da Bete, CORREU do Menor, roda de emotes | sim, trechos 0–400 s e 830–1010 s |
| C-guss | Capote | Twitch https://www.twitch.tv/videos/2863707592 (gussctenta) | Truco 2v2 à noite: jogadas do Betão e do Menor, mão do jogador, cadeia TRUCO→DOZE, vitória | sim, 0–705 s |
| C-nube | Capote | Twitch https://www.twitch.tv/videos/2953931703 (NubeGozzo) | Modo Capote: espera dos oponentes, recolher cartas, shot de penalidade. **VOD temporário (ARCHIVE), pode expirar** | sim, 380–560, 2900–3260, 4520–4880 s |
| C-bili | Capote | Bilibili https://www.bilibili.com/video/BV1se1jBPEBP | Versão EA contra bots | sim, 0–1100 s (apagado depois das folhas) |
| C-trailer | Capote | Launch Trailer, HLS da Steam (app 3345950, filme 257404084); arquivo `vid/capote_launch.mp4` | ~55 cortes em 60 s (ffmpeg scene > 0,2; com 0,3 são 34, com 0,15 são 59) [MED]: 5 jeitos de jogar carta, soco na mesa, leques, gestos | sim, 1080p30 |
| C-alan | Capote | Twitch https://www.twitch.tv/alanzoka/clip/StupidCovertElkBleedPurple-P5bL53v4QLnbzbIk | Primeira pessoa com shot | sim |
| C-luski | Capote | Twitch https://www.twitch.tv/luski_gamestudio/clip/ThirstyMoistClipsdadBudStar-TX2NX9DYiafAKxWJ | Cortes de câmera nas chamadas | sim |
| C-tt1 | Capote | TikTok https://www.tiktok.com/@luskigamestudio/video/7610561996811029781 | Animação da Lourdes no Blender (ação "Drink") | sim |
| C-tt2 | Capote | TikTok https://www.tiktok.com/@luskigamestudio/video/7600050490084199681 | "a gente tá desenvolvendo na Unreal" | sim |
| C-tt3 | Capote | TikTok https://www.tiktok.com/@luskigamestudio/video/7546262547352079672 | Gestos: jogar, coçar a cabeça, leque no rosto, dar de ombros | sim |
| C-tt4 | Capote | TikTok https://www.tiktok.com/@luskigamestudio/video/7488751231683300613 | Personagens em A-pose, poses com leque | sim |
| C-news | Capote | Notícias da Steam (GetNewsForApp 3345950, 23 itens; `notes/capote_news.txt`) | Patches que citam animação | lido |
| C-blog | Capote | https://www.luskigamestudio.com/novidades-blog/mesa12-novojogo e https://www.luskigamestudio.com/careers | Editor da Unreal; tamanho do estúdio (cidades em https://www.luskigamestudio.com/about-us) | lido |
| L-s1 | Liar's Bar | Bilibili https://www.bilibili.com/video/BV1GVCezyEk7 | Deck Remastered 1v1 contra Scubby: 9 jogadas medidas, revelação, revólver | sim, 720p |
| L-s2 | Liar's Bar | Bilibili https://www.bilibili.com/video/BV1vbkSzREwZ | Foxy: idle, jogada com as duas mãos, LIAR da coelha | sim |
| L-s3 | Liar's Bar | Twitch https://www.twitch.tv/videos/2954754635 (musaboru_) | Adversários humanos (corvo, raposa); Poker com revólver. **VOD temporário (ARCHIVE), pode expirar** | sim, trechos |
| L-s4 | Liar's Bar | Bilibili https://www.bilibili.com/video/BV1qfyQY8Er6?p=1 | Versão antiga (Bristle) | sim |
| L-sq | Liar's Bar | Twitch https://clips.twitch.tv/BlatantCrazyMushroomNerfBlueBlaster-16bicQGQym35YChB | Versão antiga: carta parada ~10 s | sim |
| L-ann | Liar's Bar | Announcement Trailer, HLS da Steam (filme 257054157); `vid/liars_announce.mp4` | Cinemático do Liar's Dice: copo, charuto, reações | sim |
| L-pok | Liar's Bar | Trailer Liar's Poker, HLS da Steam; `vid/liars_trailer_poker.mp4` | Empurrar fichas, soltar balas | sim |
| L-shots | Liar's Bar | 17 screenshots da Steam (`refs/shots/liars_00..16.jpg`) | Pegada do leque dos oponentes | sim |
| L-news | Liar's Bar | https://store.steampowered.com/news/app/3097560 e fóruns da comunidade (URLs na seção 3) | Remasters, bugs de animação | lido |
| PC | Poker Club | Trailers HLS da Steam (app 1174460) + clipes Twitch Lewis (https://clips.twitch.tv/PreciousSmoggySnoodBabyRage-nWwNNjkK7eNnmBeE), doublecards (seção 10, item 13) e road (https://clips.twitch.tv/DistinctKathishBaguetteBleedPurple) | Mão realista: pegar, levar de pé e tombar; aposta inclinada; idle | sim |
| PP | Papi's Playhouse | Gameplay Trailer HLS (app 3686410, 2º vídeo; o 1º é o Cinematic) | Rival com leque numa mão; arremesso de 0,5 s | sim |
| TB | Truco Bar | Trailer HLS (app 3355590) | Truco em boteco: leque, gestos, pouso rente à mesa | sim |
| CS | Card Shark | Reveal Trailer HLS (app 1371720) | 2D: poses de mão (pinça, leque, dar carta) | sim |
| PN | Poker Night at the Inventory / Poker Night 2 | Launch Trailer HLS (app 3897800, 1º vídeo; não o Announcement) + clipe https://clips.twitch.tv/TolerantToughShallotM4xHeh | Cartoon à mão: estalo de palma, olhar separado da mão | sim |
| HF | Hand of Fate 2 | Launch Trailer HLS (app 456670) | Cartas voam sem mão | sim |
| BR | Buckshot Roulette | Release Trailer HLS (app 2835570); https://godotengine.org/article/godot-showcase-buckshot-roulette/ | Mãos no escuro, sem antebraço | sim |
| YT | Capote e Cocomotion no YouTube | links na seção 10 | — | **não** (o YouTube pede login daqui; não contornei) |

Também ficaram de fora, por falta de vídeo baixável: o poker do RDR2 (Bilibili av933016837 deu HTTP 567) e GTA Online. Descartados por não mostrarem mão útil: Inscryption e mais ~20 jogos listados em `notes/similares_pesquisa.md`.

---

## 2. Capote: Truco e Boteco (referência principal)

### 2.1 Como foi feito

| Fato | Fonte |
|---|---|
| Motor: **Unreal Engine** | [VI] C-tt2 0:21.5–0:22.5 ("a gente tá desenvolvendo na Unreal"); [LI] opções `-dx11`/`-vulkan` em api.steamcmd.net/v1/info/3345950; apoio: [VI] C-blog, legenda "Screenshot do projeto na Unreal Engine" (o post fala de "Mesa 12", nome provisório de um jogo novo; [INF] que Mesa 12 seja o Capote) |
| Animação da **Lourdes**: keyframe à mão no Blender, por **@ariganimation** (a legenda do TikTok credita "O incrível processo de animação do @ariganimation"; [INF] provável freelancer, a conta tem posts de 2023 para outros clientes). Não há fonte para os outros personagens. [INF] pose a pose (blocking → polish): a narração só cita "blocagem" | [VI] C-tt1: Pose Mode, objeto `Lourdes_rig`, ação "Drink", controles `c_hand_ik.l`, `c_fist.l`, `c_eyebrow_full.l`; narração "Durante a blocagem, as poses foram fundamentais pra definir sua identidade corporal [...] Na mesa de cartas, os movimentos são decisivos." |
| Mocap | **não encontrei nenhuma menção** |
| Estúdio: 10 pessoas (a página não tem data), totalmente remoto; cidades Porto Alegre, Finlândia, São Paulo; publisher CriticalLeap | [LI] C-blog: careers ("atualmente com 10 pessoas", "Totalmente remoto"); cidades em https://www.luskigamestudio.com/about-us |
| Patches que citam animação | [LI] C-news: 05/12/2025 "Mouth movement polish (and first pass of lip sync)"; 24/01/2026 "card positions, popping eye" e, numa nota de **otimização de desempenho**, a hipótese da equipe ("Our hypothesis is that this should also eliminate some old bugs") de que isso elimine bugs antigos como personagens saindo da mesa e cartas voando (não é correção confirmada); 13/02/2026 "characters' hands no longer clip through objects"; 10/09/2026 "Adjusted the pacing of plays and animations", "face-down discarded cards no longer reveal their face during the animation"; 07/12/2026 (2.0.4) correção de **controle/interface**: no Truco com controle, quando há prompt de resposta, a mão **do jogador** sobe sozinha para mostrar as cartas ("your hand now rises on its own"), não é animação do oponente |
| Crítica | [LI] Noticias Caracol, Juan Carlos Baquero, 29/08/2026 (https://www.noticiascaracol.com/videojuegos/capote-resena-cartas-estrategia-y-caos-de-bar-rg10): "Las animaciones son sencillas, pero cumplen su función" |

[INF] Os nomes de controle seguem a convenção do Auto-Rig Pro (não confirmado). [INF] O corpo é keyframe, a carta depois de solta é código: as poses mudam em 1–3 quadros, as holds são limpas (sem ruído de mocap) e o mesmo clipe se repete igual entre jogadas.

### 2.2 A jogada do oponente (o caso do nosso rival)

**Antenor, carta aberta** — C-hero 1:14.55–1:16.23 [VI] (folhas `capote_gameplay_hero_antenor_joga_0114_30fps.jpg` e `_0115_30fps.jpg`; conferi a segunda)

| Tempo | Duração | O que acontece |
|---|---|---|
| 1:14.55–1:14.68 | — | Espera: leque nas duas mãos, no queixo |
| 1:14.72–1:14.82 | ~0,1 s | Baixa o leque até a barriga e olha as cartas |
| 1:14.82→1:14.88 | 2 quadros | **Troca brusca de pose**: o antebraço direito cruza o corpo (entre 1:14.83 e 1:14.87) e a mão encontra o leque no queixo. No mesmo instante o jogador dá zoom na câmera (1:14.85): parte da brusquidão percebida é da câmera |
| 1:14.88–1:15.60 | ~0,7 s | **"Pensar" em 3 subposes em degrau, e é nele que a carta sai do leque** (não é pose parada; as mãos trabalham). Cada subpose é segurada e a troca entre elas é rápida (~2 quadros); os olhos ficam no jogador: |
| 1:14.90–1:15.20 | ~0,3 s | (a) **pinça no queixo**: a direita pinça a carta no leque, junto ao queixo, do lado direito |
| ~1:15.23–1:15.37 | ~0,15 s | (b) **carta no peito**: a carta já saiu e está no centro do peito |
| 1:15.43–1:15.63 | ~0,2 s | (c) **carta na boca**: a carta sobe até a frente da boca; o tronco se inclina um pouco |
| 1:15.63–1:15.73 | ~0,1 s | Desce a mão e atira (a carta já está fora do leque desde (b)) |
| 1:15.77 | 1 quadro | **Solta no ar**, sem encostar na mesa. No mesmo quadro o 3♠ aparece na etiqueta e o contorno verde da casa surge |
| 1:15.80–1:16.03 | ~0,25 s | A carta voa em arco baixo e **vira de face no ar** até a casa; a mão fica aberta, em peteleco |
| até 1:16.23 | ~0,2 s | Volta à espera |

**Antenor, carta virada** — C-hero 3:13.85–3:15.20 [VI]: mesma coreografia, com as mesmas 3 subposes (pinça no queixo, carta no peito, carta na boca, 3:14.10–3:14.72) e 1,00 s do "olhar as cartas" à soltura, contra 1,05 s acima; a carta voa de verso ~0,27 s. [INF] Um clipe só de "jogar" por personagem; face e voo são resolvidos fora do corpo.

**Lourdes** — C-hero 6:03.90–6:04.50 [VI]: carta perto do rosto, palma para baixo; desce o braço (~0,15 s), solta rente à borda em 6:04.23 (quadro em que o 3♦ aparece na etiqueta); a carta **desliza e vira** até a casa (6:04.30–6:04.43); a mão volta ao colo em ~0,1 s e a cabeça vira para o parceiro. Descida → retorno: ~0,45 s.

**Menor** — C-guss 9:40.60–9:42.25 [VI]: ergue as cartas (~0,15 s), punho com as cartas no ombro (~0,2 s, 9:40.95–9:41.10), cruza os braços e pega a carta falando (~0,45 s), arremessa em 9:41.75 com os **dedos bem abertos**; segura a mão aberta ~0,15 s e volta. Total ~1,4 s. O 7♦ aparece na etiqueta ~0,1 s antes da soltura.

**No trailer** (C-trailer, ±1 quadro = 0,033 s) [VI]:
- Antenor (1.63–2.33): tira a carta do punho esquerdo (1.73–1.83, 0,10 s), leva a mão ao lado em "L" (1.86–2.03), solta no ar (~2.05), a carta voa ~0,15 s e pousa de verso; o indicador **continua apontando** (2.13–2.19) e a mão volta a agarrar o pulso (2.23–2.33). Total ~0,6 s; tronco parado, olhos no jogador. A carta mostra a face na mão e cai de verso — [INF] é o bug corrigido no patch de 10/09/2026.
- Bete (2.93–3.27): leque em pé só na esquerda, no peito; a direita fica rente à borda e dá um **peteleco** (~3.07); a carta voa ≤0,1 s e desliza para dentro do contorno verde; a mão já está no peito em 3.20.
- Lourdes (3.89–4.82): escolhe com as duas mãos no queixo; a direita desce (4.36), a palma **encosta na mesa** com a carta embaixo (4.46–4.59), arrasta ~0,07 s e solta (4.69); a carta para seco **onde a mão a deixou** (posição medida em 4.69–4.79), sem trajeto sozinha: aqui **a mão leva a carta até o lugar final**. Antes, escolhe de cabeça baixa, olhando as mãos (3.89–4.32). Peito → soltura: ~0,33 s.
- Kay (21.16–21.93): **tira a carta sem olhar**, falando com o Menor; pousa (21.33–21.60); a mão fica sobre a carta já pousada (21.46–21.69). O plano começa no corte de 21.15 com o gesto em andamento, então **não dá para medir** o início da mão nem dizer se ela soltou antes do alvo. O que se mede: o olhar desce para a mesa em 21.56, **~0,1 s depois de a carta encostar** (21.46); depois ela olha as próprias cartas (21.86–21.93).
- Bete (43.03–43.50): pinça entre polegar e indicador/médio, anelar e mínimo abertos (43.097); gira o punho e segura só pela quina; solta a **~5–10 cm da mesa** (43.297, estimativa); indicador aponta 2–3 quadros; a mão fecha em punho e recua.
- Uma carta salta de lugar em 1 quadro (2.900→2.933) sem animação entre os quadros. Não sei se é corte ou reposição.

**Resumo medido** [VI + INF]: o "pensar" dura 0,4–0,9 s (no gameplay) e **não é pose parada**: no Antenor é onde a carta sai do leque, em 3 subposes em degrau (pinça no queixo → carta no peito → carta na boca), cada uma segurada 0,15–0,3 s com troca rápida de ~2 quadros; a **ação física** final dura 0,3–0,6 s; na maioria dos lances a **carta termina o trajeto sozinha** em 0,1–0,3 s (arco, virada no ar ou deslize); follow-through com a mão aberta ou o indicador apontando por 0,07–0,2 s; retorno de 0,1–0,2 s. **Em 7 dos 9 lances que vi a mão solta antes da casa; a Lourdes do trailer arrasta com a palma até o lugar final; a Kay não dá para medir.**

### 2.3 Pegadas e leque [VI]

- **Duas mãos no queixo/peito é frequente no Capote**, como pose de "pensar"/escolher: Antenor espera com as duas mãos no leque, no queixo (C-hero 1:14.55–1:14.68); Lourdes escolhe com as duas mãos no queixo (C-trailer 3.89–4.32); Betão segura com as duas mãos no peito (C-guss ~0:51.0–0:51.4); Antenor com as duas mãos no peito (C-trailer 54.10–54.90).
- Leque **numa mão só**, no peito, no ombro ou no queixo, com 2–3 cartas abertas ~35° e os dedos no verso: é a pegada dos planos do trailer (Bete C-trailer 15.10–15.94; Kay 21.16) e a do Liar's. Menor com 5 cartas a ~70° (18.90–19.81; no Truco são 3, então [INF] plano montado).
- O leque "respira": gira alguns graus durante o plano (Menor, 18.90–19.81).
- Quem espera deixa as cartas **deitadas sob a palma, na borda da mesa** (C-trailer 18.33–18.80; screenshots `capote_0`, `capote_2`), ou escondidas no punho (Antenor 1.63).
- A mão livre tira a carta por **pinça** (polegar + indicador/médio) ou pega a carta inteira com a palma (Lourdes).
- Cartas grandes: altura parecida com o comprimento da mão (estimativa, C-trailer).

### 2.4 Gestos, reações e câmera [VI]

- **Bater na mesa** (Betão, C-trailer 21.96–22.96): antecipação de 0,27 s (punho acima da cabeça, cabeça para trás, grito); golpe em 1–2 quadros (22.26→22.29); as cartas da outra mão **pulam** com o impacto (22.36–22.49); pose segurada ≥0,45 s encarando a câmera. Bete (35.76–36.79) e Kay (37.63–38.54) usam [INF] o mesmo clipe de despencar sobre a mesa.
- **DOZE do Antenor** (C-guss 10:47.8–10:53): mergulha (0,25 s), fica de pé (0,15 s), carrega o braço acima da cabeça (0,3 s), golpe com borrão (10:49.55), segura debruçado (~0,6 s), careta e acomoda (~2 s).
- **TRUCO da Bete** (C-hero 4:36.37–4:38.87): corte com letterbox para plano frontal; bate o indicador na mesa (~0,65 s), mão aberta ("vem"), se debruça falando com lip sync; carimbo "TRUCO!" ~1,75 s.
- **CORREU do Menor** (C-hero 4:41.70–4:44.87): reação contida, pálpebras meio fechadas, braço cruza o peito com giro de desdém; ~3,2 s.
- Gestos curtos de espera: apontar com o braço reto, segurado 0,5–1 s (C-trailer 7.13–8.80, 40.13–41.03); mão no peito "quem, eu?" (8.93–9.63; 17.50–17.70); dedo levantado (6.13–7.03); revirar os olhos com o corpo parado (5.33–5.73); fechar um olho (16.20–16.40); tamborilar (36.84–37.57); beber ~1,7 s (26.19–27.89); coçar a cabeça e dar de ombros (C-tt3 0:10.5–0:13).
- **Espera** (C-guss 9:42.3–9:46.3): antebraços na mesa, mãos sobre as cartas, **só a cabeça vira** (9:42.97–9:43.97); o resto fica parado ~4 s.
- **Câmera**: primeira pessoa com grande angular; o drama das chamadas vem de corte + letterbox + etiqueta + push-in lento (~4 s) (C-guss 0:58–1:06; C-luski 0:13–0:14).
- **Vitória** (C-guss 5:57.25): corta para a dupla vencedora em pose fixa por ~8 s.
- **Recolher** (C-nube 78:44.47–78:44.93): todas as cartas viram, sobem e voam para o monte **sem mão**, ~0,45 s.

### 2.5 Mão do jogador [VI]

- Truco (C-guss 3:08.83–3:13.72): na vez, a mão sobe sozinha com as cartas; para jogar, **afunda e sai do quadro** (3:12.85), volta atirando a carta, que pousa em 3:13.18; fica ~0,4 s fora do quadro.
- Trailer (41.06–41.93): a carta do jogador **se desfaz em dither** e a carta surge na casa (41.39–41.49); a troca de pose da mão também é por dither (20.76–20.96). Isso corrige a nota inicial de que a mão levava a carta até a casa.

### 2.6 O que o Capote esconde ou simplifica

- Na maioria dos lances (7 de 9) a carta faz sozinha o trecho até a casa; a exceção é a Lourdes do trailer, que arrasta com a palma até o lugar final (a Kay não dá para medir). O recolhimento é inteiro sem mão.
- A interface confirma a carta no quadro da soltura (C-hero 1:15.77) ou ~0,1 s antes (C-guss 9:41.75).
- O mesmo clipe de "jogar" para carta aberta e virada; clipe de "despencar" compartilhado entre personagens; bots clones (C-bili).
- O trailer tem planos de ~1 s e só mostra o "tirar do leque" duas vezes, meio encoberto; um trecho é reaproveitado (32.70–34.68 = 52.22–53.93).
- A mão do jogador sai do quadro ou dissolve.
- [INF] Os patches (mão atravessando objetos, face aparecendo; carta voando só como hipótese da equipe numa nota de otimização) mostram que eles tiveram problemas parecidos com os nossos. Nenhum patch diz **como** resolveram (simplificação ou IK); qualquer leitura sobre isso é especulação.

---

## 3. Liar's Bar

### 3.1 Como foi feito

- **Motor: Unity** [LI] — README do Mirror Networking (biblioteca só para Unity): "Liars Bar … one of our largest showcase games of 2024" (https://github.com/MirrorNetworking/Mirror). Apoios: infobox da Wikipedia (https://en.wikipedia.org/wiki/Liar%27s_Bar), mods BepInEx/pasta `Liar's Bar_Data` (só vi o trecho do buscador; Nexus deu 403).
- **Estúdio**: Curve Animation, Ancara, fundado em 2014, vinha de animação para cinema/TV; Liar's Bar é o primeiro jogo completo [LI] https://gameworldobserver.com/2024/10/21/liars-bar-100k-ccu-steam-curve-animation-turkey-success. Tamanho da equipe: **não encontrei**.
- **Mocap ou keyframe: não encontrei.** [INF] Keyframe: poses "desenhadas", timing idêntico entre jogadas e personagens, nenhum ruído nas holds.
- **Refizeram as animações dos dois modos**, cada um uma vez: Dice (29/09/2025) e Deck (02/07/2026) [LI] https://store.steampowered.com/news/app/3097560: "Liar's Dice Remastered: All animations rebuilt from the ground up" (29/09/2025); "Liar's Deck — REMASTERED … Completely renewed animations" (02/07/2026).
- **Animação presa ao fluxo de jogo** [LI]: "game would stall if a player left during kill animations" (27/12/2024); "Fixed bullets floating in the air during Bristle's All-In animation" (08/01/2026).
- **A comunidade reclama de animação que trava o turno** [LI]: "the animation can take like 30 seconds", "The spoken bits can be played while loading the gun" (https://steamcommunity.com/app/3097560/discussions/0/599656544865446153/); "the firing of the gun … feels awfully delayed" (https://steamcommunity.com/app/3097560/discussions/0/599659549028416299/).
- Crítica [LI] PC Gamer (https://www.pcgamer.com/games/card-games/the-zootopia-russian-roulette-game-is-kind-of-a-bummer-to-play-but-its-fun-to-watch/): "All you have is a head to nod up and down"; "doesn't have a lot of ways for you to 'read' other players".

### 3.2 A jogada do adversário: um clipe só, rápido e sempre igual

**Scubby, "3 x Aces", medido a 15 qps** — L-s1 0:49.60–0:51.13 [VI] (folha `liars_gameplay_dog_B_3aces_15fps_0049p6.jpg`; conferi)

| Tempo | Fase | Pose |
|---|---|---|
| até 49.53 | segura | Leque de ~5 cartas em pé numa mão, peito/queixo; a outra mão na borda da mesa |
| 49.60–49.73 | alcance | A mão livre sobe por baixo |
| 49.80–49.93 | **"V"** | Passa por cima do leque com **indicador e médio esticados** |
| 50.00–50.13 | puxa | Pinça no topo e **puxa de lado** |
| 50.20–50.33 | mostra | Carta diante do peito, **dedos por cima, polegar atrás**; o leque já perdeu as cartas |
| 50.40–50.47 | engatilha | O punho gira e a carta fica **horizontal** |
| 50.53 | solta | A carta sai **chapada** |
| 50.60–50.67 | voo | Voa baixa até o monte |
| 50.73–50.87 | follow-through | Braço estendido, **palma para baixo, dedos abertos**, perto da mesa |
| 50.93–51.07 | recolhe | Dedos se curvam, braço recua |
| 51.13 | repousa | Mão na borda da mesa |

- Alcance → soltura ≈ **0,93 s**; ciclo até a borda ≈ 1,5–1,8 s.
- **Clipe idêntico** [VI]: em 9 jogadas (1, 2 ou 3 cartas) alcance → soltura ficou entre 0,8 e 0,95 s; as jogadas B (0:49.6) e K (4:50.0) coincidem quadro a quadro.
- **O que varia é a espera** com o leque erguido antes do gesto: 1,0–2,3 s (L-s1 1:08.13–1:09.8; 2:00.8–2:03.0).
- **Uma carta "?" só** no ar, mesmo com 2–3 cartas; o leque perde o número certo de cartas no puxão (5→2; 4→1). [INF] Cartas trocadas por um adereço genérico.
- O anúncio "N x Carta" aparece **no início do alcance** (L-s1 1:09.8).
- **Repouso e erguer**: fora da vez, as duas mãos na borda e o leque **deitado sob a mão** (L-s1 1:07.6–1:07.93; 3:20–3:28); na vez, em **2–3 quadros** o leque já está aberto e erguido (1:08.13), sem animação de abrir.
- Foxy (L-s2 6:48–6:52): leque numa mão só, na frente da boca; a outra mão apoiada no tampo, ao lado do revólver, até subir para tirar a carta; mão em garra por cima (6:50.4–6:50.5), **fecha os olhos ao mostrar** (6:50.9–6:51.0), solta ~6:51.2, palma aberta 6:51.3–6:51.5.
- Corvo humano (L-s3 14:11.7–14:13.5): o mesmo gesto dos bots. [INF] Humanos e bots usam a mesma animação.
- Versão antiga (L-s4 17:16.7–17:18.6; L-sq 0:22–0:36): mesma estrutura, mas a carta ficava parada ~10 s e a jogada era menos legível. [INF] O remaster ganhou legibilidade com "puxa, mostra, engatilha, atira".

### 3.3 Revelar, perder, reagir [VI]

- **Revelação sem mão** (L-s1 2:54.7–2:55.3): a carta sobe sozinha, gira e pousa com contorno verde, ~0,6 s.
- **Taunt** (L-s1 4:15–4:17): Scubby inclina o tronco para o jogador e ri logo depois da jogada dele.
- **Pego na mentira** (L-s1 3:39–3:56): ~7 s quase imóvel encarando o jogador; pega o revólver (3:46.5–3:47.25), sobrevive, volta ao repouso (~3:54.25).
- **Coelha** (L-s1 1:30.8–1:38): segura a arma junto ao ombro **sorrindo e encarando o jogador**, tiro em 1:37.0, cai de rosto. LIAR da coelha (L-s2 6:54.9–6:55.4): **fecha os olhos sorrindo**, depois **ergue o indicador**.
- **Rir do perigo do outro** (L-s1 ~3:03.7–3:06.7): Scubby ri de boca aberta enquanto o jogador está com a arma.

### 3.4 Idle [VI]

- Scubby (L-s1 3:20–3:28): muito contido; mãos na mesa, leque sob a mão, cabeça seguindo o jogador com ajustes pequenos.
- Foxy (L-s2 6:24–6:31.75): leque erguido; **semicerra os olhos** (6:26.5), **vira a cabeça** (6:27.5–6:28), **pisca** (6:29.5); piscadas também em 7:42.5, 7:46.5, 9:49.25.
- Trailer (L-ann, [MED]; trailer cinematográfico, 1 personagem, ~5 s): a cabeça do porco se mexe **em rajadas** de 0,3–1,2 s (29.1–29.6, 30.8–31.2, 31.4–31.8, 32.4–33.6), com 0,6–1,7 s entre os inícios, quase parada entre elas; **as mãos ficam presas ao copo** o tempo todo. Hold depois da batida do copo: 1,7 s quase imóvel (15.2–16.9).
- Batida do copo (L-ann 13.00–15.20): antecipação de 0,4 s, chacoalho em 3 ciclos idênticos de 0,32 s, batida em 15.08–15.12 com o maior pico de áudio em 15.12 [MED].
- Screenshots (L-shots): leque **baixo, rente à borda**, 2–5 cartas a 20–60°, a outra mão **sempre apoiada ou ocupada** (revólver, charuto, mesa). A Cupcake, de frente como o nosso rival, segura 3 cartas a ~45° rente à borda (`liars_03`).

### 3.5 O que o Liar's Bar esconde

- Um alvo só (o centro); a carta é atirada e desliza; a mão nunca pousa.
- O leque abre instantaneamente.
- Uma carta-procurador "?" no lugar de 1–3 cartas.
- Revelação e recolhimento sem mão.
- Rosto na jogada: só há **um exemplo** de olhos fechando ao mostrar a carta (Foxy, L-s2 6:50.9–6:51.0); o Scubby não aparece com o rosto no plano da jogada (L-s1 49.6–51.1 é close das mãos). Não é padrão comprovado.
- Nos trailers: charuto pego fora de quadro, copo some nas mãos, imagem congelada sob o texto (L-ann 23.48–25.64, 34.44–37.3 [MED]).

---

## 4. Outros jogos: o que cada um ensina

| Jogo | Lição | Fonte [VI] |
|---|---|---|
| **Poker Club** (UE4 [LI] godisageek, anúncio da Ripstone: "Built using Unreal Engine 4 and leveraging the latest technologies...", https://godisageek.com/2020/09/poker-club-coming-to-pc-and-consoles-later-this-year/; o site deu 403 na verificação; mocap: não encontrei) | O pouso realista é **baixo e curto**: pega (32.50–32.57), leva a carta **de pé, menos de um palmo acima da mesa** (32.60–32.87), **tomba em 2 quadros** (32.90–32.97), a mão desliza para trás sem levantar (33.00–33.23). ~0,9 s, tronco parado. Conferi a folha. | PC launch 32.30–33.27 |
| Poker Club | Casa longe = **inclinar o tronco**: ombros passam da borda, ~2,3 s | doublecards 26.0–28.3 |
| Poker Club | Idle **quase parado mas sempre com contato** (mão congelada 16 s perto da carta; mãos cruzadas na borda) | road 5–21; doublecards 5.5–10.2 |
| Poker Club | Esconde com **cortes de câmera** (carta erguida em 3 ângulos) | Lewis 12.6–13.3 |
| **Papi's Playhouse** | Exatamente o nosso layout: leque numa mão à frente do peito, a outra na mesa; arremesso girando em ~0,5 s da entrada da mão ao pouso | PP 9.9–10.9; 30.73–31.27 |
| **Truco Bar** | Rival com leque de 3 na barriga/peito e gestos de truco com a mão livre (palma aberta, mão erguida, indicador no rosto); pouso **rente à mesa** em ~0,25 s; **corte** esconde um pouso | TB 13.4–22.15; 12.40–12.47; 5.53→5.60 |
| **Card Shark** (2D) | Biblioteca de poses: pinça tirando carta do leque (~0,4 s), carta que **gira para deitar no trajeto** | CS 35.25–35.42; 32.07–32.57 |
| **Poker Night (Inventory/2)** | **Olhar separado da mão**: Tycho empurra fichas olhando o Heavy; estalo de palma ao largar as cartas | PN 46.4–47.3; 17.8–18.0 |
| **Hand of Fate 2** | Atalho de estilo: cartas levitam sem contato | HF 16.0–19.8 |
| **Buckshot Roulette** (Godot [LI]) | Mãos no escuro sem antebraço visível; o autor, falando especificamente das **algemas** (em vez de flutuarem, vem a mão do dealer): "a dealer's hand would come instead. It felt more grounded" ([LI] https://mobidictum.com/interview-with-mike-klubnika-developer-of-buckshot-roulette/). Não é uma regra geral sobre mãos | BR 12.0–12.4 |

---

## 5. Padrões comuns (o que todos fazem e nós não)

1. **Ritmo em dois tempos: espera variável + gesto fixo.** A personalidade mora na espera, de dois jeitos: no Liar's, pose segurada de 1,0–2,3 s com o leque erguido e depois o gesto inteiro (L-s1 1:08.13–1:09.8); no Capote, 0,4–0,9 s de "pensar" que **não é pose parada**: a carta sai do leque ali, em 3 subposes em degrau (pinça no queixo → carta no peito → carta na boca), cada uma segurada 0,15–0,3 s com troca de ~2 quadros (C-hero 1:14.88–1:15.60). O gesto final é curto e sempre igual (0,3–1,0 s até soltar). Nós temos um bloco único de ~1,8 s sem pose segurada (seção 6).
2. **Trocas de pose rápidas e holds limpas.** 2–4 quadros entre poses (Betão golpe em 1–2 quadros, C-trailer 22.26→22.29, sem mudança de câmera; subposes do "pensar" do Antenor, ~2 quadros; Liar's leque erguido em 2–3 quadros; Antenor 1:14.82→1:14.88, mas ali o jogador dá zoom no mesmo instante e parte da brusquidão é da câmera), depois a pose fica. Nada de deslizar devagar de uma pose para outra.
3. **Antecipação curta antes do gesto** (0,25–0,4 s): "V" de dedos sobre o leque (Liar's 49.80–49.93), juntar as mãos no peito (Capote, Betão), punho acima da cabeça (0,27 s), mão que abre e vem (L-ann 13.32–13.72).
4. **Follow-through segurado:** palma aberta para baixo ou indicador apontando por 0,07–0,3 s depois de soltar (Liar's 50.73–50.87; Capote 2.13–2.19 e 43.30–43.33; Menor 0,15 s).
5. **Na maioria das jogadas a carta sai da mão antes do alvo e termina sozinha.** Voo/deslize de 0,1–0,3 s, com virada no ar se for aberta. Vale para 7 dos 9 lances do Capote e para as 9 jogadas medidas do Liar's. Exceções: a Lourdes do trailer arrasta com a palma até o lugar final (C-trailer 4.46–4.69; a Kay não dá para medir); no realismo, Poker Club e Truco Bar pousam rente à mesa, mas **baixo e perto do corpo** (menos de um palmo de altura).
6. **Ninguém faz uma animação por casa e não vi ninguém levar a mão com IK até casas diferentes.** Um clipe por personagem; o código manda a carta para a casa certa. Casa longe: o realista inclina o tronco (Poker Club), o cartoon atira.
7. **Leque na altura do peito ou abaixo.** No Capote, pegar o leque com as **duas mãos** no queixo/peito é frequente como pose de "pensar"/escolher (Antenor C-hero 1:14.55; Lourdes C-trailer 3.89–4.32; Betão C-guss ~0:51.0); a pegada de **uma mão só com a outra apoiada** é a dos planos do trailer e a do Liar's (Foxy L-s2 6:48: leque numa mão, a outra no tampo). Peito/queixo só na vez ou "pensando"; em repouso, baixo ou deitado na mesa (Liar's L-shots; Capote C-trailer 18.33–18.80).
8. **Olha as cartas ao escolher; olha o jogador ou o parceiro durante o puxar/atirar.** Antenor baixa o leque e olha as cartas antes de pinçar (C-hero 1:14.72–1:14.82) e depois fica com os olhos no jogador (C-hero 1:14.88–1:15.77; C-trailer 1.63–2.33); Lourdes escolhe de cabeça baixa olhando as mãos (C-trailer 3.89–4.32); Kay tira a carta olhando o Menor e o olhar desce ~0,1 s depois de a carta encostar (C-trailer 21.46→21.56; o início da mão não é medível, plano começa no meio do gesto); Tycho empurra fichas olhando o Heavy (PN 46.4–47.3). Poker Club olha a carta (realismo).
9. **Corpo quase parado durante o gesto; o tronco só vai quando precisa** (Antenor 1.63–2.33 "tronco quase parado"; Poker Club 32.33–33.23).
10. **Idle: pose fixa + cabeça em rajadas + pálpebras.** Rajadas de cabeça de 0,3–1,2 s, com 0,6–1,7 s entre os inícios (L-ann [MED]; trailer, 1 personagem); piscadas e semicerrar (L-s2); só a cabeça vira (C-guss 9:42.97–9:43.97).
11. **Reações e gestos curtos de personalidade, fora da jogada:** apontar, mão no peito, dar de ombros, rir, inclinar para o jogador, bater na mesa. As longas (revólver, chamadas) só fora do turno ou com a câmera cortando.
12. **A interface confirma a carta no quadro da soltura** (Capote) **ou no início do gesto** (Liar's).
13. **Esconder o difícil:** cortes, carta-procurador, carta que se move sozinha, dither, mão no escuro.

---

## 6. Diagnóstico do nosso rival frente às referências

Números do código atual (quinta rodada). Na mesa do jogo o rival joga a `speed × 1,7` (`duel.js:31`, `OPP_HAND_SPEED = 1.7`); os tempos abaixo já estão divididos por 1,7 (`tasks.js:438–563`).

| Fase (tasks.js) | Duração no jogo |
|---|---|
| 1. alcance até acima da carta (linha 440) | 0,36 s |
| 2. desce e fecha a pinça (463) | 0,14 s |
| 3. puxa do leque (483) | 0,15 s |
| 6. leva até acima da casa (511) | 0,50 s |
| 7. pousa, desacelerando (514) | 0,19 s |
| 8. solta e a carta cai (525–527) | ~0,14–0,21 s (queda física) |
| 9. volta ao descanso (560) | 0,32 s |
| **Total** | **~1,8 s**, antes disso 0,78 s de "pensar" (`duel.js:131`) |

| # | Nós fazemos | Eles fazem | Fonte |
|---|---|---|---|
| D1 | **Sete trechos que começam e terminam com velocidade zero.** Todos usam o mínimo solavanco `mj` (`motion.js:26`, `pathPoint` em `motion.js:395`), então a mão para 6 vezes em 1,8 s e cada trecho tem a mesma curva em sino. É o "rígido/robótico". | Dois estilos, os dois sem o sino lento repetido. **Liar's: gesto contínuo** de "V → pinça → puxa → mostra → solta" sem paradas, com pose segurada só antes (espera) e no follow-through. **Capote: pose a pose em degrau**: do alcance à soltura (~0,95 s, C-hero 1:14.82–1:15.77) passa por 3 subposes seguradas 0,15–0,3 s cada (pinça no queixo → carta no peito → carta na boca), com trocas de ~2 quadros, e só então desce e atira (0,14 s). | Liar's L-s1 49.60–50.53; Capote C-hero 1:14.82–1:15.77 (subposes 1:14.90–1:15.63) |
| D2 | O corpo **não faz nada** durante os 0,78 s de "pensar" (só o rosto de TV recebe `uThink`, `duel.js:1055`). | O "pensar" é legível e tem trabalho de mão. Capote: as 3 subposes em degrau em que a carta sai do leque (Antenor), ou carta no queixo numa mão (Betão). Liar's: pose segurada com o leque erguido. | Capote C-hero 1:14.88–1:15.60, Betão C-guss 0:49.0–0:50.2; Liar's L-s1 1:08.13 |
| D3 | A mão **leva a carta até a casa** (0,50 + 0,19 s) e solta a carta inclinada, com a mão a ≥8 mm do tampo (`tasks.js:378, 401–402`), com IK até cada uma das 10 casas. | Em 7 de 9 lances do Capote e em todos os do Liar's a mão solta antes; a carta voa/desliza 0,1–0,3 s. A exceção (Lourdes do trailer) arrasta com a palma no tampo até o lugar final, perto do corpo. No realismo, pousa baixo e perto do corpo. | Seção 5 item 5 |
| D4 | **Sem antecipação**: o alcance sai direto do descanso. | 0,25–0,4 s de antecipação ("V", mãos juntas). | Liar's 49.80; Capote Betão |
| D5 | **Sem follow-through**: ao soltar, a mão abre 60% e sobe 3 cm (`tasks.js:537`) e já volta. | Palma aberta ou indicador apontando, segurado 0,1–0,3 s. | Liar's 50.73–50.87; Capote 2.13–2.19 |
| D6 | **O olhar segue a mão**: olha a carta no alcance (`tasks.js:449,458`) e a casa no transporte (511). | Olha as cartas ao escolher; olha o jogador ou o parceiro durante o puxar/atirar; a mesa só depois (Kay: ~0,1 s depois de a carta encostar; caso único, sem início da mão medido) ou nunca. | Capote C-hero 1:14.72–1:15.77; C-trailer 3.89–4.32, 21.46→21.56, 1.63–2.33 |
| D7 | **Leque em pé, 11–20 cm acima do tampo e 20–33 cm à frente do tronco (`perf.fanBox`, `rival.js:84`), o tempo todo** (`fanFace = 0`; `fanOn` depende só de `st.want > 0`, não da vez), com o punho esquerdo a 44° de extensão (`PERSONAGENS.md` §9). | Em repouso o leque desce ou deita na borda; só sobe na vez, em 2–3 quadros. | Liar's L-s1 1:07.6–1:08.13; L-shots |
| D8 | **Cabeça em seno contínuo** (`duel.js:1063`: `sin(t·0,7)`, `sin(t·0,43)`, `sin(t·0,31)`) e respiração/balanço contínuos (`motion.js:238–241`). Tudo se mexe sempre, um pouco. | Corpo parado, cabeça em **rajadas** (0,3–1,2 s, com 0,6–1,7 s entre os inícios; trailer, 1 personagem), piscadas. | L-ann 28.3–34.4 [MED]; C-guss 9:42.3–9:46.3 |
| D9 | O rosto de pessoa **não pisca** (o `uBlink` de `duel.js:1056` só é lido no shader do rosto de TV, `characters.js:1140`). | Piscadas, semicerrar, fechar os olhos ao mostrar a carta. | L-s2 6:26.5, 6:29.5, 6:50.9 |
| D10 | **Uma jogada só**, sem variante por casa nem personalidade. | Cada personagem tem a sua (peteleco, deslize com a palma, arremesso de dedos abertos); a casa longe muda a postura (tronco). | Capote seção 2.2; Poker Club doublecards 26.0 |
| D11 | **Nenhum gesto ou reação** fora da jogada (só aceno de cabeça `oppNod`). | Apontar, mão no peito, rir, inclinar para o jogador, bater na mesa. | Seção 2.4, 3.3 |
| D12 | A **cabeça do rival fica acima da borda da tela** na câmera do jogador (`PERSONAGENS.md` §9). | O rosto é onde mora a atuação; está sempre no quadro. | Capote C-hero 1:14–1:16; Liar's L-s2 6:24 |
| D13 | **Planejamento de 50–78 ms** no primeiro quadro da jogada (engasgo, `PERSONAGENS.md` §9), porque a pegada é otimizada até a casa. | (Eles não planejam: clipe fixo.) | [INF] |
| D14 | Mostrar a carta (efeito): face entre "para cima" e "de pé", topo para longe (`PERSONAGENS.md` §5). | Carta diante do peito, polegar atrás, face para a câmera ~0,13–0,3 s; Foxy fecha os olhos (um exemplo só). | Liar's 50.20–50.33; L-s2 6:50.9 |

O que já está **certo** e não deve ser perdido: pegada sem erro na pinça (0,0 cm/0°), mão sem atravessar a mesa (0–1,2 mm), punho dentro da amplitude, carta presa à pinça como socket, oferecer a carta com a mão esquerda (`fanPick`). As referências mostram que esses problemas aparecem também no Capote: mão atravessando objetos corrigida em patch (C-news 13/02/2026); carta voando só como hipótese da equipe numa nota de otimização (C-news 24/01/2026).

---

## 7. Aprendizados da rodada Quaternius

### Valem para o rival da quinta rodada

1. **Separar forma de contato.** O padrão da Unreal (pose/clipe dá a forma; IK com **curva de peso** só corrige o contato) é o mesmo que as referências indicam: o Capote anima à mão (C-tt1, ao menos a Lourdes) e, na maioria dos lances, deixa a carta para o código. No nosso rival, a forma hoje sai inteira do otimizador. Aplicação: poses-chave escritas (como as do Liar's e do Capote) para o corpo e a mão; o IK entra com peso só onde há contato de verdade (pinça na carta do leque, mão de descanso na mesa).
2. **Evento marcado no clipe.** `learnGrab` media no clipe o instante de fechar a mão. Aplicação: marcar no gesto o quadro de soltura e disparar ali a etiqueta/detalhe e o voo da carta (Capote C-hero 1:15.77, mesmo quadro).
3. **Socket no instante em que a mão fecha.** Já existe na quinta rodada (`e.held` em `tasks.js:474`); a Quaternius confirmou que é o jeito certo. Manter.
4. **Espelhar L ↔ R.** Serve para a pendência de troca de mão do leque (§9 do PERSONAGENS.md): as poses-chave do gesto são escritas para um lado e espelhadas.
5. **Velocidade limitada / mola no cotovelo** (`qagent`, `springV`): útil para suavizar o pós-troca de pose rápida sem voltar ao sino lento.

### Não valem

1. **Clipes genéricos em pé** (`PickUp_Table`): não há clipe gratuito de pegar sentado; a forma não casa com a mesa (STATE.md, sexta rodada, "Limitações").
2. **Agente que "não sabe de cartas".** As referências fazem o oposto: um gesto específico de carta por personagem, com poses desenhadas para a carta.
3. **Levar a carta pelo ar até a casa com a palma para baixo e abrir em cima.** Nenhuma referência faz isso (a única que leva a carta até o lugar final, a Lourdes do trailer, arrasta com a palma **no tampo**, perto do corpo); deu 17–20° de erro de normal nas casas 0 e 2 e giro de 38–64° que o duelo teve de assentar (STATE.md).
4. **Mostrar estendendo a carta sobre a mesa** (ficou de cabeça para baixo para o jogador).
5. **Os corpos Superhero** e o esqueleto UAL: não resolvem nada do que falta (ritmo, pose, olhar).

---

## 8. Plano de aplicação no rival da quinta rodada (priorizado)

Tudo em `remake/src/chars/tasks.js` (`cardPlay`, `restMove`), `remake/src/chars/motion.js`, `remake/src/rival.js` e, onde dito, `remake/src/duel.js`. Cada item tem uma métrica de aceite medida no jogo com o relógio falso a 30 Hz, câmera do jogador, leque de 10 → casas 0, 2 e 4, e leque de 1 → casa 2 (o mesmo protocolo de `docs/STATE.md`).

### P0 — ritmo e soltura (resolve o "rígido")

| # | Mudança | Observação que justifica | Aceite |
|---|---|---|---|
| 1 | **Acabar com o sino repetido, em um de dois estilos** (escolher por personagem). **(a) Contínuo (Liar's):** fundir alcance + pinça + puxar num trecho só com poses-chave intermediárias (passa pelo "V" de dedos sobre o leque) e um único perfil de velocidade; idem puxar → mostrar/engatilhar → soltar. Só duas paradas permitidas: pose de "engatilhar" (≤0,1 s) e follow-through. **(b) Pose a pose em degrau (Capote):** a carta sai do leque dentro do "pensar" (P1-7) por subposes seguradas (pinça no queixo → carta no peito → carta na boca) com trocas rápidas de ~2 quadros; depois desce e atira num trecho só. | (a) Liar's L-s1 49.60–50.53 (0,93 s sem parar); (b) Capote C-hero 1:14.82–1:15.77 (~0,95 s: 3 subposes de 0,15–0,3 s em 1:14.90–1:15.63, descida e soltura em 0,14 s) | Aceita qualquer um dos dois estilos. **(a) Contínuo:** velocidade da pinça > 5 cm/s em todo quadro entre o início do alcance e a soltura, exceto no máximo 2 janelas ≤0,1 s; alcance → soltura entre 0,6 e 0,95 s. **(b) Degrau:** holds de 0,15–0,3 s (punho < 5 cm/s) separados por trocas de ≤0,1 s (≤3 quadros a 30 Hz), sem transição lenta entre poses; alcance → soltura entre 0,6 e 1,0 s. |
| 2 | **Soltar antes da casa é o padrão; a carta termina sozinha.** A mão solta numa região de soltura à frente do corpo (15–25 cm da borda, 5–10 cm acima do tampo), com a carta horizontal ("engatilha"); a carta faz um arco baixo com sombra até a casa em 0,15–0,3 s, gira de face no ar se for aberta e desliza 0,05–0,1 s. No padrão, remove os trechos 6 e 7 (0,69 s) e o IK até cada casa. **Exceção: a variante de deslize (P2-13, Lourdes) exige a mão no tampo até o lugar final**, ou seja, contato com IK numa região perto do corpo (não IK até qualquer das 10 casas). | 7 de 9 lances do Capote soltam antes: C-hero 1:15.77–1:16.03 (0,25 s, vira no ar); C-trailer 2.06–2.23 (0,15 s); Liar's 50.53–50.67; Bete solta a 5–10 cm (C-trailer 43.297). Deslize até o lugar final: Lourdes C-trailer 4.46–4.69 | Soltura: voo de 0,15–0,30 s; a carta chega à casa com erro 0 (é código); nenhum vértice da mão abaixo do tampo (mantém 0 mm); a mão nunca passa da metade do caminho até a casa mais longe. Deslize: a palma fica no tampo (0–1,2 mm, sem atravessar) até soltar no lugar final, e só em casas da região perto do corpo. |
| 3 | **Carta virada não mostra a face.** No voo e na mão, a normal da face de uma carta `faceUp = false` nunca aponta para a câmera do jogador. | Bug corrigido no Capote (C-news 10/09/2026; visível em C-trailer 1.997) | Ângulo entre a normal da face e a direção da câmera > 90° em todos os quadros de uma jogada virada. |
| 4 | **Follow-through segurado.** Depois de soltar, palma para baixo e dedos abertos (`SHAPES.open` com abdução maior) segurados 0,15–0,3 s; variante: indicador apontando a carta por 2–3 quadros. | Liar's 50.73–50.87; Capote 2.13–2.19, Menor 0,15 s | Velocidade do punho < 5 cm/s por 0,15–0,3 s logo após a soltura; abertura dos dedos ≥ a de `SHAPES.open`. |
| 5 | **Retorno curto.** Volta ao descanso em 0,2–0,3 s (hoje 0,32 s) começando com aceleração rápida (não sino simétrico). | Capote 0,1–0,2 s; Liar's 50.93–51.13 | Duração do retorno ≤0,3 s; ciclo total (antecipação → descanso) ≤1,5 s a `speed = 1`. |
| 6 | **Antecipação.** 0,25–0,35 s antes do alcance: a mão direita sai da mesa e vai ao topo do leque com indicador e médio esticados (pose "V", nova em `hand.js`), enquanto o leque sobe ao peito. | Liar's 49.80–49.93; Capote Betão (mãos juntas no peito) | Pose "V" visível na câmera do jogador por ≥2 quadros; duração 0,25–0,35 s. |

### P1 — espera, olhar e repouso (resolve o "sem vida")

| # | Mudança | Observação | Aceite |
|---|---|---|---|
| 7 | **"Pensar" legível** durante o `scheduleAI` (`duel.js:128–138`), no estilo escolhido em P0-1: o leque sobe ao queixo em ≤0,2 s. **Degrau (Capote):** o "pensar" não é pose parada, é onde a carta sai do leque: a mão direita pinça no queixo → leva a carta ao peito → leva à boca, cada subpose segurada 0,15–0,3 s com troca de ~2 quadros; depois vem só a descida e o arremesso. **Contínuo (Liar's):** leque erguido e segurado; o gesto inteiro vem depois. Cabeça inclina; olha as cartas ao escolher e depois o jogador. Aproveitar a espera para **planejar a jogada** (tira o engasgo de 50–78 ms do primeiro quadro, D13). | Capote C-hero 1:14.88–1:15.60 (subposes 1:14.90–1:15.20, ~1:15.23–1:15.37, 1:15.43–1:15.63; carta virada 3:14.10–3:14.72); Liar's L-s1 1:08.13 | Leque erguido em ≤0,2 s ao começar a vez; nenhum quadro > 20 ms no início da jogada. Degrau: 3 holds de 0,15–0,3 s com trocas ≤0,1 s, e a carta já fora do leque antes da descida final. Contínuo: leque parado (punho < 5 cm/s) até o início do alcance. |
| 8 | **Repouso diferente da vez.** Fora da vez: leque baixo, deitado ou inclinado rente à borda, mão esquerda apoiada; a direita na mesa. Isso também tira o punho esquerdo dos 44° de extensão. | Liar's L-s1 1:07.6, 3:20–3:28; L-shots (Cupcake ~45°); Capote C-trailer 18.33 | Punho esquerdo em repouso ≤30° de extensão; leque a < 8 cm do tampo fora da vez. |
| 9 | **Olha as cartas ao escolher; olha o jogador durante o puxar/atirar**; olha a mesa só depois de a carta pousar (ou não olha, por personalidade). Trocar `P.gaze.p.copy(cardLive().p)` (`tasks.js:449,458`) e o `look: place.p` (511). | Capote C-hero 1:14.72–1:15.77 (Antenor); C-trailer 3.89–4.32 (Lourdes), 21.46→21.56 (Kay), 1.63–2.33 (Antenor) | Ângulo entre a direção da cabeça e a câmera do jogador < 15° durante o puxar; o olhar não desce para a mesa antes de a carta pousar. Atraso-alvo de 0,1–0,4 s depois do pouso [INF] (estimativa de um caso só, Kay, sem início da mão medido). |
| 10 | **Cabeça em rajadas + piscada.** Trocar os senos contínuos de `duel.js:1063` (e reduzir o balanço de `motion.js:240–241`) por rajadas de 0,3–1,2 s com 0,6–1,7 s entre os inícios (olhar o jogador, olhar as cartas, olhar de lado), paradas entre elas. Piscada no rosto de pessoa (pálpebras ou escala dos olhos), a cada 1,5–5,5 s como o timer que já existe. | L-ann 28.3–34.4 [MED] (trailer, 1 personagem); L-s2 6:26.5–6:29.5; C-guss 9:42.97 | Entre rajadas, velocidade angular da cabeça < 3°/s por 0,2–1,2 s (as pausas medidas no L-ann); piscada visível na câmera do jogador. |
| 11 | **Cabeça no quadro.** Ajustar a altura/recuo do rival ou a câmera para o rosto entrar inteiro na câmera do jogador (16:9). | O rosto carrega a atuação em todas as referências | Topo da cabeça abaixo da borda superior da tela em 16:9 e 4:3. |
| 12 | **Mostrar carta de efeito:** carta diante do peito, polegar atrás, face para a câmera por 0,25–0,35 s; opcional: olhos fecham ou semicerram ao mostrar (um exemplo só, Foxy). | Liar's 50.20–50.33; Foxy L-s2 6:50.9 (único caso) | Normal da face a ≤30° da direção da câmera por ≥0,25 s. |

### P2 — variedade e personalidade

| # | Mudança | Observação | Aceite |
|---|---|---|---|
| 13 | **2–3 variantes de jogada** escolhidas pela casa: perto → deslize com a palma no tampo até o lugar final (Lourdes; contato com IK, só na região perto do corpo, ver P0-2); meio → peteleco (Bete); longe → arremesso de dedos abertos (Menor). A mesma variante para carta aberta e virada. | Capote seção 2.2 | Cada casa usa uma variante fixa; diferença de duração entre variantes ≤0,2 s. |
| 14 | **Gestos curtos fora da jogada** (1–3 s, não bloqueiam o turno): apontar a carta jogada, mão no peito, dar de ombros, inclinar e rir depois de uma boa jogada; **bater na mesa** em jogada forte (antecipação 0,27 s, golpe 1–2 quadros, hold ≥0,45 s, cartas da outra mão pulam). | Capote C-trailer 7.13–8.80, 8.93–9.63, 21.96–22.96; Liar's L-s1 4:15–4:17 | Nenhum gesto atrasa o próximo evento do duelo; golpe ≤2 quadros a 30 Hz. |
| 15 | **Troca de mão** (pendência do autor): espelhar as poses-chave do gesto (aprendizado 7.4) e passar o leque de mão atrás do corpo ou durante um movimento rápido. | L-ann (esconder troca em movimento rápido) | Casas do lado esquerdo jogadas com a mão esquerda; troca do leque ≤0,3 s. |
| 16 | **Recolher cartas sem mão** no fim da rodada (viram, sobem e voam ao monte em ~0,45 s), se o duelo precisar. | Capote C-nube 78:44.47–78:44.93 | Duração 0,4–0,5 s. |

**Ordem sugerida:** 2 → 1 → 4 → 5 → 6 → 3 (P0 inteiro numa rodada, com vídeo para o autor), depois 7 → 9 → 8 → 10 → 11 → 12, depois P2. As poses-chave novas (V, engatilhar, follow-through, as 3 subposes do pensar) saem das folhas de quadros citadas, quadro a quadro.

---

## 9. Técnica: como vai rodar, como desenvolver, onde roda antes do navegador

### 9.1 O que as referências dizem

- Capote: Unreal + keyframe à mão no Blender (seção 2.1; fonte só para a Lourdes). Liar's Bar: Unity (seção 3.1), autoria não encontrada. Buckshot Roulette: Godot ([LI] https://godotengine.org/article/godot-showcase-buckshot-roulette/); [INF] animado com AnimationPlayer (a página só diz que é o recurso favorito do autor). Poker Club: UE4.
- [INF] Nenhum deles tem boa animação **por causa** do motor. O que têm em comum é **pose autorada + carta por código + simplificação**. Todos os motores tocam os mesmos clipes (FBX/glTF), three.js inclusive.

### 9.2 Opções

| Opção | Como roda no navegador | O que ganharíamos | O que custa | Fonte |
|---|---|---|---|---|
| **A. Ficar em three.js** (hoje 0.170; atual 0.187.0) | Nativo, site estático | Já tem `AnimationMixer` aditivo, `makeClipAdditive`, `subclip`, `SkeletonUtils.retargetClip`, `CCDIKSolver`; nosso IK anatômico e o jogo inteiro | Não tem editor de estados nem timeline; isso fica no Blender | [LI] https://threejs.org/docs/pages/AnimationUtils.html |
| B. Babylon 9 | Nativo | Retargeting nativo | `BoneIKController` "currently limited to 2 bones"; reescrever o jogo | [LI] IK: https://doc.babylonjs.com/features/featuresDeepDive/mesh/bonesSkeletons; retargeting (v9.0, 24/02/2026): forum.babylonjs.com/t/introducing-animation-retargeting/62547 |
| C. Unity 6.6 Web | WebGL2/WebGPU | Editor, Animator, pacotes de animação (Mighty Cat US$ 29,99) | Reescrever tudo; "Managed (C#) threads aren't supported"; build base 3,76–7,52 MB; Animation Rigging no Web: não encontrei confirmação | [LI] docs.unity.com; JohannesDeml/UnityWebGL-LoadingTest |
| D. Godot 4.6+ | WebGL2 (Compatibility) | IK de volta na 4.6 | "Projects written in C#… cannot be exported to the web"; reescrever | [LI] godotengine.org (16/12/2025), docs 4.8 |
| E. Unreal 5.9 Web | WASM + WebGPU **experimental** (preview de 09/11/2026), build do código-fonte, renderizador mobile, trava acima de 2 GB de memória | O pipeline do Capote | Não é produção | [LI] forums.unrealengine.com/t/preview-2-unreal-engine-5-9-preview/2852840 |
| F. Unreal + streaming de vídeo (Pixel Streaming da Epic, hospedado por nós, ou um serviço gerenciado como o AWS GameLift Streams, que é outra coisa) | Vídeo transmitido de servidor com GPU | Qualquer coisa que a Unreal faça | GameLift Streams, exemplos da AWS (não é mínimo/máximo da tabela, que não li): US$ 0,4982/h (gen4n_high, Oregon) a US$ 1,82/h (gen6n_ultra_win2022, Oregon), cobrado **por hora de capacidade provisionada, mesmo ociosa**, não por jogador-hora jogada; sem free tier. Latência: não encontrei número com fonte (a Epic não publica) | [LI] aws.amazon.com/gamelift/streams/pricing |

### 9.3 Recomendação

**Não migrar de motor. Migrar o pipeline de autoria.** Justificativa: o que falta ao rival (seção 6) é ritmo, pose, olhar e soltura; nenhum desses itens depende do motor, e as duas referências principais resolvem quase tudo com pose autorada e carta por código (a exceção é o deslize da Lourdes, com a mão no tampo até o lugar final). Migrar custaria o jogo, o IK anatômico e o bundle pequeno para ganhar ferramentas que produzem clipes que o three.js já toca. Streaming de vídeo paga GPU por hora de capacidade (mesmo ociosa) para um jogo de cartas.

Como fica:

1. **Onde roda:** no navegador, como hoje (site estático, three.js). Nada de servidor de render.
2. **Como desenvolvemos as animações, em duas etapas:**
   - **Agora (código, nesta máquina):** o plano P0/P1 da seção 8 é feito em `tasks.js`/`motion.js` com **poses-chave escritas a partir das folhas de quadros** (troca rápida + hold + follow-through) e o IK da quinta rodada só fazendo o contato. Não precisa de ferramenta nova.
   - **Depois (para gestos e personalidade, P2):** clipes curtos feitos no **Blender** (keyframe, blocking → polish, como o Capote), exportados em glTF e tocados no `AnimationMixer`, com o IK da quinta rodada como camada de correção com curva de peso (aprendizado 7.1). Base opcional: o autor se grava em plano médio e o MediaPipe tira o blocking.
3. **Onde roda antes do navegador:** Blender (no computador do autor ou headless aqui), MediaPipe em CPU (aqui) e, se quiser, Cascadeur (pago) para limpar. Tudo vira glTF no repositório.

### 9.4 Testes práticos feitos nesta máquina (sem GPU, 4 CPUs) [TESTEI]

Detalhes em `notes/tecnica.md`.

- **Blender 5.3.1 headless:** baixado (406 MB) em 14,9 s; `blender -b --version` em 0,10 s. Um script fez, em **9,5 s**: sentar o personagem com IK nas pernas, 5 clipes "pousar na casa k" com IK de braço, tronco e olhar, bake para FK, GLB de 1,88 MB e 12 quadros em Cycles CPU.
  - Achado: com o tronco parado a mão não chegava às casas 3, 4 e 5 (faltavam 5,1, 12,9 e 21,4 cm); com inclinação e giro do tronco o erro foi a 0.
  - **O movimento gerado por script ficou duro.** O pipeline automatiza; a qualidade vem de quem posa. Por isso a recomendação é poses-chave tiradas das referências, não mais otimização.
  - O Blender 5.x mudou a API (`Action.fcurves` em `layers/strips/channelbags`; `Matrix.Diag` → `Matrix.Diagonal`). O `business_man.glb` abre com ossos em escala ~0,01 e cabeça em −Y: normalizar antes de animar.
  - O Blender foi apagado depois do teste; reinstalar leva ~15 s.
- **MediaPipe 1.4.0 (Apache-2.0) em CPU:** ~17,6 + 17,2 ms por quadro (corpo + mãos). Pessoa sentada com leque em plano médio (Mixkit 5341): corpo em 100% dos quadros, as duas mãos em 98,5%. Close em primeira pessoa com mãos cortadas (Mixkit 5242): **0%** das mãos.
- **Vídeo → esqueleto do jogo:** 11 s de vídeo viraram animação no esqueleto em ~35 s (19,3 s de extração + 15 s de retarget no Blender), GLB de 1,78 MB. O gesto e a curvatura dos dedos chegam; a cabeça abaixa demais, as mãos ficam baixas e atravessam a mesa. Serve de **blocking**, não de final. Folhas: `refs/sheets/mp/mp_retarget_side_by_side.jpg`.
- **Licenças:** GVHMR é só pesquisa; WHAM, 4D-Humans e HaMeR usam SMPL/MANO (não comercial) [LI] smpl.is.tue.mpg.de, mano.is.tue.mpg.de. Limpos: MediaPipe, SAM 3D Body + MHR, ferramentas pagas.
- **Se o autor quiser se gravar:** plano médio, frontal, cabeça e antebraços no quadro, mesa à altura do cotovelo. A pinça fina e o contato com a mesa saem à mão ou pelo IK.
- **Pacotes de mocap de cartas** existem: Cocomotion na Fab, 214 animações, esqueleto da Epic, US$ 34,99 (licença Personal, só para quem teve até US$ 100 mil de receita bruta nos últimos 12 meses) ou US$ 134,99 (Professional) [LI] https://www.fab.com/listings/3b110857-c5ca-4945-9dc5-8ebfef2ccf5f, https://dev.epicgames.com/documentation/en-us/fab/licenses-and-pricing-in-fab; Mighty Cat na Unity, US$ 29,99. Pelo resumo da EULA da Fab, a Standard License permite usar com outras ferramentas ("usage is not limited to Unreal Engine", https://www.fab.com/eula); o próprio resumo avisa que não é o texto vinculante, que ainda falta conferir. O Cocomotion vem **só em .uasset** (formato "unreal-engine"): exportar FBX exige o editor da Unreal. **Não confirmei se tem dedos.**

---

## 10. Vídeos para o autor assistir

Em ordem de utilidade. Tempos do próprio vídeo.

**Capote (principal)**
1. https://www.twitch.tv/videos/2858254761 — 1:14.5–1:16.3 (Antenor joga carta aberta; ver em câmera lenta as 3 subposes do "pensar"), 3:13.8–3:15.3 (mesmo clipe com carta virada), 6:03.9–6:04.5 (Lourdes desliza), 4:36–4:45 (TRUCO e CORREU), 14:15–14:43 (emotes).
2. https://www.twitch.tv/videos/2863707592 — 0:44–0:56 (jogada do Betão), 9:40.5–9:46.5 (Menor joga e espera), 10:30–10:59 (TRUCO → DOZE), 3:08–3:14 (mão do jogador).
3. Launch Trailer na página da Steam: https://store.steampowered.com/app/3345950 — 0:01.6–0:02.4 (Antenor atira de verso), 0:02.9–0:03.3 (peteleco da Bete), 0:03.9–0:04.8 (Lourdes arrasta), 0:21.1–0:22.9 (Kay tira sem olhar; soco do Betão), 0:43.0–0:43.5 (Bete pinça e solta).
4. https://www.twitch.tv/videos/2953931703 (VOD temporário, deve expirar) — 1:18:44–1:18:50 (recolher sem mão; shot e reações).
5. https://www.tiktok.com/@luskigamestudio/video/7610561996811029781 — inteiro (como eles animam no Blender).
6. https://www.tiktok.com/@luskigamestudio/video/7546262547352079672 — inteiro (gestos de personalidade).
7. YouTube (não assisti; só referência): https://www.youtube.com/watch?v=fBeGqMC26hw (alanzoka, EA), https://www.youtube.com/watch?v=bMvguiU7KaE (1 hora de truco), https://www.youtube.com/watch?v=CkJPnNO252E (Controles Voadores #105, podcast sobre o Capote com Camila e Marina; não confirmei se são da equipe).

**Liar's Bar**
8. https://www.bilibili.com/video/BV1GVCezyEk7 — 0:49.5–0:51.2 (o gesto completo; ver a 0,25×), 1:07.5–1:11.7 (erguer o leque e jogar), 2:52–2:56 (revelação sem mão), 4:15–4:30 (taunt e revólver).
9. https://www.bilibili.com/video/BV1vbkSzREwZ — 6:24–6:32 (idle da Foxy), 6:48–6:52 (jogada com olhos fechados), 6:54.9–6:55.4 (LIAR da coelha).
10. https://www.twitch.tv/videos/2954754635 (VOD temporário, deve expirar) — 14:11–14:14 e 14:50–14:56 (jogador humano com o mesmo clipe).
11. https://clips.twitch.tv/BlatantCrazyMushroomNerfBlueBlaster-16bicQGQym35YChB — 0:22–0:36 (versão antiga, rígida: o contraexemplo).

**Outros**
12. Poker Club, Launch Trailer: https://store.steampowered.com/app/1174460 — 0:32.3–0:33.3 (pegar, levar de pé, tombar) e 0:43.8–0:48 (rivais em idle).
13. https://clips.twitch.tv/PluckyCreativeKeyboardNotATK-K9T4PQlMcxreCbDP — 0:16.6–0:28.3 (pegar/olhar/devolver; aposta inclinada).
14. Papi's Playhouse: https://store.steampowered.com/app/3686410, **Gameplay Trailer (2º vídeo; o 1º é o Cinematic)** — 0:09.8–0:10.9 e 0:29.8–0:31.3.
15. Truco Bar: https://store.steampowered.com/app/3355590 — 0:11.8–0:12.9 e 0:13.4–0:22.
16. Poker Club, clipes Twitch: Lewis https://clips.twitch.tv/PreciousSmoggySnoodBabyRage-nWwNNjkK7eNnmBeE — 0:12.6–0:13.3 (carta em 3 ângulos); road https://clips.twitch.tv/DistinctKathishBaguetteBleedPurple — 0:05–0:21 (idle com contato).
17. Poker Night at the Inventory: https://store.steampowered.com/app/3897800, **Launch Trailer (1º vídeo)** — 0:17.4–0:18.4 e 0:46.4–0:47.3.

---

## 11. Correções da verificação

Dois verificadores independentes conferiram fontes e quadros (11/12/2026). O que mudou e onde:

- **Lance até a casa** (2.2 resumo, 2.2 Lourdes/Kay, 2.6, 5 item 5, 6 D3, 7 "Não valem" 3, 8 P0-2 e P2-13): "a mão nunca leva a carta até a casa" virou "7 de 9 soltam antes; a Lourdes do trailer arrasta com a palma até o lugar final; a Kay não dá para medir"; P0-2 diz que soltar antes é o padrão e que o deslize (P2-13) exige a mão no tampo até o lugar final, com IK perto do corpo.
- **"Pensar" do Antenor** (2.2 tabela e carta virada, 5 itens 1–2, 6 D1–D2, 8 P0-1, P1-7, ordem sugerida, 10 item 1): não é pose parada; a carta sai do leque em 3 subposes em degrau (pinça no queixo → peito → boca), holds de 0,15–0,3 s com trocas de ~2 quadros; "1:15.63–1:15.73" virou "desce e atira".
- **Dois estilos de gesto** (6 D1, 8 P0-1): "gesto contínuo" só vale para o Liar's; o Capote é pose a pose em degrau; o aceite do P0-1 aceita os dois (degrau: holds 0,15–0,3 s, trocas ≤0,1 s).
- **Zoom da câmera** (2.2, 5 item 2): a troca de 1:14.82→1:14.88 coincide com zoom do jogador; o exemplo principal passou a ser o golpe do Betão (22.26→22.29).
- **Olhar** (2.2 Kay, 5 item 8, 6 D6, 8 P1-9): "olha as cartas ao escolher, o jogador ao puxar/atirar"; o atraso de 0,2–0,4 s virou estimativa [INF] de um caso só, sem início medido (Kay: ~0,1 s depois do pouso).
- **Leque com duas mãos** (2.3, 5 item 7): frequente no Capote como pose de "pensar"; uma mão só é a do trailer e a do Liar's.
- **Foxy** (3.2, 5 item 7): leque numa mão só, a outra no tampo (não "duas mãos").
- **Rajadas de cabeça** (3.4, 5 item 10, 6 D8, 8 P1-10): 0,3–1,2 s com 0,6–1,7 s entre inícios, fonte "trailer, 1 personagem"; aceite de pausa ajustado para 0,2–1,2 s.
- **Olhos fechados ao mostrar** (3.5, 6 D14, 8 P1-12): marcado como um exemplo só (Foxy), opcional.
- **Menor** (2.2): punho no ombro ~0,2 s (não 0,35 s). **Carta aberta do Antenor** (2.2): 1,05 s (não 1,07 s).
- **Código do rival** (6 D2, D3, D7): `uThink` em `duel.js:1055`; Betão do "pensar" em C-guss 0:49.0–0:50.2; soltura "inclinada, mão a ≥8 mm do tampo (`tasks.js:378, 401–402`)"; leque "em pé, 11–20 cm acima do tampo (`fanBox`), o tempo todo".
- **Animação do Capote** (2.1, 7 item 1, 9.1): a fonte só cobre a Lourdes, animada por @ariganimation; "pose a pose/polish" marcado [INF].
- **Patches** (2.1, 2.6, fim da 6): 24/01/2026 é hipótese da equipe numa nota de otimização; tirada a afirmação "resolveram com simplificação"; 07/12/2026 é a mão do jogador no controle, não animação do oponente.
- **C-blog** (1, 2.1): Mesa 12 = Capote marcado [INF]; cidades citadas de about-us; "10 pessoas" sem data.
- **Crítica Caracol** (2.1): URL e autor acrescentados.
- **Liar's Bar** (3.1): "refizeram duas vezes" virou "refizeram os dois modos, Dice e Deck".
- **Poker Club UE4** (4): fonte trocada da TechSpot para o godisageek (anúncio da Ripstone), com a frase.
- **Buckshot Roulette** (4, 9.1): a frase do autor é sobre as algemas; AnimationPlayer marcado [INF].
- **Babylon** (9.2 B): IK citado da doc.babylonjs.com; o fórum só para o retargeting.
- **Streaming** (9.2 F, 9.3): valores são exemplos da AWS, cobrados por hora de capacidade mesmo ociosa; GameLift Streams separado do Pixel Streaming; latência "1–2 s" retirada (sem fonte).
- **Cocomotion** (9.4): Personal US$ 34,99 (receita até US$ 100 mil) ou Professional US$ 134,99; resumo da EULA da Fab permite outras ferramentas (texto vinculante a conferir); só .uasset, exportar exige a Unreal.
- **Fontes e links** (1, 10): ~55 cortes do trailer marcado [MED] com o limiar; URLs dos clipes Lewis e road; Papi's = Gameplay Trailer (2º vídeo); PN = Launch Trailer (1º vídeo); podcast "com Camila e Marina, não confirmei se são da equipe".
- **VODs temporários** (1, 10): C-nube (https://www.twitch.tv/videos/2953931703) e L-s3 (https://www.twitch.tv/videos/2954754635) são gravações de transmissão (ARCHIVE, criadas em 09 e 10/12/2026) e devem expirar; C-hero e C-guss são highlights. Os trechos baixados estão só na pasta temporária `/tmp/claude-0/s/721702076704/scratchpad/refs/`, fora do repositório; não foram copiados para lugar durável.
