# Remplacements de l'OM : résultats de l'étude

Fichier généré par `bun scripts/study-substitutions.ts` depuis `frontend/`. Ne pas modifier à la main. Lecture et méthode :
[changements-om.md](changements-om.md).

21 matchs dirigés par Bruno Génésio, du 2026-08-21 au 2026-12-20. Source : résumés de match d'ESPN. Seules des
tendances agrégées figurent ici.

## Nombre et minutes

| OM | Matchs | Changements par match | Fenêtres | Minute moyenne | Premier changement voulu |
|---|---|---|---|---|---|
| Tous les matchs | 21 | 4,5 | 2,6 | 74,8 | 68,6 |
| Domicile | 10 | 4,5 | 2,5 | 76,3 | 73,5 |
| Extérieur | 11 | 4,5 | 2,7 | 73,4 | 64,2 |
| Ligue 1 | 14 | 4,4 | 2,6 | 77,7 | 72,4 |
| Europa League | 6 | 4,5 | 2,7 | 69,5 | 61,2 |
| Coupe de France | 1 | 5,0 | 2,0 | 67,0 | 61,0 |
| 4 jours de repos ou moins | 11 | 4,3 | 2,6 | 75,2 | 69,7 |
| Plus de 4 jours | 9 | 4,7 | 2,6 | 73,4 | 66,6 |

| Tous les matchs | Matchs | Changements par match | Fenêtres | Minute moyenne | Premier changement voulu |
|---|---|---|---|---|---|
| OM | 21 | 4,5 | 2,6 | 74,8 | 68,6 |
| Adversaires | 21 | 4,6 | 2,9 | 72,8 | 59,7 |
| OM, 10 premiers matchs | 10 | 5,0 | 3,0 | 72,5 | 63,1 |
| OM, 11 derniers | 11 | 4,0 | 2,3 | 77,4 | 73,6 |
| Adversaires, 11 derniers | 11 | 4,5 | 2,9 | 71,7 | 59,8 |

Une fenêtre regroupe les changements d'un même arrêt de jeu, mi-temps comprise. Plus petit écart entre deux fenêtres de l'OM : 3 minutes (34 cas). « Voulu » : ni blessure, ni première période.

| Changements dans le match | OM | Adversaires |
|---|---|---|
| 0 | 0 | 0 |
| 1 | 0 | 0 |
| 2 | 1 | 0 |
| 3 | 3 | 1 |
| 4 | 2 | 7 |
| 5 | 15 | 13 |

| Joueurs par fenêtre | OM | Adversaires |
|---|---|---|
| 1 | 24 | 31 |
| 2 | 23 | 25 |
| 3 | 8 | 5 |
| 4 | 0 | 0 |
| 5 | 0 | 0 |

## Selon le score au moment du changement

| Score | OM : changements | OM : minute moyenne | Adversaires : changements | Adversaires : minute moyenne |
|---|---|---|---|---|
| Mené | 30 | 70,9 | 53 | 72,3 |
| Match nul | 19 | 74,7 | 19 | 68,1 |
| Un but d'avance | 19 | 74,8 | 16 | 77,1 |
| Deux buts ou plus | 26 | 79,3 | 8 | 79,3 |

Blessures signalées par la source : 11 changements sur 94 pour l'OM, 4 sur 96 pour les adversaires.
Avant la pause : 2 et 0. À la pause : 4 et 7.

## Les joueurs

| Sort | Fois | Titularisations |
|---|---|---|
| A. Harit | 13 | 17 |
| H. Abdelli | 11 | 20 |
| A. Gomes | 9 | 10 |
| T. Nnadi | 9 | 11 |
| Igor Paixão | 8 | 17 |
| A. Gouiri | 8 | 19 |
| G. Kondogbia | 6 | 6 |
| N. Aguerd | 5 | 17 |
| Emerson | 4 | 10 |
| U. Garcia | 4 | 10 |
| N. Maupay | 4 | 4 |
| K. Abdallah | 3 | 5 |

| Entre | Fois | Présences sur le banc |
|---|---|---|
| K. Abdallah | 13 | 15 |
| N. Maupay | 12 | 17 |
| A. Gomes | 8 | 10 |
| F. Moumbagna | 6 | 9 |
| U. Garcia | 6 | 10 |
| T. Nnadi | 5 | 6 |
| K. Bezahaf | 5 | 13 |
| G. Kondogbia | 5 | 9 |
| N. Aguerd | 4 | 4 |
| T. Mmadi | 4 | 14 |
| D. Cornelius | 3 | 5 |
| Igor Paixão | 3 | 3 |
| N. Kamissoko | 3 | 14 |
| A. Koum | 3 | 11 |

Titulaires au moins dix fois et sortis au plus deux fois : P. Højbjerg (2 sur 15), T. Weah (2 sur 17), C. Egan-Riley (1 sur 19).

| Duo (sort → entre) | Fois | Fois où les deux étaient disponibles |
|---|---|---|
| A. Harit → K. Abdallah | 8 | 14 |
| A. Gouiri → N. Maupay | 7 | 17 |
| Emerson → U. Garcia | 4 | 10 |
| T. Nnadi → N. Maupay | 3 | 10 |
| A. Harit → K. Bezahaf | 3 | 12 |
| T. Nnadi → A. Gomes | 3 | 8 |
| U. Garcia → A. Koum | 3 | 8 |

## Réel contre simulé

1000 saisons simulées. Chaque match est rejoué avec ses vrais joueurs et son vrai score minute par minute, mais avec des habitudes
tirées des 20 autres matchs. « Dans la fourchette » : le réel tombe entre les bornes de 90 % des saisons simulées. Dernière colonne :
les règles générales, celles des adversaires.

| Mesure | Réel | Simulé | Fourchette à 90 % | Dans la fourchette | Règles générales |
|---|---|---|---|---|---|
| Changements par match | 4,5 | 4,1 | 3,7 à 4,5 | oui | 4,0 |
| Fenêtres par match | 2,6 | 2,5 | 2,3 à 2,8 | oui | 2,3 |
| Minute moyenne | 74,8 | 74,2 | 71,3 à 76,9 | oui | 69,6 |
| Premier changement voulu | 68,6 | 66,4 | 62,8 à 70,0 | oui | 62,8 |
| Part avant la 60e | 10 % | 9 % | 3 % à 16 % | oui | 13 % |
| Part de la 60e à la 69e | 21 % | 24 % | 14 % à 33 % | oui | 37 % |
| Part de la 70e à la 79e | 24 % | 27 % | 17 % à 38 % | oui | 38 % |
| Part à partir de la 80e | 45 % | 40 % | 29 % à 51 % | oui | 13 % |
| Changements par match, domicile | 4,5 | 3,9 | 3,3 à 4,5 | oui | 4,0 |
| Changements par match, extérieur | 4,5 | 4,3 | 3,7 à 4,7 | oui | 4,0 |
| Changements par match, Ligue 1 | 4,4 | 4,2 | 3,6 à 4,6 | oui | 4,0 |
| Changements par match, Europa League | 4,5 | 4,0 | 3,2 à 4,7 | oui | 4,0 |
| Changements par match, mené | 1,43 | 1,31 | 1,05 à 1,52 | oui | 1,08 |
| Minute moyenne, mené | 70,9 | 73,0 | 68,2 à 77,7 | oui | 70,7 |
| Changements par match, match nul | 0,90 | 0,85 | 0,52 à 1,14 | oui | 0,95 |
| Minute moyenne, match nul | 74,7 | 72,1 | 65,0 à 78,7 | oui | 67,6 |
| Changements par match, un but d'avance | 0,90 | 0,80 | 0,52 à 1,10 | oui | 0,91 |
| Minute moyenne, un but d'avance | 74,8 | 75,9 | 69,8 à 81,7 | oui | 70,3 |
| Changements par match, deux buts ou plus | 1,24 | 1,16 | 0,90 à 1,43 | oui | 1,07 |
| Minute moyenne, deux buts ou plus | 79,3 | 76,3 | 71,0 à 80,8 | oui | 69,9 |
| Même rôle | 62 % | 57 % | 48 % à 65 % | oui | 38 % |
| Plus offensif | 16 % | 14 % | 10 % à 20 % | oui | 9 % |
| Plus défensif | 14 % | 11 % | 6 % à 16 % | oui | 13 % |
| Central pour un autre rôle, ou latéral pour un central | 3 % | 6 % | 3 % à 11 % | oui | 14 % |
| Défenseur remplacé par un joueur plus offensif | 1 % | 4 % | 1 % à 8 % | **non** | 11 % |
| Avant-centre remplacé par un milieu axial ou un défenseur | 0 % | 1 % | 0 % à 3 % | oui | 1 % |

25 mesures sur 26 sont dans la fourchette.

| Vrais changements retrouvés, en moyenne | Habitudes de l'OM | Règles générales |
|---|---|---|
| Joueur sorti | 51 % | 42 % |
| Joueur entré | 57 % | 49 % |
| Duo exact | 14 % | 8 % |

| Sorties sur la saison | Réel | Simulé | Règles générales |
|---|---|---|---|
| A. Harit | 13 | 11,7 | 7,2 |
| H. Abdelli | 11 | 11,0 | 8,4 |
| A. Gomes | 9 | 7,2 | 4,4 |
| T. Nnadi | 9 | 6,9 | 4,5 |
| Igor Paixão | 8 | 7,8 | 9,0 |
| A. Gouiri | 8 | 8,6 | 9,9 |
| G. Kondogbia | 6 | 4,1 | 2,5 |
| N. Aguerd | 5 | 4,5 | 4,4 |
| Emerson | 4 | 2,8 | 2,9 |
| U. Garcia | 4 | 3,0 | 2,7 |

| Entrées sur la saison | Réel | Simulé | Règles générales |
|---|---|---|---|
| K. Abdallah | 13 | 12,2 | 7,8 |
| N. Maupay | 12 | 10,8 | 8,2 |
| A. Gomes | 8 | 8,0 | 6,4 |
| F. Moumbagna | 6 | 4,3 | 4,1 |
| U. Garcia | 6 | 4,9 | 3,7 |
| T. Nnadi | 5 | 4,4 | 3,8 |
| K. Bezahaf | 5 | 4,9 | 4,6 |
| G. Kondogbia | 5 | 4,6 | 5,5 |
| N. Aguerd | 4 | 2,3 | 1,3 |
| T. Mmadi | 4 | 3,7 | 6,7 |

## Les titulaires réguliers selon le score

| Joueur | Titularisations | Mené : sorties | Simulé | Match nul : sorties | Simulé | Devant : sorties | Simulé |
|---|---|---|---|---|---|---|---|
| H. Abdelli | 20 | 4 sur 14 | 3,5 | 2 sur 17 | 2,2 | 5 sur 28 | 5,4 |
| A. Gouiri | 19 | 1 sur 16 | 1,6 | 1 sur 13 | 1,8 | 6 sur 32 | 5,2 |
| C. Egan-Riley | 19 | 0 sur 16 | 0,6 | 0 sur 17 | 0,6 | 1 sur 37 | 1,3 |
| A. Harit | 17 | 0 sur 13 | 2,0 | 4 sur 10 | 2,9 | 7 sur 18 | 6,8 |
| N. Aguerd | 17 | 2 sur 16 | 1,3 | 2 sur 15 | 1,4 | 1 sur 29 | 1,8 |
| T. Weah | 17 | 0 sur 20 | 0,9 | 1 sur 10 | 0,8 | 1 sur 34 | 1,4 |
| Igor Paixão | 17 | 1 sur 7 | 1,7 | 2 sur 9 | 2,1 | 4 sur 38 | 4,0 |
| P. Højbjerg | 15 | 0 sur 16 | 1,0 | 0 sur 10 | 0,8 | 2 sur 28 | 2,1 |
| T. Nnadi | 11 | 1 sur 1 | 0,7 | 1 sur 10 | 1,5 | 6 sur 20 | 4,7 |
| Emerson | 10 | 3 sur 14 | 1,6 | 0 sur 3 | 0,2 | 0 sur 19 | 1,0 |
| U. Garcia | 10 | 1 sur 6 | 0,7 | 1 sur 13 | 1,1 | 1 sur 12 | 1,3 |
| A. Gomes | 10 | 4 sur 10 | 4,5 | 1 sur 7 | 0,9 | 3 sur 11 | 1,8 |

« 1 sur 16 » : sorti une fois, sur 16 changements choisis (hors blessure) pendant qu'il était sur le terrain. « Simulé » :
sorties par saison simulée, à comparer au premier nombre.

## Réglage du retour vers la moyenne

Vraisemblance (log) d'un match que l'estimation n'a pas vu : plus c'est haut, mieux c'est. Valeurs retenues : 2
pour les minutes, 3 pour les sortants (3 pour l'effet du score sur chacun), 1 pour les entrants.

| Cas moyens ajoutés | Minutes | Sortants | Entrants |
|---|---|---|---|
| 0,5 | -176,7 | -164,5 | -114,5 |
| 1 | -175,6 | -157,5 | -114,5 |
| 2 | -175,3 | -154,2 | -117,4 |
| 3 | -175,5 | -153,8 | -120,3 |
| 4 | -175,8 | -154,1 | -122,8 |
| 6 | -176,4 | -155,1 | -126,8 |
| 10 | -177,3 | -157,1 | -132,5 |
| Aucune habitude | -180,5 | -173,1 | -174,3 |
