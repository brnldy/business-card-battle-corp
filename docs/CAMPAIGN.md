# Campanha: calibragem

> Gerado por `node scripts/campaign-sim.ts 0 200` em 2026-12-14. O "jogador" é a IA padrão sem erros.

## Faixas
| Batalhas | Faixa | IA da rival | Deck da rival | Recompensa |
|---|---|---|---|---|
| 1–10 | Varejo de bairro | padrão, erra 55% das jogadas na 1ª batalha e 25% na última | sorteado entre as cartas fracas (14) | ×1 |
| 11–20 | Multinacionais | padrão, erra 30% das jogadas na 1ª batalha e 0% na última | sorteado entre as cartas fracas (14) e médias (18) | ×1.5 |
| 21–29 | Conglomerados | afiada, erra 15% das jogadas na 1ª batalha e 0% na última | sorteado entre as cartas médias (18) e fortes (8) | ×2 |
| 30 | O CONSELHO (chefe) | afiada | o deck mais forte achado pela busca | ×4 |

## Chance de vitória do jogador (200 partidas por célula)
| Deck do jogador | batalha 1 | batalha 10 | batalha 11 | batalha 20 | batalha 21 | batalha 29 | Chefe |
|---|---|---|---|---|---|---|---|
| kit do novato | 100% | 100% | 83% | 55% | 52% | 21% | 13% |
| deck temático (Criação em fúria) | 100% | 100% | 75% | 45% | 38% | 26% | 10% |

## Grupos de força das cartas
Medidos com `scripts/card-power.ts`: deck aleatório com 3 cópias da carta contra decks aleatórios (IA padrão nos dois lados).
- **fracas:** AR CONDICIONADO NO TALO, LUCAS, O SOCIAL MEDIA, ROGER, CÉSAR MALANDRO, PÃO COM REQUEIJÃO, ONDE TEM PILHA?, MENDIGO, CARNIÇA DO BANHEIRO, FILA DAS MARMITAS, HAPPY ORO, PSD. BAGUNÇADO, OS MASCOTES, KEMP, O FUGAZ, BOLSONARO JIMIN DO BTS
- **médias:** BRUNO, O ESTRONDOSO, CAIO BATERA, NATH, A REDATORA, 2104, RALPH, O PAI, TÊNIA DO LUCAS, SIAMESAS BOREAL, PAULO, O CRENTE, CAFÉ COM 8 COLHERES DE PÓ, THAYS KIRYU, DUDA KIRYU, 18 HORAS, KIT KAT, FREELA, GRI, PIT DE DUAS LINHAS, FÉRIAS, SORTEIO
- **fortes:** CHAT GPT, FILIPE, THE BEAR, GUSTAVO, TATI, A PRODUTORA GRÁFICA, MATTE, THE BOSS, JADE, A AGOURA, DANI, A MÍDIA, ANDERSON, CEO

## Deck do chefe
Sem busca nesta rodada: o deck já gravado em data/campaign.json. Força contra o painel (decks temáticos + aleatórios, IA padrão): **89%** (o melhor temático faz 56%).

```json
{"BCB-002":2,"BCB-004":3,"BCB-005":1,"BCB-007":3,"BCB-008":3,"BCB-010":3,"BCB-011":2,"BCB-013":3,"BCB-015":1,"BCB-016":3,"BCB-017":2,"BCB-018":3,"BCB-019":3,"BCB-022":1,"BCB-029":1,"BCB-032":1,"BCB-033":2,"BCB-039":1,"BCB-040":2}
```
