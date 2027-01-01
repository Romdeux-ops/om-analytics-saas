# Synchro football

`bun run football:sync` lit football-data.org (Ligue 1) et ESPN (Europa League, Coupe de France), puis met à jour :

- `football_snapshots` : calendrier et classement affichés, avec l'heure de synchro (`synced_at`) ;
- `matches` : date, horaire provisoire, report, score. Les matchs absents et les clubs inconnus sont créés ;
- les points des pronostics, les statistiques de l'effectif, les entraîneurs et le modèle.

## Règles des matchs

| Situation | Ce qui se passe |
| :--- | :--- |
| Date ou horaire modifié | Le match garde son identifiant. Les pronos posés sont conservés et ferment au nouveau coup d'envoi. |
| Horaire pas encore fixé | Le site écrit « horaire à confirmer ». Clôture provisoire à midi, le jour annoncé. |
| Match reporté sans date | Pronos conservés et modifiables, notes fermées. |
| Match déjà joué | Il ne redevient jamais « à jouer », même si la source renvoie une réponse incomplète. |
| Terrain inversé | Le match est le même, les pronos sont retournés avec leurs équipes. |
| Coupe de France | Pronos et notes ouverts, pas de simulation : le modèle ne connaît que la Ligue 1. |

Le score retenu pour les pronos est celui de la source, prolongation comprise, sans les tirs au but.

Contrôle sans toucher à une vraie base : `bun run matches:check-sync`.

## L'entraîneur de chaque match

`clubs.coach` donne l'entraîneur du jour. La synchro le recopie dans `matches.home_coach` et `matches.away_coach` tant
que le match n'a pas commencé, puis n'y touche plus. Un match reporté est suivi jusqu'à sa nouvelle date.

- Source : football-data.org, pour les 18 clubs de Ligue 1 seulement, corrigée par `COACH_CORRECTIONS`
  (`packages/football-sync/src/coaches.ts`). Un adversaire européen ou amateur reste sans nom.
- Un nom faux au coup d'envoi le reste : le staff peut le corriger sur la page du match, sa saisie est prioritaire.
- Un match déjà joué sans nom n'en reçoit jamais.

Contrôle sans toucher à une vraie base : `bun run matches:check-coaches`. Droits de l'API sur toutes les
tables : `bun run db:check-access`. Une nouvelle table n'est ouverte à personne : sa migration doit accorder elle-même la
lecture, et le contrôle doit déclarer cette lecture et les écritures.

## La course à l'Europe

La probabilité que l'OM finisse dans les 3 premiers est recalculée dès que le classement de Ligue 1 change, même sans
match de l'OM. Chaque valeur est ajoutée à `season_projections`, en écriture seule. L'évolution affichée compare la
dernière valeur à la dernière publiée lors d'une journée antérieure. Une valeur manquée n'est jamais reconstituée.

- Calcul : chaque club garde son rythme de points, avec une marge d'erreur mesurée sur les saisons passées
  (`packages/match-model/src/projection.ts`). Rien n'est publié avant trois matchs joués par chaque club.
- Pourquoi pas la simulation match par match : elle n'a pas fait mieux ([résultats](course-europe-resultats.md)).
- Tant que la migration `20261225120000_season_projections.sql` n'est pas appliquée, la synchro affiche un
  avertissement et le site masque le bloc.

Contrôle sans toucher à une vraie base : `bun run season:check-projection`.

## Les feuilles de match et les absents

Un workflow séparé (`archive-match-sheets.yml`) archive dans `match_sheets` les feuilles des matchs de Ligue 1 terminés
depuis 24 h, sur les dix derniers jours : titulaires, banc, minutes et buts de chacun. S'il échoue, la synchro football
n'est pas touchée. Le modèle ne lit pas cette table.

**Il ne se lance qu'à la main**, tant que les conditions d'ESPN (plus bas) ne sont pas tranchées. Sans archive, le bloc
« Absents de la feuille » reste masqué.

- Une feuille archivée n'est ni relue ni réécrite. Si elle se contredit (un changement sans minute, par exemple), elle est
  refusée et signalée.
- La part de minutes et de buts absente n'est pas stockée : elle se calcule depuis les feuilles **précédentes** de
  l'équipe, donc sans rien savoir du match lui-même. S'il en manque une seule, il n'y a pas de part, et le site masque le
  bloc « Absents de la feuille ».
- Un absent de la feuille n'est ni « blessé » ni « suspendu » : il peut aussi avoir quitté le club ou ne pas avoir été
  retenu. Seuls une déclaration de la rédaction ou l'effectif d'ESPN donnent un motif, toujours avec la source et la date.
- Minutes comptées sur 90, sans le temps additionnel. Un joueur entré après la 90e compte une minute.
- La table n'est pas lisible par l'API publique.

| Commande | Effet |
| :--- | :--- |
| `bun run sheets:archive` | Archive les dix derniers jours. |
| `bun run sheets:archive --season` | Archive toute la saison en cours : une requête à ESPN par match manquant. |
| `bun run sheets:report` | Lecture seule : couverture et parts absentes de l'OM. |
| `bun run sheets:check` | Contrôle sans toucher à une vraie base. |

### Ce que l'on sait d'ESPN (sondages du 25/12/2026)

- Un match sondé dans chacune de ces saisons a sa feuille complète, avec les entrants : 2012-2013, 2016-2017, 2018-2019,
  puis toutes de 2020-2021 à 2025-2026. Les autres matchs de ces saisons n'ont pas été vérifiés.
- L'interface utilisée n'est pas documentée et n'offre aucune garantie.
- Les [conditions de Disney](https://disneytermsofuse.com/english/), qui couvrent ESPN (version américaine, mise à jour le
  24/05/2024), réservent l'usage à un cadre personnel et non commercial, et interdisent l'extraction automatisée et la
  constitution d'une base de données. La version applicable en France reste à vérifier. L'archivage est directement concerné.

## Les actus de la Une

Un workflow séparé (`sync-news.yml`, toutes les 6 heures) lit le flux RSS de La Provence et enregistre dans `news_items` le
titre, le lien et la date des articles qui parlent de l'équipe première. Ni extrait ni photo. Si le flux est en panne, il
échoue et la base garde les articles connus.

- **Anciens liens Google News** : encore en base, ils ne sont ni affichés, ni comptés, ni supprimés (`isDisplayablePress`).
- **Purge** : un article de plus de 14 jours est supprimé, sauf s'il fait partie des cinq plus récents.
- **Nos propres actus** ne sont pas enregistrées. Le site les écrit à l'affichage depuis les matchs, la course à l'Europe et
  le journal du modèle (`frontend/src/lib/home/own-news.ts`). Les lignes `auto` de `news_items` ne sont plus lues.
- **Ordre** : l'avant-match ou le dernier résultat, la presse de la semaine, nos autres actus, puis la presse de moins de
  trois semaines. Cinq au plus ; sans rien à dire, la rubrique disparaît (`front-page.ts`).

| Nos actus | Condition |
| :--- | :--- |
| Avant-match | Prochain match dans moins de 4 jours |
| Résultat | Dernier match fini depuis moins de 7 jours |
| Série | 4 matchs sans défaite, 3 victoires de suite ou 3 matchs sans victoire |
| Course à l'Europe | Une projection publiée, et une place ni acquise ni perdue |
| Modèle | Au moins un match dont la prédiction était écrite avant le coup d'envoi ; le bilan à partir de trois |
| Domicile / extérieur | Trois matchs de Ligue 1 de chaque côté, et un écart |

Les quatre dernières s'effacent 28 jours après le dernier match. Tant que le résultat d'un match terminé n'est pas arrivé,
seul l'avant-match suivant peut paraître.

Contrôles : `bun run press:check` et, depuis `frontend/`, `bun run scripts/check-front-page.ts`. En développement,
`/apercu/une` montre la rubrique avec une à cinq actus et toutes les vignettes.

## Déclenchement

GitHub Actions peut retarder ou sauter un horaire planifié en période de charge, surtout en début d'heure, et désactive
les planifications d'un dépôt public après 60 jours sans activité
([documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)).
Supabase Cron lance donc le même workflow à l'heure. La planification GitHub reste en secours, décalée de 17 minutes.

### Mise en place (une seule fois)

1. Sur GitHub, dans **Settings → Developer settings → Fine-grained tokens**, crée un jeton limité au dépôt
   `om-analytics-saas`, avec la seule permission **Actions : Read and write**. Note sa date d'expiration.
2. Dans Supabase, ouvre **Integrations → Vault** et ajoute un secret nommé `github_actions_token` avec ce jeton.
3. Dans l'éditeur SQL de Supabase, exécute [`supabase/cron/planifier-synchro.sql`](../supabase/cron/planifier-synchro.sql).
4. Vérifie avec un déclenchement manuel, dans le même éditeur :

   ```sql
   SELECT private.trigger_football_sync();
   -- quelques secondes plus tard : 200 ou 204 attendu
   SELECT status_code, content, created FROM net._http_response ORDER BY created DESC LIMIT 1;
   ```

Le jeton ne doit figurer ni dans le dépôt ni dans une migration. `pg_net` le garde en clair dans sa file d'attente
le temps d'envoyer la requête : c'est pourquoi il ne doit donner accès qu'à ce dépôt et à Actions.

### Si le site dit « Pas de mise à jour depuis… »

Le message apparaît au bout de 12 heures. Dans l'ordre :

1. onglet **Actions** du dépôt : la dernière exécution a-t-elle échoué ?
2. `SELECT status, return_message, start_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;`
3. `SELECT status_code, content FROM net._http_response ORDER BY created DESC LIMIT 5;` : un code 401 signale un jeton expiré.

### Arrêter

```sql
SELECT cron.unschedule('football-sync-matchs');
SELECT cron.unschedule('football-sync-matin');
```
