# Synchro football

`bun run football:sync` lit football-data.org, pour la Ligue 1 seulement, puis met à jour :

- `football_snapshots` : calendrier et classement affichés, avec l'heure de synchro (`synced_at`) ;
- `matches` : date, horaire provisoire, report, score. Les matchs absents et les clubs inconnus sont créés ;
- les résultats de toute la saison de Ligue 1 (`simulation_params`, clé `ligue1-season`) : le site en tire la forme, le
  classement au coup d'envoi et les confrontations ;
- les points des pronostics, les entraîneurs, le modèle et les actus.

football-data.org demande une mention visible, reprise mot pour mot au bas de chaque page :
« Football data provided by the Football-Data.org API ».

## Ce qui n'est plus automatique

ESPN et Google News ne sont plus lus : leurs conditions ne permettent pas cet usage, ou pas avec certitude.

| Donnée | Aujourd'hui |
| :--- | :--- |
| Europa League, Coupe de France | Données de la dernière synchro, avec sa date affichée. Un match passé sans résultat est marqué « Non suivi » et ses pronos ne rapportent pas de points. |
| Buteurs, statistiques, schémas habituels | Absents. Les textes d'avant-match s'appuient sur les scores. |
| Compositions, blessés, suspendus | Saisis par la rédaction sur la page du match. Sans saisie, pas de notes des joueurs. |
| Âge et liste des joueurs de l'effectif | Tels qu'en base : la synchro n'y touche plus. |
| Photos de presse, valeurs marchandes | Retirées du site. |

Pour brancher un fournisseur : une entrée de plus dans `buildJobs` (`packages/football-sync/src/index.ts`), la compétition
dans `isTracked` (`frontend/src/lib/match/tracking.ts`) et dans `simulable` (`packages/db/src/queries/matches.ts`).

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

**Aucune source n'est branchée.** La table `match_sheets` existe toujours, fermée à l'API publique, mais plus rien ne
l'écrit ni ne la lit. Le code d'archivage, écrit pour le format d'ESPN, est dans l'historique Git (PR 45).

Le staff saisit les compositions sur la page du match : un nom par ligne ou séparés par des virgules, les onze titulaires
puis le banc. Pour l'OM, le nom de famille suffit. Le simulateur nomme les joueurs quand les deux onze sont saisis ;
sinon, les actions sont attribuées aux clubs. Les joueurs de l'OM se notent dès que son onze est saisi.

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
