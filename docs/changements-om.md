# Les remplacements de l'OM : étude et réglage du simulateur

Étude du 26 décembre 2026 : les 21 matchs joués par l'OM en 2026-2027 (14 de Ligue 1, 6 d'Europa League, 1 de Coupe de France), 94 changements.
Tous les chiffres sont dans [changements-om-resultats.md](changements-om-resultats.md), fichier généré. Cette page les lit et explique la méthode.

Tous ces matchs ont été dirigés par Bruno Génésio, nommé le 1er juillet 2026 ([Maxifoot](https://www.maxifoot.fr/football/article-65226.htm),
[Foot01](https://www.foot01.com/marseille/officiel-bruno-genesio-nouvel-entraineur-de-lom)). Aucun match n'est à séparer.

## Ce que disent les matchs

**« Il fait peu de changements » : non sur la saison, oui depuis novembre.** L'OM fait 4,5 changements par match, ses adversaires 4,6 dans les mêmes
matchs. Il va au bout des cinq dans 15 matchs sur 21, eux dans 13. Mais les 10 premiers matchs sont tous à cinq, et les 11 derniers à 4,0 en moyenne
(adversaires : 4,5). La coupure a été choisie après avoir vu les données : c'est un constat, pas la preuve d'un changement de méthode.

**« Il attend » : oui.** C'est ce qui explique le mieux l'impression. Son premier changement voulu (ni blessure, ni première période) arrive en moyenne à la 69e, contre la
60e pour les adversaires. 45 % de ses changements ont lieu à partir de la 80e.

**« Souvent les mêmes » : oui.**

- Harit sort 13 fois en 17 titularisations, Abdelli 11 en 20, Gomes 9 en 10, Nnadi 9 en 11.
- Abdallah entre 13 fois sur 15 présences au banc, Maupay 12 sur 17.
- Harit → Abdallah : 8 fois. Gouiri → Maupay : 7. Emerson → Garcia : 4.
- Egan-Riley n'est sorti qu'une fois en 19 titularisations, Weah 2 en 17, Højbjerg 2 en 15.

**Selon le score.** Mené, il change plus tôt : 71e en moyenne (30 changements), contre 79e avec deux buts d'avance ou plus (26). À égalité et avec un but d'avance : 75e
(19 et 19). Les deux seules fenêtres ouvertes à la pause l'ont été alors qu'il était mené : trop peu pour en faire une règle.

**Poste pour poste.** Environ six changements sur dix gardent le même rôle. Un central n'entre presque jamais pour un autre rôle (3 cas sur 93), et un défenseur
n'a laissé sa place à un joueur plus offensif qu'une fois. Mené, il ne change pas nettement de schéma : les écarts reposent sur 3 cas par type de changement.

**Mené, Gouiri sort rarement, et un avant-centre n'est pas remplacé par un joueur plus défensif.** Sur 12 sorties choisies d'un avant-centre, aucune n'a amené un milieu axial ou un défenseur, à aucun score.

| Sorties choisies (hors blessure) | Mené | Match nul | Devant |
|---|---|---|---|
| Gouiri | 1 sur 16 changements (88e, à Rennes) | 1 sur 13 (67e, contre le Celta) | 6 sur 32 |
| Paixão | 1 sur 7 (88e, à Rennes) | 2 sur 9 (72e et 71e) | 4 sur 38 |

« 1 sur 16 » : une sortie, sur 16 changements faits pendant que le joueur était sur le terrain. Gouiri sort donc rarement quand il faut un but, mais ce n'est pas « jamais ». Paixão, lui,
sort en proportion plus souvent quand l'OM n'est pas devant. Egan-Riley, Weah et Højbjerg ne sont jamais sortis quand l'OM était mené.

**Ce qui ne se voit pas.**

- **Le lieu** : même nombre à domicile et à l'extérieur (4,5). Le premier changement vient plus tôt à l'extérieur (64e contre 74e), mais l'OM y est aussi plus souvent
  mené. À score égal, l'écart est faible et n'aide pas à prévoir un match non vu. Il est gardé, atténué.
- **La fraîcheur** : après quatre jours de repos ou moins, 28 fenêtres observées pour 28,3 attendues. Un joueur qui enchaîne deux titularisations ne sort pas plus souvent
  (20 sorties pour 22,5 attendues). **Le simulateur n'a donc pas de règle de fraîcheur** : elle aurait été inventée. Ces deux calculs ont été faits une fois,
  pendant l'étude ; la commande ne les refait pas.
- **La compétition** : en Europa League, il change plus tôt (70e contre 78e), sur 6 matchs seulement. Pas de règle propre.

**Changements forcés.** La source signale 11 blessures sur 94 changements (adversaires : 4 sur 96). Elles sont exclues du choix du sortant, mais comptent dans les minutes et
dans le choix de l'entrant. Un entrant est ressorti blessé (Nnadi à Monaco) : le simulateur ne le reproduit pas. Un seul carton rouge pour l'OM : effet non étudié.

## Méthode

Chaque effet est un indice : ce qu'on a observé, divisé par ce qu'on attendait vu les joueurs présents, le score et les minutes jouées. Pour ne pas
prendre un hasard pour une habitude, on ajoute quelques cas « moyens » à chaque indice (2 pour les minutes, 3 pour le sortant, 1 pour l'entrant). Avec un cas, l'indice
reste près de la moyenne ; avec dix, il suit les faits. Une situation rare retombe sur la tendance générale de l'OM. La tendance d'un joueur à sortir dépend du score
(mené, nul, devant), avec la même prudence : trois cas moyens ajoutés. Un duo compte à partir de trois cas.

Ces trois réglages viennent d'une validation croisée : chaque match est prévu par les habitudes tirées des vingt autres.

Pendant le match, minute par minute à partir de la pause, l'entraîneur simulé ouvre ou non une fenêtre selon le score, les fenêtres déjà utilisées et le lieu. Il choisit
ensuite combien de joueurs changer, qui sort, puis qui entre. Il ne connaît jamais la suite du match.

**Règles respectées** : cinq changements en trois arrêts de jeu, la mi-temps ne comptant pas.

| Compétition | Source | Limite |
|---|---|---|
| Europa League | [UEFA, règlement 2026/27, article 56](https://documents.uefa.com/r/Regulations-of-the-UEFA-Europa-League-2026/27/Article-56-Player-replacements-and-substitutions-Online) | Un sixième changement en prolongation, que le simulateur ne joue pas |
| Ligue 1 | [LFP, règlement des compétitions 2025/2026](https://www.lfp.fr/assets/25_26_Reglement_Competitions_29_07_2024_5055b664e4.pdf) | Édition 2026/2027 non trouvée |
| Coupe de France | Extrait de l'édition 2025-2026 vu par un moteur de recherche | **Texte 2026-2027 non lu** : le site de la FFF refuse la lecture automatique |

Aucune des 42 feuilles étudiées ne dépasse cinq changements.

## Mesuré ou choisi ?

| Élément | OM | Autres équipes |
|---|---|---|
| Nombre, minutes, taille des fenêtres | mesuré | choisi |
| Qui sort (selon le score), qui entre, duos | mesuré | choisi |
| Effet du score et du lieu | mesuré, atténué | choisi (score, dès la 70e) ; rien pour le lieu |
| Blessure avant la pause | fréquence mesurée (2 cas sur 42 équipes) ; minute, sortant au hasard : choisi | absente |
| Au moins trois défenseurs, un entrant ne ressort pas | choisi | choisi |
| Force du retour vers la moyenne | choisie par validation croisée | sans objet |

## Le simulateur ressemble-t-il aux vrais matchs ?

Chaque vrai match a été rejoué 1 000 fois avec ses joueurs et son score. 25 mesures sur 26 tombent dans la fourchette des simulations. Les limites :

- **Un peu trop peu de changements** : 4,1 simulés pour 4,5 réels, dans la fourchette mais près du bord.
- **Défense** : 4 % des changements simulés remplacent un défenseur par un joueur plus offensif, contre 1 % en vrai (un cas). C'est la mesure hors fourchette.
- **Avec deux buts d'avance**, les changements simulés viennent trois minutes trop tôt (76e contre 79e).
- **Gouiri** sort encore un peu trop quand l'OM est mené : 1,6 fois par saison simulée, contre une en vrai. Un seul cas ne permet pas d'aller plus loin sans choisir une règle.
- **Le simulateur imite, il ne devine pas** : il retrouve 57 % des vrais entrants (règles générales : 49 %), 51 % des sortants (42 %) et 14 % des duos exacts (8 %).
- Le modèle a été corrigé plusieurs fois après lecture de cette comparaison et des matchs simulés : fenêtres restantes, fin de match, écart minimal entre deux fenêtres, rôles, défenseurs, sortants selon le score. Le bon résultat est donc
  un peu flatteur. Le vrai test sera la prochaine étude, sur des matchs jamais vus.
- Les rôles viennent des feuilles d'ESPN. Un joueur jamais titulaire prend le rôle de ceux qu'il remplace, à partir de trois cas (Moumbagna : milieu offensif).

## Effet sur le reste de la simulation

À graine égale, buts, minutes des buts, cartons rouges et probabilités sont identiques avant et après : 6 120 matchs comparés, sur les 306 affiches de Ligue 1. Le modèle n'est pas
touché, donc le RPS non plus. Dans un premier passage qui comparait aussi les cartons jaunes, un seul est devenu une simple faute, dans un match où tous les
joueurs de champ étaient déjà avertis.

Les **buteurs et les notes** changent un peu, puisque les titulaires restent plus longtemps. Sur 3 000 Brest – OM : les remplaçants marquent 8 % des buts de l'OM
au lieu de 9 %, et les notes moyennes bougent de quelques centièmes.

## Refaire l'étude

```bash
cd frontend
bun scripts/study-substitutions.ts         # relit les nouveaux matchs, réécrit les habitudes et les résultats
bun scripts/study-substitutions.ts --dry   # affiche sans rien écrire
```

Une fois par mois suffit, et après le mercato d'hiver : une recrue inconnue suit la tendance de son poste jusqu'à l'étude suivante. Relire ensuite le tableau « Réel contre simulé ».

- **L'entraîneur change** : dès que le site connaît le nouveau nom, l'OM revient tout seul aux règles générales. Il faut alors modifier `TEAM.coach` et `TEAM.since` dans le script, et
  attendre au moins cinq matchs.
- **Un autre club** : décrire le club dans `TEAM`, lancer l'étude, ajouter le fichier dans `habits/index.ts`. Le moteur ne change pas.

## Données et droits

La source est ESPN, avec les réserves de [sources-de-donnees.md](sources-de-donnees.md). Seuls les matchs de l'OM sont lus, une fois chacun. Les résumés bruts restent dans un dossier temporaire,
hors du dépôt, et rien n'est écrit en base. Le dépôt public contient deux fichiers tirés de ces lectures : `habits/marseille.json` et `changements-om-resultats.md`. On y trouve
des moyennes, des indices et des totaux par joueur ou par duo, avec leur nombre de cas, mais pas la liste des changements match par match.
