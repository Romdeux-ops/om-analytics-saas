# La course à l'Europe : simulation contre projection des points

Fichier généré par `bun run model:europe` le 2026-12-25. Ne pas modifier à la main.

- Question : à la J14, quelle est la probabilité que chaque club finisse dans les 3 premiers ?
- Test : 2023-24, 2024-25, 2025-26, soit 3 saisons de 18 clubs. Départ : 2023-12-07, 2024-12-08, 2025-11-30, une fois tous les clubs à 14 matchs.
- Simulation : 50000 fins de saison, graine 20261225, réglages de production (demi-vie=365;sigma=0.15;fenetre=1500;elo.k=20;elo.promu=1500;elo.domicile=60;elo.depart=1500), choisis sur 2018-19 à 2022-23.
- Projections : chaque club garde son rythme de points. L'incertitude est mesurée sur les saisons complètes antérieures à la saison testée, avec autant de matchs joués et restants (`projection.ts`).
- Comparaison principale, fixée avant le calcul : la projection au rythme avec incertitude. Celle sans incertitude est plus facile à battre, car elle n'annonce que 0 ou 100 %.
- Score de Brier : écart quadratique moyen entre la probabilité et le résultat, plus petit = meilleur. Δ négatif : la simulation fait mieux.
- Intervalle par saison : loi de Student sur une valeur par saison. Intervalle par club : bootstrap, trop étroit car il traite les clubs d'une saison comme indépendants.

## 1. Les trois saisons du test

| Prévision | Brier | Δ = simulation − cette prévision [IC 95 %, par saison] | Même Δ [IC 95 %, par club] | Saisons où la simulation fait mieux |
|---|---|---|---|---|
| Simulation (modèle) | 0,0657 | référence | référence | — |
| Projection au rythme, avec incertitude | 0,0607 | +0,0050 [−0,0137 ; +0,0236] | +0,0050 [−0,0112 ; +0,0182] | 1 sur 3 |
| Projection au rythme, sans incertitude (0 ou 100 %) | 0,0741 | −0,0084 [−0,0959 ; +0,0792] | −0,0084 [−0,0531 ; +0,0275] | 2 sur 3 |

Par saison :

| Saison | Simulation (modèle) | Projection au rythme, avec incertitude | Projection au rythme, sans incertitude (0 ou 100 %) |
|---|---|---|---|
| 2023-24 | 0,0999 | 0,1036 | 0,1111 |
| 2024-25 | 0,0282 | 0,0181 | 0,0000 |
| 2025-26 | 0,0690 | 0,0605 | 0,1111 |

## 2. Prévisions à la J14 et résultat

Clubs à qui l'une des prévisions donnait au moins 5 %, ou qui ont fini dans les 3 premiers. Probabilités en %.

| Saison | Club | Rang J14 | Simulation (modèle) | Proj. au rythme, avec incertitude | Proj. au rythme, sans incertitude (0 ou 100 %) | Rang final |
|---|---|---|---|---|---|---|
| 2023-24 | Paris-SG | 1 | 99,7 | 97,7 | 100,0 | **1** |
| 2023-24 | Nice | 2 | 53,5 | 79,1 | 100,0 | 5 |
| 2023-24 | Monaco | 3 | 48,8 | 56,9 | 100,0 | **2** |
| 2023-24 | Lille | 4 | 43,0 | 39,9 | 0,0 | 4 |
| 2023-24 | Reims | 5 | 3,2 | 10,6 | 0,0 | 9 |
| 2023-24 | Lens | 6 | 31,2 | 6,8 | 0,0 | 7 |
| 2023-24 | Brest | 7 | 2,9 | 6,4 | 0,0 | **3** |
| 2023-24 | Marseille | 8 | 15,1 | 2,0 | 0,0 | 8 |
| 2024-25 | Paris-SG | 1 | 99,6 | 97,3 | 100,0 | **1** |
| 2024-25 | Marseille | 2 | 58,7 | 69,3 | 100,0 | **2** |
| 2024-25 | Monaco | 3 | 62,5 | 68,6 | 100,0 | **3** |
| 2024-25 | Lille | 4 | 37,4 | 29,1 | 0,0 | 5 |
| 2024-25 | Lyon | 5 | 16,0 | 19,2 | 0,0 | 6 |
| 2024-25 | Nice | 6 | 10,9 | 7,2 | 0,0 | 4 |
| 2024-25 | Lens | 7 | 13,9 | 7,3 | 0,0 | 8 |
| 2025-26 | Lens | 1 | 61,0 | 85,8 | 100,0 | **2** |
| 2025-26 | Paris-SG | 2 | 98,5 | 78,5 | 100,0 | **1** |
| 2025-26 | Marseille | 3 | 74,6 | 69,6 | 100,0 | 5 |
| 2025-26 | Lille | 4 | 29,8 | 29,3 | 0,0 | **3** |
| 2025-26 | Rennes | 5 | 5,6 | 12,5 | 0,0 | 6 |
| 2025-26 | Lyon | 6 | 17,0 | 12,4 | 0,0 | 4 |
| 2025-26 | Monaco | 7 | 8,2 | 7,4 | 0,0 | 7 |

## 3. Complément : huit saisons

Ajoute 2017-18, 2018-19, 2020-21, 2021-22, 2022-23 (2019-20, arrêtée en mars, est exclue). Réglages de chaque saison choisis sur les seules saisons d'avant (`simulation-favoris-resultats.md`, tableau 1). En 2020-21, le modèle applique l'avantage du domicile habituel à une saison à huis clos, comme le ferait la production.

| Prévision | Brier | Δ = simulation − cette prévision [IC 95 %, par saison] | Même Δ [IC 95 %, par club] | Saisons où la simulation fait mieux |
|---|---|---|---|---|
| Simulation (modèle) | 0,0649 | référence | référence | — |
| Projection au rythme, avec incertitude | 0,0592 | +0,0057 [−0,0058 ; +0,0172] | +0,0057 [−0,0058 ; +0,0180] | 3 sur 8 |
| Projection au rythme, sans incertitude (0 ou 100 %) | 0,0778 | −0,0129 [−0,0343 ; +0,0085] | −0,0131 [−0,0400 ; +0,0112] | 5 sur 8 |

| Saison | Simulation (modèle) | Projection au rythme, avec incertitude | Projection au rythme, sans incertitude (0 ou 100 %) |
|---|---|---|---|
| 2017-18 | 0,0046 | 0,0252 | 0,0000 |
| 2018-19 | 0,0632 | 0,0429 | 0,1000 |
| 2020-21 | 0,1079 | 0,0934 | 0,1000 |
| 2021-22 | 0,0864 | 0,0882 | 0,1000 |
| 2022-23 | 0,0599 | 0,0414 | 0,1000 |
| 2023-24 | 0,0999 | 0,1036 | 0,1111 |
| 2024-25 | 0,0282 | 0,0181 | 0,0000 |
| 2025-26 | 0,0690 | 0,0605 | 0,1111 |

## 4. Calibration, huit saisons

Simulation (modèle) :

| Probabilité annoncée | Cas | Annoncé (%) | Observé (%) | Observé − annoncé, en points [IC 95 %, par saison] |
|---|---|---|---|---|
| 0,0 à 5,0 % | 104 | 0,4 | 1,9 | +1,5 [−0,3 ; +3,9] |
| 5,0 à 25,0 % | 18 | 11,9 | 11,1 | −0,8 [−13,4 ; +8,6] |
| 25,0 à 50,0 % | 9 | 39,8 | 44,4 | +4,6 [−13,8 ; +32,9] |
| 50,0 à 75,0 % | 11 | 58,0 | 45,5 | −12,6 [−37,7 ; +9,7] |
| 75,0 à 100,0 % | 12 | 95,7 | 91,7 | −4,0 [−20,0 ; +5,4] |

Projection au rythme, avec incertitude :

| Probabilité annoncée | Cas | Annoncé (%) | Observé (%) | Observé − annoncé, en points [IC 95 %, par saison] |
|---|---|---|---|---|
| 0,0 à 5,0 % | 102 | 0,5 | 2,0 | +1,5 [−0,4 ; +4,1] |
| 5,0 à 25,0 % | 20 | 12,8 | 10,0 | −2,8 [−11,9 ; +8,3] |
| 25,0 à 50,0 % | 8 | 36,8 | 25,0 | −11,8 [−38,9 ; +16,5] |
| 50,0 à 75,0 % | 13 | 61,6 | 61,5 | −0,0 [−21,3 ; +23,1] |
| 75,0 à 100,0 % | 11 | 91,1 | 90,9 | −0,2 [−16,2 ; +12,1] |

## 5. La projection aux autres moments de la saison, huit saisons

Référence sans information : la même probabilité pour tous les clubs. Δ négatif : la projection fait mieux.

| Matchs joués | Brier de la projection | Brier de la référence | Δ [IC 95 %, par saison] | Saisons où la projection fait mieux |
|---|---|---|---|---|
| 3 | 0,0886 | 0,1318 | −0,0432 [−0,0666 ; −0,0198] | 7 sur 8 |
| 5 | 0,0711 | 0,1318 | −0,0607 [−0,0987 ; −0,0226] | 7 sur 8 |
| 10 | 0,0700 | 0,1318 | −0,0618 [−0,0893 ; −0,0342] | 8 sur 8 |
| 14 | 0,0592 | 0,1318 | −0,0726 [−0,1001 ; −0,0452] | 8 sur 8 |
| 20 | 0,0471 | 0,1318 | −0,0847 [−0,1117 ; −0,0577] | 8 sur 8 |
| 28 | 0,0394 | 0,1318 | −0,0923 [−0,1245 ; −0,0601] | 8 sur 8 |
| 32 | 0,0214 | 0,1318 | −0,1104 [−0,1288 ; −0,0920] | 8 sur 8 |

## 6. Ce que ces résultats permettent de conclure

- Trois saisons du test : Δ +0,0050 [−0,0137 ; +0,0236] ; **aucune des deux n'est démontrée meilleure**, l'intervalle contient zéro.
- Huit saisons : Δ +0,0057 [−0,0058 ; +0,0172] ; **aucune des deux n'est démontrée meilleure**, l'intervalle contient zéro.
- Trois saisons ne donnent que neuf places à attribuer, dont celles du PSG, que toutes les prévisions voyaient venir. Seul un écart énorme entre deux méthodes pourrait y être démontré.
- Les écarts entre saisons sont bien plus grands que les écarts entre méthodes : une saison surprenante coûte cher à toutes les prévisions.
