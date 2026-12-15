// Falas do rival (15/12/2026). EDITÁVEL: troque, apague ou acrescente frases à vontade.
// Cada gatilho tem uma lista de falas; o jogo sorteia uma (nunca a mesma duas vezes seguidas).
// gesto: 'aponta' (aponta o dedo para você), 'punho' (ergue o punho cerrado), 'sim' (acena com a cabeça),
//        'nao' (balança a cabeça), ou nada.
// chance: de 0 a 1, a probabilidade de ele falar quando o gatilho acontece (para não ficar falando toda hora).
// Entre uma fala e outra há sempre um intervalo mínimo (INTERVALO, em segundos).

export const INTERVALO = 14;

export const FALAS = {
  // começo da partida
  inicio: { chance: 1, gesto: 'aponta', falas: [
    'Vamos ver se o seu currículo aguenta.',
    'Pauta única: a sua falência.',
    'Pode sentar. Não vai demorar.',
    'Trouxe o crachá? Vai precisar devolver.',
  ] },
  // mini-chefe (batalhas 10, 20 e 29): fala de abertura no lugar da comum
  miniChefe: { chance: 1, gesto: 'punho', falas: [
    'Me mandaram resolver pessoalmente.',
    'A diretoria pediu resultados. Eu sou o resultado.',
    'Subi de cargo passando por cima de gente como você.',
  ] },
  // O Conselho (batalha 30)
  chefe: { chance: 1, gesto: 'aponta', falas: [
    'O Conselho já votou. Você perdeu por unanimidade.',
    'Esta reunião poderia ter sido um e-mail. Mas eu quis ver.',
  ] },
  // o rival levou um golpe grande ($1.500 ou mais de uma vez)
  levouGolpe: { chance: 0.6, gesto: 'nao', falas: [
    'Isso vai pro RH.',
    'Anotado. Vai ter retaliação.',
    'Foi só um ajuste de caixa.',
    'Eu vou lembrar disso na sua avaliação.',
  ] },
  // o rival deu um golpe grande em você
  deuGolpe: { chance: 0.6, gesto: 'punho', falas: [
    'Depois te vendo o meu curso.',
    'Bônus garantido.',
    'Isso é o que chamam de sinergia.',
    'Anota aí: resultado.',
  ] },
  // uma armadilha do rival pegou você
  armadilha: { chance: 0.8, gesto: 'aponta', falas: [
    'Leu o contrato até o fim?',
    'Estava nas letras miúdas.',
    'Cláusula trinta e sete. Ninguém lê a cláusula trinta e sete.',
  ] },
  // uma armadilha sua pegou o rival
  caiuArmadilha: { chance: 0.6, gesto: 'nao', falas: [
    'Golpe baixo. Gostei.',
    'Isso não estava na pauta.',
  ] },
  // o rival destruiu uma criatura sua em combate
  derrubou: { chance: 0.35, gesto: 'sim', falas: [
    'Desligamento por justa causa.',
    'Reestruturação.',
    'Mais um pro Morto.',
    'Liberamos a vaga.',
    'Mais uma vítima do layoff.',
  ] },
  // o CAIXA do rival ficou abaixo de $2.000 (uma vez por partida)
  apertado: { chance: 1, gesto: 'nao', falas: [
    'Isso é só um trimestre ruim.',
    'Os acionistas não precisam saber disso.',
    'Ainda tenho reserva... Eu acho.',
  ] },
  // o SEU CAIXA ficou abaixo de $2.000 (uma vez por partida)
  voceApertado: { chance: 1, gesto: 'aponta', falas: [
    'Já pode ir esvaziando a gaveta.',
    'Sente o cheiro? É falência.',
    'Que tal um empréstimo? Já ouviu falar do Banco Mastro?',
  ] },
  // começou a hora extra (fim do expediente)
  horaExtra: { chance: 1, gesto: 'aponta', falas: [
    'Ninguém sai antes de mim.',
    'Hora extra não remunerada. Pra nós dois.',
    'Pelo menos o trânsito vai estar tranquilo.',
  ] },
  // o rival venceu
  venceu: { chance: 1, gesto: 'punho', falas: [
    'Pode passar no RH.',
    'Foi um prazer. Pra mim.',
    'Deixa o crachá na mesa.',
  ] },
};
