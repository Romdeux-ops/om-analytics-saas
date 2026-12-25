# Promus : gain maximal d'une note d'entrée propre à chaque club

Fichier généré par `bun run model:promoted` le 2026-12-25. Ne pas modifier à la main.

- Test : 2023-24, 2024-25, 2025-26, 918 matchs dont 258 avec un promu (8 promotions). Réglages gelés, choisis avant 2023-24.
- Aucune donnée de Ligue 2 n'est utilisée. Intervalles à 95 % : bootstrap par blocs de journées, 2000 rééchantillonnages.

## 1. Écart avec les cotes (RPS du modèle − RPS des cotes)

| Matchs | n | Écart [IC 95 %] |
|---|---|---|
| Avec un promu | 258 | +0,0081 [+0,0017 ; +0,0143] |
| Sans promu | 660 | +0,0045 [+0,0007 ; +0,0084] |

Différence entre ces deux écarts (avec − sans, effectifs fixés) : +0,0036 [−0,0042 ; +0,0108].

## 2. Plafond de gain sur les matchs avec un promu

Δ = perte de la variante − perte du modèle : négatif, la variante améliore.

| Note d'entrée | RPS | ΔRPS [IC 95 %] | Δlog-loss [IC 95 %] |
|---|---|---|---|
| 1500 pour tous (modèle) | 0,2102 | référence | référence |
| Niveau révélé en fin de saison (triche) | 0,2078 | −0,0024 [−0,0052 ; +0,0003] | −0,0082 [−0,0162 ; −0,0003] |
| Meilleure note a posteriori par club (triche maximale) | 0,2072 | −0,0031 [−0,0096 ; +0,0036] | −0,0103 [−0,0298 ; +0,0092] |

## 3. Notes utilisées

| Saison | Promu | Niveau révélé | Meilleure note a posteriori |
|---|---|---|---|
| 2023-24 | Le Havre | 1510 | 1550 |
| 2023-24 | Metz | 1476 | 1350 |
| 2024-25 | Angers | 1508 | 1500 |
| 2024-25 | Auxerre | 1579 | 1750 |
| 2024-25 | St Etienne | 1494 | 1500 |
| 2025-26 | Lorient | 1609 | 1750 |
| 2025-26 | Metz | 1409 | 1300 |
| 2025-26 | Paris FC | 1582 | 1600 |

