// Texto do final do jogo (depois de vencer O Conselho), escrito pelo autor em 15/12/2026. EDITÁVEL.
// Cada item é uma "página" da caixa de diálogo: ENTER ou clique esquerdo passa (se ainda estiver digitando, completa).
//   zoom: true   → nessa página a câmera se afasta mais um passo (lento, com ease). A última página com zoom
//                  leva ao enquadramento final (o personagem pequeno no centro).
//   monstro: true → fala do investidor monstro: vermelha, na fonte Ancient Runes. {EMPRESA} vira o nome da
//                  empresa do jogador, na fonte normal.
//   Uma quebra de linha dentro da página: \n
// Depois da última fala do monstro vem a mão; depois do som, a página FINAL; depois, os créditos.

export const FALA = [
  { t: 'Eu me lembro quando tudo começou…' },
  { t: 'Os meteoros caindo sobre o crepúsculo. O que tinha dentro deles. Como lidamos com aquilo. Multidões se aglutinando ao redor de colossais pedaços de rocha esfumaçadas apenas para tirar uma selfie.' },
  { t: 'Lembro de ver todas elas morrerem brutalmente, ao vivo, para todo o mundo em todas as redes, TVs, canais na internet.', zoom: true },
  { t: 'Lembro do blackout cibernético. Lembro de perder todas nossas fotos. Lembro de como nossas lideranças foram exterminadas como se fossem palha. Lembro de perder nossos filhos para o trabalho forçado para os Aliens.' },
  { t: 'Lembro de esquecer quem eu era no meio disso tudo.' },
  { t: '…' },
  { t: 'Mas que somos, no final?\nPessoas? Números? Dados? Somos aquilo que queremos ser ou somos apenas aquilo que o sistema nos permitiu ser?', zoom: true },
  { t: 'Somos inimigos? Rivais? Somos adversários em um mundo onde vence o melhor.' },
  { t: 'Mas e os que foram derrotados? Perderam dinheiro, perderam seu status, perderam suas empresas, perderam sua razão de viver.' },
  { t: 'Mas deveríamos viver em razão de nossos empregos? Deveríamos viver em razão do dinheiro? O que ele nos deu, afinal?' },
  { t: 'Mais divisão, mais batalhas, mais guerras, mais segregação. Ele nos tornou superficiais, idólatras de uma satisfação insaciável, corruptos e mesquinhos.', zoom: true },
  { t: 'Mas teria o dinheiro nos corrompido ou apenas revelado nossa verdadeira essência intrinsecamente corrupta?' },
  { t: '…' },
  { t: 'Não importa.' },
  { t: 'E quem se importa?' },
  { t: 'O sistema capitalista nos tornou ocos. Vazios de sentimentos e empatia. Passamos um por cima do outro, disputamos privilégios, buscamos vantagens em tudo.', zoom: true },
  { t: 'Invejamos o outro. Copiamos o outro. Fazemos tudo para vencermos na vida. Uma vitória ilegítima e pírrica, é verdade. Mas, ainda assim, algo para estufarmos o peito e declarar como “vitória”.' },
  { t: 'Mas a culpa não é minha. Afinal, nasci, cresci e morrerei algum dia sob a governança desse sistema falido. Não é?' },
  { t: 'O que eu poderia fazer? Ajudar o próximo? Ser generoso? Ser gentil? Ser humano? Mas e aí?' },
  { t: 'E quando alguém quiser lucrar em cima de mim enquanto eu estiver sendo bom? Quem lutará por mim? Quem me defenderá?' },
  { t: 'Já que nesse mundo é cada um por si. Já que, se eu não fizer por merecer, não vou chegar a lugar algum. Esse mundo, essa sociedade me guiou para este momento.', zoom: true },
  { t: 'Lutar por mim mesmo, fazer o que for preciso, derrubar todos os obstáculos à minha frente, seja eles qual forem.' },
  { t: 'Agora, sobrevivendo em um fim de mundo cruel. Onde não existe mais nada para nos manter vivos a não ser nosso trabalho. Batalhar até a morte para ficar de pé é o mais humano a se fazer.' },
  { t: 'Não é?' },
  { t: 'Consegui todo investimento que eu merecia. Cheguei ao patamar das grandes corporações. Humilhei a concorrência!', zoom: true },
  { t: 'Finalmente receberei o reconhecimento que mereço.' },
  { t: 'Meu investidor monstro se surpreenderá com o lucro que eu posso oferecer!' },
  { t: 'E assim, toda humanidade poderá viver…' },
  { t: '…por mais um semestre.', zoom: true },
  { t: 'rrrrrr… zacur mur-hla, dru gloth truabn, {EMPRESA}?', monstro: true },
  { t: 'Sim, sou eu!' },
  { t: 'Humano tolo! Garh miso yulipn fkau fruapt habazanor!', monstro: true, zoom: true },
];

/** a página depois da mão e do som (antes dos créditos) */
export const FINAL = { t: '…' };

/** créditos, depois das estatísticas */
export const CRIADO_POR = ['criado por', 'paulo soares', 'bruno luidy'];
