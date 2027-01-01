# Sources de données : ce qu'on peut utiliser, et à quel prix

Étude faite le 25/12/2026 sur le commit `21ea086`, avant la mise en ligne. Aucun code n'a été modifié.

> **Fait depuis (28/12/2026)** : Google News et toutes les photos de presse sont retirés du code. Des articles, le site ne
> garde que le titre et le lien, sans l'extrait. La mention exigée par football-data.org et la liste des autres sources sont
> au bas de chaque page (`SourceCredits.tsx`). Les sections 2 et 3 décrivent la situation **avant** ces retraits.
> ESPN reste utilisé, par décision du 26/12/2026.

**Ce document est une lecture des textes par un non-juriste, pas un avis juridique.** Les points à confier à un
professionnel sont en [section 6](#6-ce-qui-mérite-un-professionnel).

Conventions :

- **Constaté** : lu dans le code ou sur la page officielle citée, consultée le 25/12/2026.
- **Supposé** : déduction, signalée comme telle.
- **À vérifier** : la page ne tranche pas, ou n'a pas pu être lue.
- Les prix sont ceux affichés ce jour-là. Rien n'a été acheté, aucun compte créé, aucune API payante testée.

## 1. L'essentiel

1. **ESPN ne convient pas à un site public, même gratuit et sans publicité.** Les trois versions des conditions de Disney
   qui pourraient s'appliquer en France restreignent toutes la lecture automatisée et la réutilisation.
   Le site en dépend pour l'Europa League, la Coupe, les compositions, les buteurs et les statistiques.
2. **Les photos de presse et la lecture de Google News sont à retirer avant la mise en ligne.** Remplacer un fournisseur de
   statistiques n'y changerait rien.
3. **football-data.org peut rester** pour la Ligue 1 si le site est gratuit, avec une mention précise à ajouter. Avec de la
   publicité ou un abonnement, il faut d'abord demander.
4. **football-data.co.uk réserve ses fichiers aux particuliers.** Or une copie est publiée dans le dépôt GitHub, qui est public.
5. **Des remplaçants couvrent les trois compétitions**, à partir de 29 € par mois hors taxes. Le moins cher des candidats
   solides, Sportmonks, a des textes contradictoires : il faut sa réponse écrite avant de payer.

**Recommandation** : mettre en ligne une version réduite sans ESPN (0 €), puis rétablir le reste avec Sportmonks s'il
confirme par écrit, sinon avec TheStatsAPI. Détail en [section 5](#5-scénarios).

## 2. Inventaire des sources

| Source | Ce qu'elle fournit | Écrans concernés | Stocké en base |
| :--- | :--- | :--- | :--- |
| **ESPN** (interface non documentée, sans clé) | Europa League : calendrier, résultats, classement. Coupe de France : calendrier, résultats. Ligue 1 : compositions, buteurs, statistiques, forme, effectifs, feuilles de match | Accueil, bandeau, calendrier et abonnement `.ics`, classement Europa, effectif, page de match, pronostics et notes des joueurs | `football_snapshots` et `matches` (Europa, Coupe), `players` (âge, matchs, buts, passes), `match_sheets` (à la main) |
| **football-data.org** (API, clé gratuite) | Ligue 1 : calendrier, résultats, classement, entraîneurs, matchs de tous les clubs | Accueil, calendrier, classement, course à l'Europe, page de match, simulateur, pronostics | `football_snapshots`, `matches`, `clubs.coach`, `simulation_params`, `prediction_log`, `season_projections` |
| **football-data.co.uk** (fichiers CSV) | Ligue 1 depuis 2014-15 : scores, tirs, fautes, corners, cartons, cotes de clôture | Simulateur (réglage du modèle), course à l'Europe (marge d'erreur), face-à-face de la page de match | Rien de brut en base. Copie dans le dépôt : `ligue1-history.json`. Résultats dérivés dans `simulation_params` |
| **Google News** (flux RSS et pages internes) | Titres et liens de presse | Accueil, revue de presse de la page de match | `news_items` : titre, lien, source, date |
| **La Provence** (RSS) | Titres, extraits, liens, photos | Idem | `news_items` : idem, plus l'extrait et l'adresse de la photo |
| **Foot Mercato** (RSS) | Titres et liens | Revue de presse de la page de match | Rien, cache de 30 minutes |
| **Sites de presse** (`og:image`) | Photo d'illustration de chaque article | Accueil, revue de presse | Rien, adresse en cache un jour |
| **Saisie à la main** | Valeur marchande, poste, numéro, stades, corrections d'entraîneurs | Effectif, page de match | `players`, `clubs` |

### Fichiers concernés

| Source | Fichiers |
| :--- | :--- |
| ESPN, synchro | `packages/football-sync/src/` : `espn.ts`, `espn-roster.ts`, `match-sheets.ts`, `sync-players.ts`, `teams.ts`, `data-audit-cli.ts`, `index.ts` |
| ESPN, site | `frontend/src/lib/data/` : `lineup.ts`, `match-sheets.ts`, `match-lineups.ts`, `season-matches.ts`, `team-form.ts` ; route `api/lineup/[teamName]` |
| ESPN, format commun | `packages/db/src/match-sheet.ts` |
| football-data.org | `packages/football-sync/src/` : `football-data.ts`, `coaches.ts`, `simulation-model.ts`, `season-projection.ts` |
| football-data.co.uk | `packages/match-model/scripts/ingest-history.ts`, `packages/match-model/data/`, `frontend/src/lib/data/head-to-head.ts` |
| Presse | `packages/football-sync/src/news.ts`, `frontend/src/lib/data/` : `news.ts`, `match-preview.ts`, `article-image.ts` |
| Saisie à la main | `supabase/seed.production.sql`, `frontend/src/lib/data/match-presentation.ts` (stades) |

### Constats utiles

- **Les lectures d'ESPN ont déjà lieu**, bien que le site ne soit pas en ligne. Chaque synchro fait 6 requêtes à ESPN. GitHub
  en planifie 30 par jour ; Supabase Cron 30 autres, s'il est installé (non vérifié). Le contrôle quotidien
  (`audit-data.yml`) interroge aussi ESPN.
- **Le dépôt GitHub est public et sans licence.** `ligue1-history.json` y est visible, avec les statistiques et les cotes.
- **Le programme se présente comme un navigateur** (`User-Agent: Mozilla/5.0`) auprès d'ESPN et des sites de presse.
- **Google News** : `article-image.ts` rejoue un appel interne (`batchexecute`) pour retrouver l'adresse chiffrée d'un article.
- **Pas de logo de club** : le site dessine des initiales. Les photos de joueurs d'ESPN sont lues mais aucun
  composant ne les affiche.
- **Valeurs marchandes** : affichées sur la page Effectif, sans source indiquée dans le code ni à l'écran. Origine à
  retrouver.
- **Polices** : hébergées dans le dépôt, sous licence libre OFL. Rien à changer.

## 3. Conditions des sources actuelles

| Source | Site gratuit sans publicité | Site payant ou avec publicité | Stockage | Mention obligatoire |
| :--- | :--- | :--- | :--- | :--- |
| ESPN | Non | Non | Non | Sans objet |
| football-data.org | Oui, selon ma lecture | Demander d'abord | Oui pendant l'abonnement (supposé), retrait ensuite | **Oui** |
| football-data.co.uk | Incertain, demander | Non | Non précisé | Non trouvée |
| Google News | Non | Non | Non | Sans objet |
| Photos de presse | Non sans autorisation | Non sans autorisation | Non | Ne suffit pas |
| Titres et liens de presse | Incertain | Incertain, plus exposé | À limiter | Citer la source |

### ESPN (Disney)

Aucune page publique d'offre ou de documentation n'a été trouvée pour l'interface utilisée : ni prix, ni limite, ni garantie.

Quelle version vaut en France ? Disney en publie trois qui peuvent s'appliquer :

| Version | Date | Ce qu'elle dit |
| :--- | :--- | :--- |
| [États-Unis](https://disneytermsofuse.com/english/) | 24/05/2024 | Cite ESPN. Usage personnel et non commercial, accès aux États-Unis. Interdit l'extraction par robot ou script, la constitution d'une base (2.B.x) et tout usage lié à une activité, « que ce soit ou non pour un profit » (2.B.viii, traduit) |
| [Internationale en français](https://disneytermsofuse.com/french/) | 10/07/2014 | Cite ESPN. Usage personnel et non commercial. Interdit l'accès, la surveillance et la copie par robot ou autre moyen automatisé sans autorisation écrite |
| [France](https://disneytermsofuse.com/french-france/) | 07/05/2008 | Vise « Disney Online », ne cite pas ESPN. Usage personnel. Interdit l'usage commercial, la republication et l'usage automatisé « de grand volume » |

- La page internationale renvoie à la version France pour les produits destinés au marché français. La page France renvoie
  à la version internationale pour les produits destinés au marché international.
- **Supposé** : ESPN en anglais relève plutôt de la version internationale de 2014 ou de l'américaine.
- **Les deux points relevés par les autres sessions sont confirmés.** L'interdiction explicite de constituer une base
  n'apparaît que dans la version américaine. Les deux autres interdisent déjà la réutilisation telle que le site la pratique.
- À noter : la version américaine interdit aussi d'utiliser ces données pour entraîner ou tester un modèle.
- Il reste possible de discuter si ces conditions engagent quelqu'un qui n'a rien accepté : voir la section 6.

### football-data.org

Conditions affichées sur la [page d'inscription](https://www.football-data.org/client/register), datées du 01/06/2018 ;
[tarifs](https://www.football-data.org/pricing) et [couverture](https://www.football-data.org/coverage) non datés.

- **Gratuit** : 12 compétitions dont la Ligue 1, 10 appels par minute, scores et calendriers « différés ». L'Europa League
  commence à l'offre à 49 € par mois. **La Coupe de France n'est pas dans la liste.**
- **Usage commercial** : les conditions de 2018 n'en parlent pas. Un [billet du 23/04/2015](https://www.football-data.org/blog)
  dit que la gratuité vaut pour le non commercial et demande de prendre contact sinon. Est-ce toujours vrai ? À vérifier.
- **Mention exigée** (article 7.1) : « Football data provided by the Football-Data.org API », dans un endroit visible.
  Le site écrit aujourd'hui « Données football-data.org et ESPN », sur l'accueil seulement : **à corriger**.
- **Une clé vaut pour un seul site** (2.3) et ne doit pas figurer dans un dépôt ouvert (6.1).
- **Après résiliation**, les données obtenues ne peuvent plus être affichées (9.1). Cela toucherait les anciens matchs.
- Logos et photos : autorisation à obtenir auprès de leurs propriétaires (9.2).

### football-data.co.uk

La [page des données](https://www.football-data.co.uk/data.php) (site mis à jour le 24/12/2026) réserve l'usage aux
particuliers et exclut les produits commerciaux. Elle exclut aussi les produits d'entraînement de données utilisant
des robots, l'extraction ou l'IA. Gratuit, sans limite chiffrée ni mention obligatoire trouvée.

- **Point confirmé** : pas d'usage pour un site payant ou avec publicité.
- **Site gratuit : incertain.** Un particulier l'exploite, mais le public voit le résultat et un script télécharge les fichiers.
- Rien n'autorise explicitement à republier les fichiers, ce que fait pourtant le dépôt public.

### Google News

- Les [conditions de Google pour la France](https://policies.google.com/terms?hl=fr&gl=FR) (en vigueur depuis le 30/07/2026)
  interdisent l'accès automatisé contraire au fichier `robots.txt`. Elles rappellent que les articles affichés dans Google
  Actualités appartiennent à leurs éditeurs.
- Le [`robots.txt`](https://news.google.com/robots.txt) interdit tout sauf une courte liste. Les adresses
  `/rss/search`, `/rss/articles` et l'appel interne utilisés par le site **n'y figurent pas**.
- Pas d'offre payante trouvée pour ce flux.

### Presse et photos

- **La Provence** ([mentions légales](https://www.laprovence.com/mentions-legales), sans date) : interdit la récupération
  automatique, la rediffusion et même les liens sans autorisation. Usage personnel et non commercial seulement. Le journal
  publie pourtant un flux RSS, sans condition propre trouvée : la contradiction se règle en leur écrivant.
- **Foot Mercato** ([mentions légales et flux](https://www.footmercato.net/contact-mentions-legales-flux-rss), sans date) :
  propose ses flux RSS, mais interdit de reprendre textes et images sans autorisation. Pas de condition propre aux flux.
- **La loi européenne** ([directive 2019/790, article 15](https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:32019L0790),
  17/04/2019) laisse libres les liens, les mots isolés et les « très courts extraits ». Un titre avec un lien est donc bien
  moins risqué qu'un extrait. Texte français (code de la propriété intellectuelle, L. 218-1 et suivants) : Légifrance n'a pas
  répondu, à vérifier.
- **Les photos ne sont pas couvertes par cette tolérance** : elles ont leurs propres auteurs. C'est le retrait le plus simple
  et le plus utile.

### Valeurs marchandes

Si elles viennent de Transfermarkt (**supposé, non établi**), des sources secondaires rapportent que ses conditions interdisent la copie
automatisée. Les conditions officielles n'ont pas été lues. Sans origine connue, mieux vaut masquer la colonne.

### Le droit des bases de données

La [directive 96/9](https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:31996L0009) (11/03/1996), article 7, permet
d'interdire l'extraction d'une partie substantielle d'une base qui a demandé un investissement substantiel. Elle vise
aussi les petites extractions répétées et systématiques. La Cour de justice a jugé que fixer un calendrier de championnat
n'est pas un tel investissement ([C-338/02](https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:62002CJ0338), 2004).
Les dates de matchs sont donc moins protégées qu'une base de statistiques. Cela n'efface pas les conditions d'un site.

## 4. Fournisseurs de remplacement

### Couverture

« Oui » : annoncé sur les pages du fournisseur. Aucune donnée réelle n'a été testée.

| Fournisseur | Ligue 1 | Europa League | Coupe de France | Buteurs, statistiques | Compositions avant match | Blessés | Historique |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Sportmonks** | Oui | Oui | Oui | Oui | Oui, environ 1 h avant | Oui, Coupe à vérifier | 3 saisons ; au-delà, option unique dès 29 € |
| **TheStatsAPI** | Oui | Oui | Oui | Oui | Oui, environ 1 h avant ; Coupe à vérifier | Oui, Coupe à vérifier | Depuis 2020-21 pour les trois |
| **Highlightly** | Oui | Oui | À vérifier | Oui | Dès l'annonce des clubs | Dans la fiche joueur | À vérifier |
| **API-Football** | À vérifier | À vérifier | À vérifier | À vérifier | À vérifier | À vérifier | À vérifier |
| **football-data.org** payant | Oui | Dès 49 €/mois | **Non** | Oui (statistiques en option) | Compositions oui, délai à vérifier | Non annoncé | À vérifier |
| **BALLDONTLIE** | Oui | Non trouvée | Non trouvée | Oui | Délai à vérifier | Oui | Annoncé depuis 2010 |
| **Goalserve** | Oui | À vérifier | À vérifier | Oui | Oui ; délai affiché incohérent | Oui | Statistiques depuis 2016 |
| **TheSportsDB** | À vérifier | À vérifier | À vérifier | À vérifier | À vérifier | Non trouvé | À vérifier |
| **openfootball** | Scores | Non étudiée | Un seul fichier (2024-25) | Non | Non | Non | Fichiers depuis 2014-15 |

### Prix et droits

| Fournisseur | Prix affiché | Limite | Usage commercial | Affichage et stockage |
| :--- | :--- | :--- | :--- | :--- |
| **[Sportmonks](https://www.sportmonks.com/football-api/plans-pricing/)** Starter | 29 €/mois, ou 24 €/mois payé à l'année, hors TVA | 5 compétitions au choix, 2 000 appels/h par type de donnée | **Contradictoire** (voir plus bas) | **Contradictoire** |
| **[TheStatsAPI](https://www.thestatsapi.com/)** Starter | 50 $/mois ; TVA à vérifier | 100 000 appels/mois | Oui, offres payantes | Oui, y compris après résiliation ; modèles permis ; mention facultative ([conditions](https://www.thestatsapi.com/terms), 13/12/2026) |
| **[Highlightly](https://highlightly.net/football-api/)** Pro | 9,49 $/mois ; gratuit jusqu'à 100 appels/jour | 7 500 appels/jour | Pas interdit ; confirmation utile | Oui, dans ses propres produits ([conditions](https://highlightly.net/terms/), 03/11/2026) |
| **[API-Football](https://www.api-football.com/pricing)** | À vérifier : page inaccessible. Des sites tiers citent 19 $/mois | À vérifier | À vérifier | À vérifier |
| **[football-data.org](https://www.football-data.org/pricing)** Standard | 49 €/mois, + 15 € pour les statistiques ; TVA possible | 60 appels/min | À demander | Mention obligatoire, retrait après résiliation |
| **[BALLDONTLIE](https://ligue1.balldontlie.io)** GOAT | 39,99 $/mois pour la Ligue 1 seule | Non relevée | Oui | Oui, très large, même après résiliation ([conditions](https://www.balldontlie.io/terms), 20/12/2026) |
| **[Goalserve](https://www.goalserve.com/en/sport-data-feeds/soccer-api/prices)** | 300 $/mois pour les statistiques complètes | Non relevée | À vérifier | À vérifier ([conditions](https://www.goalserve.com/en/terms-and-conditions), 30/11/2020) |
| **[TheSportsDB](https://www.thesportsdb.com/pricing)** | 9 $/mois | 100 appels/min | Oui, offres payantes | Oui, sous réserve des droits sur les images ([conditions](https://www.thesportsdb.com/docs_terms_of_use.php), 14/12/2026) |
| **[openfootball](https://github.com/openfootball/europe)** | Gratuit | Sans objet | Oui, domaine public (CC0) | Oui |

À savoir avant de choisir :

- **Sportmonks se contredit.** Ses [conditions](https://www.sportmonks.com/terms-of-service/) (sans date, article 6) limitent les
  données à un usage personnel et non commercial et interdisent le stockage sans accord écrit. Sa
  [page d'engagements](https://www.sportmonks.com/integrity-support/) (relue en août 2026) dit l'inverse : usage commercial voulu, stockage permis.
  Une réponse écrite est indispensable. Autres règles : un seul domaine par abonnement, pas de revente.
- **TheStatsAPI a les droits les plus clairs** parmi ceux qui couvrent les trois compétitions, mais ses conditions ne nomment
  ni société responsable ni droit applicable. L'origine des données est à demander aussi. Sa
  [page de couverture](https://www.thestatsapi.com/coverage) liste bien la Coupe de France, avec moins de statistiques aux
  premiers tours selon sa [documentation](https://api.thestatsapi.com/openapi.json).
- **Highlightly** est le moins cher, mais dit s'appuyer en partie sur des « données accessibles publiquement ».
- **API-Football** bloque la lecture automatisée de ses pages. Je n'ai pas contourné ce blocage : à lire dans un navigateur.
- **openfootball** convient à l'historique, pas au direct : dernière mise à jour du dossier France le 15/10/2026.
- **Aucun ne cède les droits sur les logos et photos.** Le choix des initiales dessinées reste le bon.
- **Aucun n'est présenté comme un fournisseur officiel de la Ligue 1.** Sportmonks dit explicitement ne pas l'être.
- Enetpulse et SportsDataIO couvrent une partie des besoins sur devis. Non étudiés plus loin.

## 5. Scénarios

### A. Gratuit et réduit : 0 €

football-data.org (offre gratuite) pour la Ligue 1, openfootball pour les scores passés du modèle.

| Le site garde | Le site perd |
| :--- | :--- |
| Calendrier, résultats et classement de Ligue 1 | Mises à jour automatiques de l'Europa League et de la Coupe |
| Course à l'Europe, simulateur, pronostics de Ligue 1 | Buteurs, statistiques, forme détaillée, blessés |
| Fan Zone, face-à-face (scores) | Compositions officielles et probables automatiques |
| Compositions saisies par le staff | Matchs, buts et passes de la page Effectif |
| Titres de presse avec lien, si autorisés | Photos de presse, flux Google News |

- **Notes des joueurs** : possibles seulement si le staff saisit la composition.
- **Modèle** : openfootball n'a ni tirs, ni cartons, ni cotes. Les scores suffisent au calcul des probabilités, mais les
  statistiques simulées passeraient aux valeurs par défaut, et la comparaison aux cotes disparaîtrait. Il faut
  réajuster et revalider le modèle.
- **Ampleur : moyenne.** Surtout des retraits : la synchro, les 5 fichiers de lecture ESPN du site, la presse, l'historique du modèle.

### B. Complet, un seul fournisseur : environ 290 à 600 par an

| Option | Coût annuel calculé | Condition |
| :--- | :--- | :--- |
| Sportmonks Starter | 288 € (payé à l'année) ou 348 € (au mois), hors TVA | Accord écrit sur le stockage, l'affichage et la publicité |
| TheStatsAPI Starter | 600 $, TVA à vérifier | Identité de la société et origine des données confirmées |

- **Le site garde tout ce qu'il a**, y compris l'archivage des feuilles de match, à condition que les essais le confirment. Les
  blessés seraient mieux renseignés qu'avec une simple absence de la feuille.
- **Il perd** les photos de presse et le flux Google News, comme dans tous les scénarios.
- **Historique du modèle** : TheStatsAPI remonte à 2020-21 et Sportmonks à trois saisons sans option. openfootball
  peut compléter les scores.
- **Ampleur : importante.** Il faut réécrire les lecteurs ESPN de la synchro et du site et la lecture des
  feuilles, puis refaire la correspondance des clubs, des joueurs et des matchs. Les matchs déjà en base portent des identifiants
  `espn:…`. Sans reprise soignée, un match pourrait être créé en double et des pronostics perdus.

### C. Intermédiaire avec football-data.org : 588 à 768 € par an

Offre Standard à 49 € par mois, 64 € avec les statistiques, TVA possible en plus.

- **Le site garde** la Ligue 1 et retrouve l'Europa League, les buteurs et les compositions.
- **Il perd** la Coupe de France et les blessés.
- **Ampleur : moyenne**, car le fournisseur est déjà branché. Mais c'est plus cher que B avec Sportmonks, pour moins de données.

### Selon le modèle économique

| | Gratuit sans publicité | Payant ou avec publicité |
| :--- | :--- | :--- |
| ESPN, Google News, photos de presse | À retirer | À retirer |
| football-data.org gratuit | Possible, avec la mention exacte | Seulement après accord écrit |
| football-data.co.uk | Seulement après accord écrit | À remplacer |
| Scénario A | **Point de départ conseillé** | Possible après accord de football-data.org |
| Scénario B | À prendre si les compositions valent le prix | **Conseillé**, avec accord écrit |

Un appel aux dons, un lien d'affiliation ou un parrainage peut aussi compter comme commercial : à poser clairement dans les messages.

### Recommandation

1. **Tout de suite, avant la mise en ligne** : retirer les photos de presse et Google News, corriger la mention de
   football-data.org, masquer les valeurs marchandes, décider du sort de l'historique publié sur GitHub.
2. **Ouvrir avec le scénario A.** Garder l'archivage des feuilles de match arrêté et suspendre les lectures d'ESPN.
3. **Envoyer les messages** de la section 7 en parallèle.
4. **Passer au scénario B** : Sportmonks s'il confirme par écrit, sinon TheStatsAPI. Avant de payer, utiliser l'essai (14 et 7 jours)
   pour vérifier un match de chaque compétition : composition une heure avant, buteurs, blessés, Coupe contre un club amateur.
   L'essai demande un moyen de paiement chez Sportmonks et se transforme en abonnement s'il n'est pas annulé.

## 6. Ce qui mérite un professionnel

- Quelle version des conditions de Disney s'applique à un particulier en France, et si elle l'engage sans acceptation explicite.
- Le sort des données ESPN **déjà** en base et des fichiers de football-data.co.uk **déjà** publiés. Les effacer du dépôt
  ne les retire pas de l'historique Git.
- La reprise des titres et courts extraits de presse, surtout avec de la publicité.
- L'usage du nom et des signes de l'OM pour un site payant ou financé par la publicité.
- L'affichage des blessures : ce sont des informations de santé sur des personnes identifiées.
- D'éventuels droits de la Ligue ou des organisateurs sur l'exploitation des données de match : non étudié.

## 7. Brouillons de messages

À compléter entre crochets. Rien n'a été envoyé. Pour un site gratuit, garder la première formule ; sinon, la seconde.

### football-data.org (`daniel@football-data.org`)

> Subject: Free tier and public website: permission check
>
> Hello,
>
> I run a football website for fans in France. It uses your free tier for Ligue 1 fixtures, results, tables and coaches.
> The website is [free, with no advertising / funded by advertising or subscriptions].
>
> Could you please confirm in writing:
> 1. Is the free tier allowed for this use? If not, which plan do I need?
> 2. May I store the data in my own database, and use the results to fit a prediction model shown on the site?
> 3. After cancellation, may past results and derived predictions stay online?
> 4. Do you cover the Coupe de France, or plan to?
> 5. On paid plans, how long before kick-off are line-ups available?
>
> I will display the attribution required by section 7.1 of your terms.
>
> Thank you,
> [Name]

### Sportmonks (par le formulaire de contact)

> Subject: Written confirmation needed: storage and commercial use on the Starter plan
>
> Hello,
>
> I am considering the Starter plan for one football website covering Ligue 1, the Europa League and the Coupe de France.
> The website is [free, with no advertising / funded by advertising or subscriptions].
>
> Article 6 of your Terms limits data to personal and non-commercial use and forbids storage without written consent. Your
> Integrity & Support page says commercial use and storage in our own database are allowed. Could you please confirm in writing:
> 1. Which text applies to the Starter plan?
> 2. May I publicly display fixtures, scores, scorers, statistics, line-ups and injuries on one domain?
> 3. May I store them permanently, and keep them online after cancellation?
> 4. May I use them to fit a prediction model whose results are shown on the site?
> 5. For the Coupe de France, are confirmed line-ups, injuries and early rounds with amateur clubs included?
>
> Thank you,
> [Name]

### TheStatsAPI (`support@thestatsapi.com`)

> Subject: Questions before subscribing to the Starter plan
>
> Hello,
>
> I am considering the Starter plan for one public football website covering Ligue 1, the Europa League and the Coupe de France.
> The website is [free, with no advertising / funded by advertising or subscriptions].
>
> 1. Which legal entity operates the service, and which law governs the contract?
> 2. Where does the data come from, and do you have the right to license it for public display in France?
> 3. For the Coupe de France, do you provide official line-ups before kick-off, injuries and early rounds?
> 4. Does the price include VAT for a customer in France?
> 5. Do historical shots, cards and closing odds go back to 2020-21 for all Ligue 1 matches?
>
> Thank you,
> [Name]

### football-data.co.uk (par la page de contact)

> Subject: Permission to use the Ligue 1 files
>
> Hello,
>
> I am a private individual running a football website. I used your Ligue 1 CSV files (2014-15 onwards) to fit a match
> prediction model and to show past head-to-head scores. A script downloads the files about once a month.
> The website is [free, with no advertising / funded by advertising or subscriptions].
>
> 1. Is this use allowed? If so, how should I credit you?
> 2. May a reformatted copy of the data be kept in a public code repository, or should I remove it?
> 3. If it is not allowed, do you offer a licence?
>
> Thank you,
> [Name]

### La Provence (`webmaster@laprovence.com`, adresse indiquée dans le flux RSS)

> Objet : utilisation de votre flux RSS consacré à l'OM
>
> Bonjour,
>
> Je prépare un site de supporters de l'OM, gratuit et sans publicité. J'aimerais y afficher les titres de votre flux RSS « OM »,
> avec le nom du journal et un lien vers chaque article. Vos mentions légales demandent une autorisation.
>
> M'autorisez-vous à lire ce flux automatiquement, plusieurs fois par jour, et à afficher ces titres et ces liens ?
>
> Je ne reprends ni les extraits ni les photos.
>
> Merci d'avance,
> [Nom]

Je ne propose pas d'écrire à ESPN : aucune offre publique correspondant à ce besoin n'a été trouvée.
