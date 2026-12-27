# Moteur de simulation et de prédiction v1 — implémentation et validation (phases 2 et 3)

Date : 14 novembre 2026. Fait suite à [la conception](simulation-moteur-v1-conception.md), validée avec amendements.

- Tables complètes du backtest : [simulation-backtest-resultats.md](simulation-backtest-resultats.md) (fichier généré).
- Sortie des contrôles : [simulation-controles-sortie.txt](simulation-controles-sortie.txt).

Les chiffres de ce document remplacent ceux du backtest exploratoire de la phase 1. Ils diffèrent un peu
(hyperparamètres retenus, intervalles), pour trois raisons : ajustement conjoint de ρ, a priori sur l'avantage du
domicile à huis clos, et intervalles par bootstrap par blocs au lieu d'erreurs-types appariées.

---

## 1. Ce qui a été construit

| Élément | Emplacement |
|---|---|
| Noyau statistique : grille Dixon-Coles, Elo interne, ajustement, métriques | `packages/match-model/src/` |
| Ingestion de l'historique (football-data.co.uk) | `packages/match-model/scripts/ingest-history.ts` → `data/ligue1-history.json` |
| Backtest de référence | `packages/match-model/scripts/backtest.ts` → `data/backtest-summary.json` |
| Génération du JSON de paramètres | `packages/match-model/src/build-params.ts` |
| Calendrier complet, régénération à chaque synchro | `packages/football-sync/src/football-data.ts`, `simulation-model.ts` |
| Stockage jsonb | table `simulation_params` (migration `supabase/migrations/20261114120000_simulation_params.sql`) |
| Copie de référence des paramètres | `packages/match-model/data/ligue1-params.json` |
| Moteur « score d'abord » | `frontend/src/lib/simulation/engines/dixon-coles.ts` |
| Probabilités en direct en forme close | `frontend/src/lib/simulation/live.ts` |
| Construction des entrées | `frontend/src/lib/simulation/model-input.ts`, `frontend/src/lib/data/simulation-model.ts` |
| Hyperparamètres gelés pour la saison | `packages/match-model/src/frozen-hyper.ts` |
| Journal prospectif (écriture seule) | table `prediction_log` (migration `supabase/migrations/20261114130000_prediction_log.sql`) |
| Consignation à chaque synchro, contrôle de complétude | `packages/football-sync/src/simulation-model.ts` |
| Évaluation prospective | `packages/match-model/src/prospective.ts`, `packages/football-sync/src/prospective-cli.ts` |
| Base Postgres embarquée pour les contrôles | `packages/db/src/testing.ts` |
| Contrôles du moteur | `frontend/scripts/check-simulation.ts` |
| Contrôles du journal | `packages/football-sync/scripts/check-prediction-log.ts` |

Commandes :

```bash
bun run model:ingest     # historique football-data.co.uk (ponctuel, à relancer environ une fois par mois)
bun run model:backtest   # backtest de référence, choisit les hyperparamètres (≈ 2 min)
bun run model:favorites  # gros favoris : calibration et corrections, réglages rechoisis chaque saison (≈ 1 min 20)
bun run model:promoted   # promus : gain maximal d'une note d'entrée propre à chaque club (≈ 35 s)
bun run model:fit        # régénère la copie de référence des paramètres (ajouter -- --db pour écrire en base)
bun run model:prospective  # évaluation prospective : journal joint aux résultats et aux cotes de clôture
bun run model:check-log    # contrôles du journal prospectif sur un Postgres embarqué
```

Deux migrations sont à appliquer avant la mise en service (§ 12). **Une fois cette branche fusionnée, l'étape
de synchro du workflow échoue tant que `prediction_log` n'existe pas** : c'est voulu, une prédiction non
consignée avant le coup d'envoi est perdue.

Le contrat `SimulationEngine` n'est pas cassé : `MatchSimulationInput.model` et deux champs de `SimPlayer` sont
optionnels. Le moteur de démonstration reste dans `ENGINES`.

---

## 2. Règle d'admission : ce qui a changé, et quand

**La règle 5 a été modifiée après avoir vu les résultats exploratoires.** Formulation d'origine : une entrée
n'est admise que si elle *améliore* le RPS en backtest. Formulation retenue : une entrée est admise si elle *ne
dégrade ni le RPS ni le log-loss* et a une justification structurelle. Ce changement est postérieur aux
données : il doit être présenté comme tel dans le mémoire, et non comme un critère fixé à l'avance. Sans lui,
seuls l'historique multi-saisons et l'avantage du domicile seraient admis.

Statut de chaque composant sur le test (918 matchs, intervalles à 95 % par bootstrap par blocs de journées).
« Démontré » : l'intervalle du ΔRPS exclut zéro.

| Composant | ΔRPS quand on le retire | Statut | Décision |
|---|---|---|---|
| Historique multi-saisons | +0,0070 [+0,0028 ; +0,0115] | **démontré** | gardé |
| Avantage du domicile | +0,0032 [+0,0003 ; +0,0059] | **démontré** | gardé |
| Avantage estimé plutôt que fixé (1,12 / 0,90) | −0,0004 [−0,0010 ; +0,0002] | non démontré | gardé : pas de constante arbitraire |
| A priori Elo plutôt que moyenne unique | +0,0007 [−0,0006 ; +0,0019] | non démontré | gardé : traite les promus, sens favorable |
| Pondération temporelle | −0,0006 [−0,0024 ; +0,0011] | non démontré | gardée (demi-vie 365 j, choisie sur la validation) |
| Correction ρ | −0,0001 [−0,0003 ; +0,0001] | non démontré | gardée (décision validée) |
| γ séparé pour 2020-21 | 0,0000 [−0,0002 ; +0,0001] | non démontré | gardé : nul aujourd'hui, protège la validation |
| Moyenne prédictive | 0,0000 [0,0000 ; +0,0001] | non démontré | gardée (décision validée) |
| Repos court (≤ 4 j, Ligue 1 seule) | 0,0000 [0,0000 ; +0,0001] | non démontré | **non admis** : aucune justification mesurable |
| Recalibrage par puissance | Δlog-loss +0,0006 [−0,0022 ; +0,0032] | non démontré | **non retenu** |

Aucun composant n'est « défavorable » au sens de l'intervalle. Deux seulement sont démontrés.

---

## 3. Résultats du backtest de référence

Protocole : 4 327 matchs (2014-15 à 2026-27). Fenêtre glissante sans fuite, ajustement refait à chaque jour de
match sur les 1 500 jours précédents. Hyperparamètres choisis sur 2018-19 à 2022-23 par RPS de validation, puis
figés : demi-vie 365 jours, σ = 0,15, K = 20, note d'entrée d'un promu 1 500. Test : 2023-24 à 2025-26.

| Modèle | RPS | Log-loss | Brier | Log-perte score exact | ΔRPS contre E [IC 95 %] |
|---|---|---|---|---|---|
| (1) Fréquences de base | 0,2326 | 1,0688 | 0,6467 | — | +0,0244 [+0,0167 ; +0,0312] |
| (3) Ancien modèle | 0,2153 | 1,0195 | 0,6119 | 3,0456 | +0,0070 [+0,0028 ; +0,0115] |
| (2) B. Elo → λ | 0,2082 | 0,9997 | 0,5974 | 2,9888 | −0,0001 [−0,0014 ; +0,0013] |
| **E. Dixon-Coles + a priori Elo** | **0,2082** | **0,9997** | **0,5977** | **2,9745** | référence |
| (4) Cotes de clôture | 0,2027 | 0,9816 | 0,5856 | — | −0,0055 [−0,0088 ; −0,0024] |

### Étanchéité entre réglage et test

**Confirmation : le choix de la demi-vie, de σ, de la note d'entrée des promus, du K de l'Elo et de la puissance
de recalibrage n'utilise aucun match de 2023-24 à 2025-26, ni de 2026-27.** Ce n'est pas une déclaration
d'intention, c'est imposé par le script :

- pendant le réglage, le jeu de données visible est tronqué au dernier match de la validation (3 juin 2023,
  3 319 matchs) : l'Elo, la pente Elo → buts, les ajustements Dixon-Coles et le recalibrage ne reçoivent que
  ces matchs ;
- toute tentative de prédire ou d'évaluer un match postérieur pendant cette phase arrête le script ;
- les réglages sont gelés, puis le test est ouvert une seule fois.

Le backtest relancé avec ce garde-fou redonne exactement les réglages et les chiffres précédents, ce qui montre
que la version antérieure ne fuyait pas non plus.

Trois réserves, à écrire dans le mémoire :

1. **Le test a été vu avant que le protocole final soit écrit.** En phase 1, le backtest exploratoire a affiché
   les résultats de 2023-24 à 2025-26 pour deux réglages (120 jours / σ = 0,25, puis 730 jours / σ = 0,06).
   C'est après cela qu'ont été arrêtés la grille de valeurs candidates, le passage de deux à cinq saisons de
   validation et le critère de choix. La sélection ne lit pas le test, mais celui qui a défini la sélection
   l'avait lu. L'effet possible est borné par la platitude de la surface : sur la validation, toute la grille
   tient entre 0,2076 et 0,2105.
2. **Les choix de structure ont été faits en connaissant le test** : garder ρ, garder la pondération, afficher
   la moyenne prédictive, reformuler la règle 5.
3. **Les 90 matchs de 2026-27 ont aussi été vus** en phase 1.

La seule évaluation réellement vierge est donc **prospective** : les matchs à partir de la J11 de 2026-27, que
personne n'a encore vus. Les paramètres étant régénérés et horodatés à chaque synchro, il suffirait de conserver
chaque prédiction d'avant-match pour disposer, en fin de saison, d'un test que rien n'a pu contaminer. C'est
l'objet du journal prospectif décrit au § 13.

Lecture :

- **E et B sont indiscernables sur le 1/N/2.** RPS identique à quatre décimales, log-loss identique.
- **E est meilleur que B sur le score exact**, et cette fois l'écart est mesuré : −0,0143 [−0,0273 ; −0,0009]
  sur l'ensemble du test.
- **Le marché reste devant**, de 0,0055 de RPS et 0,018 de log-loss. L'intervalle exclut zéro.

### E contre B, saison par saison

| Saison | n | RPS E | RPS B | ΔRPS (E − B) | Score exact E | Score exact B | Δscore exact (E − B) |
|---|---|---|---|---|---|---|---|
| 2023-24 | 306 | 0,2125 | 0,2138 | −0,0013 [−0,0034 ; +0,0009] | 2,8851 | 2,9006 | −0,0155 [−0,0354 ; +0,0034] |
| 2024-25 | 306 | 0,2059 | 0,2048 | +0,0011 [−0,0015 ; +0,0039] | 2,9954 | 3,0170 | −0,0216 [−0,0463 ; +0,0024] |
| 2025-26 | 306 | 0,2063 | 0,2059 | +0,0004 [−0,0017 ; +0,0025] | 3,0430 | 3,0486 | −0,0057 [−0,0331 ; +0,0203] |

Sur le 1/N/2, E gagne une saison et en perd deux, toujours dans le bruit. Sur le score exact, E est devant les
trois saisons, mais **aucune saison prise seule n'est significative** : l'avantage n'apparaît qu'en cumul.

### Petit échantillon et promus (RPS)

| Tranche | n | Ancien modèle | B. Elo | E | E sans a priori Elo | Cotes | E − cotes [IC 95 %] |
|---|---|---|---|---|---|---|---|
| J1 à J5 | 135 | 0,2244 | 0,2011 | 0,2002 | 0,1999 | 0,1962 | +0,0040 [−0,0047 ; +0,0136] |
| J6 à J11 | 164 | 0,2201 | 0,2057 | 0,2087 | 0,2103 | 0,1991 | +0,0096 [+0,0015 ; +0,0172] |
| J12 et après | 619 | 0,2120 | 0,2104 | 0,2099 | 0,2105 | 0,2050 | +0,0048 [+0,0012 ; +0,0086] |
| Avec un promu | 258 | 0,2159 | 0,2091 | 0,2102 | 0,2107 | 0,2021 | +0,0081 [+0,0017 ; +0,0143] |
| Sans promu | 660 | 0,2150 | 0,2078 | 0,2075 | 0,2082 | 0,2029 | +0,0045 [+0,0007 ; +0,0084] |

- Avec l'historique, le modèle est utilisable dès la J1 ; l'ancien modèle ne s'en approche qu'après la J12.
- **J6 à J11 est la tranche la plus faible face au marché** (+0,0096), et c'est celle où nous sommes aujourd'hui.
  Hypothèse : les cotes intègrent plus vite les changements d'intersaison. Non vérifiée.
- L'écart au marché est près de deux fois plus grand sur les matchs avec un promu (0,0081 contre 0,0045).
- Sur la saison en cours (90 matchs) : E 0,2018, B 0,2027, cotes 0,1949. Intervalles très larges.

---

## 4. Amendement 4 — moyenne prédictive et surcroît de confiance

La probabilité affichée est la **moyenne prédictive** : la grille est intégrée sur l'incertitude a posteriori des
forces (approximation de Laplace diagonale, quadrature de Gauss-Hermite 5 × 5, donc déterministe). C'est cette
grille qui est stockée dans le JSON, affichée et échantillonnée par le moteur.

**Elle ne corrige pas le surcroît de confiance.**

| Tranche prédite ≥ 70 % | Prédit | Observé | n |
|---|---|---|---|
| Estimation ponctuelle | 76,6 % | 69,0 % | 71 |
| Moyenne prédictive | 76,5 % | 67,6 % | 68 |
| Recalibrée (puissance 0,9) | 76,3 % | 69,0 % | 42 |
| Cotes, normalisation proportionnelle | 75,3 % | 75,3 % | 85 |

Écart moyenne prédictive − estimation ponctuelle : Δlog-loss = −0,0002 [−0,0007 ; +0,0002]. L'incertitude
d'estimation des forces est trop faible pour déplacer les probabilités : sur Marseille – Le Mans, 71,7 % au lieu
de 72,1 %. Le surcroît de confiance ne vient donc pas de là. Il vient de ce que le modèle ignore (effectif,
forme réelle, rotation), et qu'aucun de nos paramètres ne représente.

Le **recalibrage par puissance**, appris sur la validation (k = 0,9), n'améliore pas le log-loss hors
échantillon : +0,0006 [−0,0022 ; +0,0032]. **Il n'est pas ajouté**, conformément à la consigne.

Conséquence pour l'interface : le surcroît de confiance est signalé en clair dans le bloc « hypothèses et
paramètres », et l'intervalle affiché (59 à 83 % pour l'OM contre Le Mans) est plus parlant que le pourcentage
central. Avec 68 cas, l'écart observé (−9 points) a lui-même une incertitude de l'ordre de ± 11 points.

---

## 5. Amendement 5 — probabilités en direct et cartons rouges

Modèle génératif : (1) scénario de cartons rouges, au plus un par équipe, indépendant du score ; (2) score final
tiré dans la grille ; (3) minutes des buts de densité proportionnelle au profil temporel, inclinée par
l'infériorité numérique.

À l'instant t, on connaît le score (a, b) et les rouges déjà sortis. La loi du score final **marginalise sur les
rouges futurs compatibles avec cette histoire** :

```
P(x, y | histoire à t) ∝ G(x, y) · C(x, a) · C(y, b) · E_rouges futurs [ L_dom(x) · L_ext(y) ]
L(x) = Z^(−a) · ((Z − A) / Z)^(x − a)
```

A est la masse d'intensité déjà écoulée (fixée par l'histoire), Z la masse totale (qui dépend des rouges à
venir). L'espérance porte sur « pas de rouge » et sur six tranches de temps restantes par équipe, pondérées par
la loi a priori de la minute du rouge sachant qu'il n'est pas encore sorti (49 scénarios au plus).

Propriétés vérifiées par les contrôles :

- à t = 0, la probabilité est exactement la prédiction d'avant-match (écart 1,4 × 10⁻¹⁷) ;
- au coup de sifflet final, elle vaut 1 pour le résultat réalisé ;
- **invariance** : même histoire jusqu'à t, rouge futur supprimé, retardé ou attribué à l'autre équipe → même
  probabilité (écart exactement nul) ; après le rouge, elle se déplace (jusqu'à 28 points dans le match testé) ;
- **calibration contre le générateur** : sur 6 000 matchs, l'écart moyen entre probabilité annoncée et fréquence
  réalisée est de 0,5 point à la 30e minute et de 0,6 point à la 70e.

Approximation assumée : l'intégrale sur la minute du rouge futur est une quadrature à six points, alors que le
générateur tire cette minute en continu. L'erreur est incluse dans les 0,5 à 0,6 point ci-dessus.

Hypothèses non mesurables sur nos données (pas de minute des cartons) : la minute d'un rouge suit une densité
croissante, F(u) = (u / durée)² ; une équipe réduite marque à un rythme × 0,67 et son adversaire × 1,25. Ces
valeurs n'agissent que sur le **moment** des buts, jamais sur leur nombre.

---

## 6. Amendement 6 — matchs hors Ligue 1 et ClubElo

- Hors Ligue 1 (Europa League, Coupe de France), ou dès qu'un club est inconnu du modèle, **aucune prédiction
  n'est transmise**. L'interface remplace la barre 1/N/2 par un message explicite, avant le match et pendant le
  déroulé ; la simulation reste jouable mais est étiquetée illustrative et non calibrée.
- **ClubElo est toujours indisponible** : HTTP 502 à chaque nouvelle tentative pendant la phase 2. L'Elo interne
  reste donc la seule source. Sans rating commun aux championnats, les matchs européens ne peuvent pas être
  couverts.

---

## 7. Amendement 7 — précisions de méthode

**Intervalles.** Bootstrap apparié par blocs, 2 000 rééchantillonnages, graine fixe. Un bloc est une journée :
suite de matchs séparés de moins de deux jours. Les pertes des deux modèles
comparés sont rééchantillonnées ensemble. Ces intervalles sont plus larges que les erreurs-types de la phase 1 :
pour E contre B, ± 0,0013 au lieu de ± 0,0005.

**Cotes.** Colonnes de clôture de football-data.co.uk : `AvgCH / AvgCD / AvgCA` (moyenne du marché) pour les
1 008 matchs du test et de la saison en cours, et depuis 2019-20 ; `PSCH / PSCD / PSCA` (Pinnacle) de 2014-15 à
2018-19, saisons qui ne servent qu'à l'historique. Aucune cote d'ouverture n'est utilisée. Deux normalisations
comparées :

| Méthode | RPS | Log-loss |
|---|---|---|
| Proportionnelle (inverse des cotes divisé par leur somme) | 0,2027 | 0,9816 |
| Puissance (k tel que Σ (1/cote)^k = 1) | 0,2027 | 0,9812 |

La différence est négligeable ; la comparaison au marché ne dépend pas de ce choix. La méthode proportionnelle
est la référence du rapport. Les cotes sont un point de comparaison, jamais une entrée.

**xG.** Colonnes `HxG / AxG` du fichier 2026-27 de football-data.co.uk (90 matchs). La notice du site
(`notes.txt`) les définit seulement comme « Home / Away Team expected goals » : **le fournisseur et le modèle
de xG ne sont pas indiqués**. Tant que la provenance n'est pas établie et qu'une saison complète n'est pas
disponible, ces valeurs sont stockées à titre informatif (`xg.used = false`) et ne déplacent rien.

---

## 8. Contrôles

`bun scripts/check-simulation.ts` depuis `frontend/` : 74 contrôles, tous passent. Le tableau reprend les mesures de la v1 ; s'y ajoutent les
remplacements, l'explication de la prédiction et la bascule de la règle 1/N/2.

| Famille | Résultat |
|---|---|
| Contrôles d'origine (15) | passent avec le nouveau moteur par défaut : 2,77 buts, 26,4 tirs, 3,7 jaunes, 8,0 remplacements |
| Convergence, modèle calibré (6 000 graines) | simulé 71,0 / 16,9 / 12,1 %, prédit 71,7 / 17,0 / 11,3 % ; écart max 1,95 σ ; pire case de score 2,38 σ |
| Convergence, repli sans modèle | écart max 0,76 σ |
| Performance | 7,5 ms par match (hors navigateur) |
| Probabilités en direct | voir § 5 |
| Fréquences simulées contre mesurées | tirs 26,4 / 26,3 ; corners 9,8 / 9,8 ; fautes 24,6 / 24,6 ; jaunes 3,78 / 3,79 ; rouges 0,21 / 0,22 ; buts en 1re période 43,8 % / 44,0 % |
| Multiplex | 8 affiches réelles prédites ; match déjà joué : score réel, non simulé ; repli étiqueté illustratif ; hors Ligue 1 : rien de transmis |

Non vérifié : le rendu dans le navigateur. `tsc` passe sur les trois paquets ; `next build` compile, puis échoue
au prérendu faute de base de données locale dans cet environnement. `bun run lint` signale une erreur
préexistante, sans rapport, dans un composant de la Fan Zone.

---

## 9. Paramètres exposés à l'interface

Tous sont dans `MatchSimulationInput.model` (ou dans le JSON complet côté serveur).

| Paramètre | Champ | Provenance |
|---|---|---|
| Grille de scores prédite | `model.grid` | Dixon-Coles, moyenne prédictive, calculée hors ligne |
| Probabilités 1/N/2 | dérivées de la grille | idem |
| Buts attendus | `model.lambdaHome`, `model.lambdaAway` | moyennes de la grille |
| Intervalle à 90 % | `provenance.interval` | 1 000 tirages des forces dans leur loi a posteriori |
| Estimation ponctuelle | `provenance.pointEstimate` | sans incertitude sur les forces |
| Force d'attaque et de défense | `provenance.home.att`, `.def` (échelle log) | ajustement sur l'historique pondéré |
| Elo | `provenance.home.elo` | Elo interne, résultats de Ligue 1 |
| Statut promu | `provenance.home.promoted` | composition des saisons |
| Taille d'échantillon effective | `provenance.home.effectiveMatches` | somme des poids temporels |
| Avantage du domicile | `provenance.homeFactor` (× 1,23 aujourd'hui) | estimé |
| Correction des petits scores | `provenance.rho` (−0,056) | estimée |
| Fraîcheur | `provenance.dataThrough`, `generatedAt`, `matchesUsed` | date du dernier match pris en compte |
| Origine de la prédiction | `provenance.source` | « calendrier » (affiche réelle) ou « forces » |
| Fréquences d'événements | `model.eventRates` | mesurées sur 2023-24 à 2025-26 |
| Statut des composants | `params.components` (serveur) | dernier backtest |
| Résumé du backtest | `params.backtest` (serveur) | dernier backtest |
| Origine du multiplex | `MultiplexFixture.source` | « calendrier » ou « illustratif » |
| Matchs de la journée déjà joués | `SimulationModelData.played` | score réel de football-data.org, jamais simulé |
| Mention de prudence | `provenance.highConfidence` | calibration mesurée au-dessus de 70 % dans le dernier backtest |
| Explication « Pourquoi 45 % ? » | `SimulationModelData.explanation` | recalcul de la prédiction, facteurs neutralisés |

**« Pourquoi 45 % ? »** (`packages/match-model/src/explain.ts`). Le point de départ est l'affiche de deux clubs moyens sur
terrain neutre. Quatre facteurs l'en éloignent : le niveau (forces attendues d'après l'Elo), le domicile, puis ce que les
attaques et les défenses ajoutent à ce niveau attendu. Neutraliser les facteurs l'un après l'autre donnerait des parts qui
dépendent de l'ordre. On prend donc la moyenne sur tous les ordres (valeur de Shapley) : les parts s'additionnent jusqu'à
la prédiction. L'incertitude sur les forces et ρ restent en place dans tous les calculs. Ces parts décrivent le modèle, pas
les causes d'un résultat, et n'existent que pour la Ligue 1.

Affichage avant le match : chaque pourcentage est suivi de son intervalle à 90 % (« 72 %, entre 59 et 83 % »).
Quand l'issue la plus probable atteint 70 %, une mention de prudence cite la calibration mesurée (77 % annoncés,
68 % observés, 68 cas). L'intervalle ne couvre que l'incertitude sur les forces : il ne corrige pas le surcroît
de confiance, d'où les deux informations côte à côte. En cours de match, ni l'un ni l'autre n'est affiché : une
probabilité élevée y vient du score, pas du modèle de forces.

En cours de match, la règle 1/N/2 affiche la variation depuis le dernier but ou carton rouge simulé. La limite glisse en
350 ms et la zone balayée reste hachurée 1,2 s ; à ×10 et en mouvement réduit, la nouvelle position est directe et la
variation reste écrite. Un but refusé n'est pas une bascule.

Multiplex : un match de la journée déjà joué affiche son score réel, étiqueté « score réel ». Il n'est ni
prédit ni simulé, et il n'est pas rajouté au classement en direct, qui le compte déjà.

Aucun facteur d'ajustement (absences, composition, repos, enjeu) n'est exposé, parce qu'aucun n'est appliqué.
Le scénario « non validé » prévu par la règle 5 n'est pas implémenté en v1.

---

## 10. Valeurs par défaut et hypothèses à connaître

| Sujet | Valeur | Statut |
|---|---|---|
| Temps additionnel | 1 à 4 min, puis 2 à 6 min | non mesuré |
| Passe décisive sur un but | 72 % | non mesuré |
| Hors-jeu | 1,9 par équipe | non mesuré |
| But validé après contrôle VAR | 7 % des buts | non mesuré |
| But refusé par la VAR | 0,045 par équipe | non mesuré |
| Remplacements, règles générales : nombre et minutes | 3 à 5 par équipe, 2 ou 3 fenêtres après la 55e | choisi, non mesuré |
| Remplacements, règles générales : qui sort, qui entre | un entrant ne ressort pas ; poste pour poste, puis une ligne plus haut (menée) ou plus bas (devant) possible dès la 70e | choisi, non mesuré |
| Effet d'un carton rouge | × 0,67 / × 1,25, sur le moment des buts seulement | littérature, à vérifier |
| Minute d'un carton rouge | densité croissante | hypothèse |
| xG par tir | tirés dans des plages fixes | décoratif |
| Profil temporel des buts | uniforme dans chaque période, 44 % avant la pause | seul le partage par période est mesuré |
| Lien tirs / corners et rapport de forces | une pente unique sur l'écart de buts attendus | mesuré ; attendu propre et adverse non séparables (colinéaires) |
| Note d'entrée d'un promu | 1 500 (moyenne actuelle de la ligue : 1 633) | choisie sur la validation ; surface très plate (0,2087 à 0,2093) |
| A priori sur γ à huis clos | N(γ, 0,2²) | fixé, non réglé |

Aucune de ces valeurs non mesurées n'agit sur le score ni sur les probabilités d'avant-match.

**Remplacements.** L'OM suit les habitudes mesurées de son entraîneur : voir [changements-om.md](changements-om.md). Les autres équipes suivent
les règles générales de `frontend/src/lib/simulation/substitutions.ts`, qui n'ont pas été réglées sur des matchs réels : football-data.co.uk ne donne pas les changements, et les feuilles archivées (`match_sheets`) ne gardent ni
le poste du joueur ni le score au moment où il sort. Mesurer demanderait une source dont les conditions l'autorisent.
Le tirage des changements est séparé du reste : à graine égale, buts, cartons et probabilités sont les mêmes avec ou sans
banc (contrôlé sur 300 graines).

---

## 11. Limites

- Le modèle ne bat ni le marché ni, sur le 1/N/2, un simple Elo. Son apport propre est la grille de scores.
- Il est trop confiant au-dessus de 70 %, et rien dans la v1 ne le corrige.
- Il ignore compositions, absences, entraîneurs, repos et enchaînement européen.
- Les promus et la tranche J6 à J11 sont ses points faibles face au marché.
- Un carton rouge ne change pas le nombre de buts simulés.
- Trois saisons de test : un effet inférieur à 0,002 de RPS environ n'est pas mesurable.

## 12. Mise en service

1. Appliquer les migrations `20261114120000_simulation_params.sql` et `20261114130000_prediction_log.sql`. Sans la première, la synchro
   journalise un avertissement et le site utilise la copie de référence du dépôt. Sans la seconde, **l'étape de
   synchro échoue** (code de sortie 1) à chaque exécution.
2. La synchro existante régénère les paramètres dès que le nombre de matchs de Ligue 1 joués augmente ou que la
   journée à prédire change : une requête de plus à football-data.org par exécution (3 au total).
3. Relancer `model:ingest` puis `model:fit` environ une fois par mois pour rafraîchir statistiques et cotes, et
   `model:backtest` en fin de saison.

---

## 13. Journal prospectif

But : disposer en fin de saison d'un test que rien n'a pu contaminer. Chaque prédiction est consignée avant le
coup d'envoi, dans une table que personne ne peut retoucher, avec des hyperparamètres gelés.

### Table `prediction_log` (migration `20261114130000_prediction_log.sql`)

Une ligne par affiche de Ligue 1 et par jeu de paramètres.

| Colonne | Contenu |
|---|---|
| `match_id` | identifiant football-data.org du match |
| `season`, `matchday`, `home_team`, `away_team` | affiche |
| `kickoff` | date et heure du coup d'envoi au moment de la prédiction |
| `written_at` | horodatage de la prédiction, **imposé par la base** |
| `params_hash` | SHA-256 des paramètres qui déterminent la prédiction (niveau de ligue, forces, hyperparamètres) |
| `hyper_hash` | SHA-256 des hyperparamètres gelés |
| `code_commit` | commit Git du code qui a produit la prédiction (`GITHUB_SHA` dans le workflow) |
| `data_through` | date du dernier match pris en compte |
| `grid` | grille de scores complète (11 × 11) |
| `p_home`, `p_draw`, `p_away` | probabilités 1/N/2 |
| `probability_interval` | intervalle à 90 % de chaque issue |
| `lambda_home`, `lambda_away` | buts attendus |

Garanties, portées par des déclencheurs en base et non par le code applicatif :

- **écriture seule** : `UPDATE`, `DELETE`, `TRUNCATE` et `INSERT … ON CONFLICT DO UPDATE` sont refusés, y
  compris pour le rôle qui écrit ;
- **refus après le coup d'envoi** : une ligne dont le coup d'envoi est passé est rejetée ; l'horodatage étant
  réécrit par la base, l'antidater ne sert à rien ;
- **pas de doublon** : la même prédiction (même match, mêmes paramètres, même coup d'envoi) n'est écrite
  qu'une fois ; de nouveaux paramètres ajoutent une ligne sans toucher à l'ancienne.

Limite à connaître : un administrateur de la base peut toujours supprimer un déclencheur ou la table. Le
journal protège contre l'erreur et la tentation, pas contre un accès propriétaire délibéré.

### Alimentation

À chaque synchro, **toute affiche de Ligue 1 non jouée dont le coup d'envoi est dans les 14 jours** est
consignée si elle ne l'est pas déjà, quelle que soit sa journée : journée en cours, journée suivante, match en
retard. Au 14 novembre 2026, cela fait 11 affiches (les 9 de la J11 et 2 de la J12).

- Les affiches de la journée en cours reprennent exactement la prédiction affichée sur le site.
- Les autres sont calculées depuis les mêmes paramètres par la même formule, à l'arrondi des forces près
  (4 décimales).

Quand un résultat arrive, les paramètres changent et chaque affiche à venir reçoit une nouvelle ligne.
**Pour chaque match, c'est la dernière ligne écrite avant le coup d'envoi qui sera évaluée.** Une affiche est
donc typiquement prédite plusieurs fois, de J−14 au dernier passage de la synchro avant le match.

Non couvert : une affiche dont l'horaire n'est pas fixé et dont la date provisoire est déjà passée.

### Complétude : la synchro échoue si des lignes manquent

Après l'écriture, la synchro relit le journal et compte, pour les paramètres courants, les affiches attendues
qui y figurent. **S'il y en a moins que d'affiches attendues, ou si la table est inaccessible, l'étape de
synchro du workflow sort en code 1.** Le reste de la synchro (calendrier, classement, actus) est exécuté
avant ; seul le statut final change.

Le décompte porte sur les lignes présentes, pas sur les seules lignes nouvelles : une synchro qui retrouve
ses prédictions déjà consignées écrit zéro ligne et n'échoue pas. Un match qui commence entre le calcul et
l'écriture est refusé par la base et retiré du nombre attendu.

Un échec de régénération des paramètres (API indisponible, table `simulation_params` illisible) reste un
simple avertissement et n'empêche pas la consignation.

### Gel des hyperparamètres et trace du code

`packages/match-model/src/frozen-hyper.ts` fixe pour 2026-27 : demi-vie 365 jours, σ = 0,15, fenêtre 1 500
jours, Elo K = 20, promu 1 500, avantage du domicile 60. La production lit ce fichier et **ne suit plus le
dernier backtest** : le relancer ne change rien aux prédictions. Une saison sans entrée gelée fait échouer la
génération des paramètres au lieu de retomber silencieusement sur une valeur par défaut.

Le code du modèle, lui, n'est pas gelé : il est **tracé**. Chaque ligne porte le commit qui l'a produite, et le
rapport prospectif liste les versions rencontrées. Un changement de code en cours de saison n'est donc pas
empêché, mais il ne peut plus passer inaperçu ; c'est au lecteur du rapport de vérifier, commit par commit,
qu'il ne touche pas l'ajustement.

### Évaluation : `bun run model:prospective`

À lancer après `bun run model:ingest`, qui récupère résultats et cotes de clôture. Le script est en lecture
seule. Il garde la dernière prédiction d'avant-match de chaque rencontre, la joint au résultat et aux cotes
(`AvgC*`, normalisation proportionnelle) par saison et affiche, puis écrit `docs/simulation-prospectif-<saison>.md`
avec :

- RPS, log-loss, Brier et log-perte du score exact, chacun avec son intervalle à 95 % ;
- les mêmes mesures pour les cotes de clôture et pour les fréquences de base des saisons précédentes ;
- l'écart apparié modèle − cotes, avec intervalle ;
- la table de calibration par tranche de probabilité, modèle et cotes côte à côte ;
- le nombre de jeux d'hyperparamètres et de versions du code rencontrés, avec un avertissement au-delà d'un.

Intervalles par bootstrap par blocs de journées, 2 000 rééchantillonnages. En dessous de 100 matchs, le rapport
prévient que l'échantillon est trop petit pour conclure. Sur le reste de la saison (24 journées, 216 matchs au
plus), un écart de RPS inférieur à 0,007 environ restera invisible : le journal vaut surtout par accumulation
sur plusieurs saisons.

### Contrôles : `bun run model:check-log`

39 contrôles, tous passent ([sortie](simulation-journal-controles-sortie.txt)). La migration réelle est
exécutée dans un Postgres embarqué en mémoire (PGlite) : ce sont les vrais déclencheurs qui sont testés.
Aucune base réelle n'a été touchée, et la migration n'a pas été appliquée en production.

| Famille | Ce qui est vérifié |
|---|---|
| Écriture seule | `UPDATE`, `DELETE`, `TRUNCATE` et écrasement par `ON CONFLICT DO UPDATE` refusés ; pas de doublon ; ancienne ligne intacte |
| Refus après le coup d'envoi | écarté côté application ; refusé par la base quand on contourne l'application ; antidatage inopérant |
| Fenêtre de 14 jours | 19 affiches d'un calendrier fictif consignées (J11, J12, match en retard) ; J13, match joué et date dépassée exclus ; limite à la minute près |
| Contenu | grille, 1/N/2, intervalle, λ, empreintes, commit ; affiche de la journée identique au site ; affiche retour recalculée depuis les forces |
| Complétude | 19 écrites pour 19 attendues ; 18 pour 19 → erreur ; table absente → erreur ; relance sans réécriture ; dry run sans écriture |
| Empreinte et commit | insensible à l'ordre des clés d'un jsonb relu, sensible à un changement de force de 0,001 ; `GITHUB_SHA` prioritaire |
| Gel | hyperparamètres 2026-27 gelés ; saison sans gel refusée |
| Évaluation | dernière prédiction d'avant-match retenue ; prédiction égale aux cotes → écart nul ; journal vide géré ; changement d'hyperparamètres ou de code signalé |

Non testé de bout en bout : le code de sortie du processus de synchro lui-même, qui demande une base et les
API externes. Le contrôle vérifie que l'erreur de journal est levée et que la synchro la compte comme un échec.

---

## 14. Gros favoris et promus : deux questions tranchées (25 décembre 2026)

**Le modèle ne change pas** : ni réglage, ni version, ni prédiction consignée. Tables complètes :
[gros favoris](simulation-favoris-resultats.md), [promus](simulation-promus-resultats.md).

### Gros favoris (`bun run model:favorites`)

Les 68 cas du § 4 deviennent 329 : 3 187 matchs testés, de 2017-18 à 2026-27, parmi les 4 327 du dépôt. Les trois
premières saisons rodent l'Elo et ouvrent le réglage. Réglages et corrections sont rechoisis avant chaque saison
sur les seules saisons précédentes.

- Au-dessus de 70 %, le modèle annonce 78,2 % et observe 73,6 % : −4,6 points [−9,5 ; +0,1]. L'écart est plus
  petit que les 9 points du § 4. Un surcroît de confiance reste probable, mais il n'est pas démontré selon la règle fixée
  avant le calcul. Avec des blocs d'une saison (10 blocs seulement), l'intervalle exclut zéro : [−8,2 ; −0,7].
- Aucune des deux corrections essayées n'améliore les prédictions. Δlog-loss : puissance +0,0005
  [−0,0005 ; +0,0015], favoris seuls +0,0004 [−0,0002 ; +0,0009]. **Non retenues.**

### Promus (`bun run model:promoted`)

- L'écart avec les cotes est de 0,0081 avec un promu (258 matchs) et de 0,0045 sans. La différence entre les deux,
  +0,0036 [−0,0042 ; +0,0108], n'est pas démontrée.
- Aucune note de Ligue 2 n'a été testée. À la place, on a donné au modèle des notes qui trichent, tirées de la saison
  testée. Avec le niveau de fin de saison, ΔRPS = −0,0024 [−0,0052 ; +0,0003] ; avec la meilleure note a
  posteriori de chaque club, −0,0031 [−0,0096 ; +0,0036]. Même ainsi, le gain de RPS n'est pas démontrable sur ces
  258 matchs. (Le log-loss, lui, exclut de peu zéro dans le premier cas : −0,0082 [−0,0162 ; −0,0003].)
- Une note de Ligue 2, qui ignore la suite, ferait en principe moins bien. **Idée non adoptée, rien n'a été téléchargé.**

Source envisagée, lue le 25 décembre 2026 : football-data.co.uk propose la Ligue 2 (`F2.csv`), gratuitement et sans
limite de téléchargement écrite. Sa page de données réserve l'usage aux particuliers et exclut les produits
commerciaux ou d'entraînement utilisant robots ou IA. **Cette restriction concerne aussi l'historique de Ligue 1 déjà
dans le dépôt : à vérifier avec le site avant la mise en ligne.**
