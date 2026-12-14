# Campanha: calibragem

> Gerado por `node scripts/campaign-sim.ts 40 200` em 2026-12-14. O "jogador" é a IA padrão sem erros.

## Faixas
| Batalhas | Faixa | IA da rival | Deck da rival | Recompensa |
|---|---|---|---|---|
| 1–10 | Varejo de bairro | padrão, erra 50% das jogadas na 1ª batalha e 15% na última | só cartas fracas (14 de weakPool); da batalha 6 em diante, mais 7 médias (weakExtra) | ×1 |
| 11–20 | Multinacionais | padrão | sorteado entre todas as cartas | ×1.5 |
| 21–29 | Conglomerados | afiada (pesos de SHARP_WEIGHTS) | um dos decks temáticos | ×2 |
| 30 | O CONSELHO (chefe) | afiada | o deck mais forte achado pela busca | ×4 |

## Chance de vitória do jogador (200 partidas por célula)
| Deck do jogador | batalha 1 | batalha 10 | 11–20 | 21–29 | Chefe |
|---|---|---|---|---|---|
| kit do novato | 100% | 69% | 46% | 43% | 13% |
| deck temático (Criação em fúria) | 100% | 81% | 52% | 43% | 9% |

## Deck do chefe
Busca de 40 passos a partir de "Nuvem corporativa". Força contra o painel (decks temáticos + aleatórios, IA padrão): **87%** (o melhor temático faz 61%).

```json
{"BCB-002":2,"BCB-004":3,"BCB-005":1,"BCB-007":3,"BCB-008":3,"BCB-010":3,"BCB-011":2,"BCB-013":3,"BCB-015":1,"BCB-016":3,"BCB-017":2,"BCB-018":3,"BCB-019":3,"BCB-022":1,"BCB-029":1,"BCB-032":1,"BCB-033":2,"BCB-039":1,"BCB-040":2}
```
