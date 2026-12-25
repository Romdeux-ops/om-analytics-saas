# Gros favoris : le modèle est-il trop confiant ?

Fichier généré par `bun run model:favorites` le 2026-12-25. Ne pas modifier à la main.

- Historique : 4327 matchs, 2014-15 à 2026-27. Test : 3187 matchs, à partir de 2017-18 ; les saisons antérieures ne servent qu'à roder l'Elo et à ouvrir le réglage.
- Avant chaque saison, réglages et corrections sont rechoisis sur les seules saisons précédentes ; le modèle est réajusté à chaque jour de match.
- Intervalles à 95 % : bootstrap par blocs de journées, 2000 rééchantillonnages.

## 1. Réglages choisis à chaque étape

| Saison testée | Saisons de réglage | K | Promu | Demi-vie | σ | k appris | s appris |
|---|---|---|---|---|---|---|---|
| 2017-18 | 2 | 15 | 1400 | 365 j | 0,06 | 1,07 | 1,06 |
| 2018-19 | 3 | 15 | 1400 | aucune | 0,1 | 1,03 | 1,09 |
| 2019-20 | 4 | 20 | 1400 | aucune | 0,1 | 0,95 | 1,01 |
| 2020-21 | 5 | 20 | 1400 | aucune | 0,06 | 0,95 | 0,95 |
| 2021-22 | 6 | 15 | 1450 | 365 j | 0,15 | 0,92 | 0,85 |
| 2022-23 | 7 | 15 | 1450 | 365 j | 0,15 | 0,92 | 0,87 |
| 2023-24 | 8 | 15 | 1450 | 365 j | 0,15 | 0,93 | 0,92 |
| 2024-25 | 9 | 15 | 1450 | 365 j | 0,15 | 0,93 | 0,87 |
| 2025-26 | 10 | 15 | 1450 | 365 j | 0,15 | 0,94 | 0,88 |
| 2026-27 | 11 | 15 | 1450 | 730 j | 0,1 | 0,94 | 0,88 |

## 2. Calibration du modèle au-dessus de 70 %

| Tranche | Cas | Prédit (%) | Observé (%) | Observé − prédit, en points [IC 95 %] |
|---|---|---|---|---|
| **70 % et plus** | 329 | 78,2 | 73,6 | −4,6 [−9,5 ; +0,1] |
| 60 à 70 % | 435 | 64,5 | 61,1 | −3,4 [−7,7 ; +1,3] |
| 70 à 80 % | 217 | 74,5 | 68,2 | −6,3 [−12,9 ; +0,1] |
| 80 % et plus | 112 | 85,3 | 83,9 | −1,4 [−9,4 ; +5,6] |
| 70 % et plus, avant 2023-24 | 253 | 78,6 | 74,3 | −4,3 [−9,9 ; +1,0] |
| 70 % et plus, depuis 2023-24 | 76 | 76,7 | 71,1 | −5,7 [−16,4 ; +3,6] |
| 70 % et plus, favori = PSG | 195 | 80,2 | 76,9 | −3,3 [−9,1 ; +2,5] |
| 70 % et plus, autres favoris | 134 | 75,2 | 68,7 | −6,5 [−14,7 ; +1,5] |
| 70 % et plus, réglages de production partout (non étanche) | 313 | 77,9 | 73,2 | −4,7 [−9,6 ; +0,1] |
| Cotes de clôture, 70 % et plus selon les cotes | 335 | 77,2 | 80,0 | +2,8 [−2,0 ; +7,2] |

Sur les 329 favoris du modèle, les cotes donnent en moyenne −3,8 [−4,6 ; −2,9] points de différence (cotes − modèle).
Même écart de calibration, intervalle par blocs de saisons (10 blocs, plus prudent) : −4,6 [−8,2 ; −0,7].

Par saison :

| Tranche | Cas | Prédit (%) | Observé (%) | Observé − prédit, en points [IC 95 %] |
|---|---|---|---|---|
| 2017-18 | 78 | 79,9 | 74,4 | −5,5 [−14,9 ; +3,8] |
| 2018-19 | 45 | 79,3 | 68,9 | −10,4 [−23,7 ; +2,3] |
| 2019-20 | 24 | 79,4 | 75,0 | −4,4 [−24,7 ; +12,1] |
| 2020-21 | 30 | 78,0 | 70,0 | −8,0 [−26,0 ; +10,3] |
| 2021-22 | 30 | 76,9 | 73,3 | −3,6 [−18,7 ; +11,1] |
| 2022-23 | 46 | 76,8 | 82,6 | +5,8 [−6,8 ; +16,8] |
| 2023-24 | 16 | 75,7 | 56,3 | −19,4 [−43,7 ; +5,4] |
| 2024-25 | 26 | 76,7 | 73,1 | −3,6 [−23,4 ; +13,1] |
| 2025-26 | 30 | 77,0 | 73,3 | −3,6 [−20,2 ; +12,1] |
| 2026-27 | 4 | 79,2 | 100,0 | +20,8 [+14,4 ; +27,3] |

## 3. Corrections candidates

Δ = perte corrigée − perte du modèle : négatif, la correction améliore.

### Ensemble du test (3187 matchs)

| Version | Log-loss | RPS | Δlog-loss [IC 95 %] | ΔRPS [IC 95 %] |
|---|---|---|---|---|
| Modèle actuel | 1,0043 | 0,2067 | référence | référence |
| Puissance (toutes les issues) | 1,0048 | 0,2068 | +0,0005 [−0,0005 ; +0,0015] | +0,0001 [−0,0002 ; +0,0004] |
| Favoris (excès au-delà de 60 %) | 1,0047 | 0,2068 | +0,0004 [−0,0002 ; +0,0009] | +0,0001 [−0,0000 ; +0,0002] |
| Cotes de clôture (comparaison) | 0,9817 | 0,2000 | −0,0226 [−0,0284 ; −0,0170] | −0,0067 [−0,0084 ; −0,0049] |

### Matchs avec un favori à 70 % et plus (329)

| Version | Log-loss | RPS | Δlog-loss [IC 95 %] | ΔRPS [IC 95 %] |
|---|---|---|---|---|
| Modèle actuel | 0,7396 | 0,1400 | référence | référence |
| Puissance (toutes les issues) | 0,7420 | 0,1403 | +0,0024 [−0,0038 ; +0,0082] | +0,0003 [−0,0009 ; +0,0015] |
| Favoris (excès au-delà de 60 %) | 0,7427 | 0,1405 | +0,0031 [−0,0020 ; +0,0084] | +0,0005 [−0,0004 ; +0,0014] |
| Cotes de clôture (comparaison) | 0,7029 | 0,1309 | −0,0367 [−0,0601 ; −0,0153] | −0,0091 [−0,0146 ; −0,0040] |

| Tranche | Cas | Prédit (%) | Observé (%) | Observé − prédit, en points [IC 95 %] |
|---|---|---|---|---|
| Puissance (toutes les issues), 70 % et plus | 297 | 78,4 | 73,4 | −5,0 [−10,1 ; +0,0] |
| Favoris (excès au-delà de 60 %), 70 % et plus | 307 | 78,2 | 73,3 | −5,0 [−10,0 ; −0,1] |

## 4. Décision

- Surcroît de confiance au-dessus de 70 % : **non démontré**, l'intervalle contient zéro.
- Puissance (toutes les issues) : **non retenue** (Δlog-loss +0,0005 [−0,0005 ; +0,0015]).
- Favoris (excès au-delà de 60 %) : **non retenue** (Δlog-loss +0,0004 [−0,0002 ; +0,0009]).
