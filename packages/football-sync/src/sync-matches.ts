import {
  clubs,
  currentSeasonYear,
  eq,
  inArray,
  matches,
  predictions,
  scoreMatchPredictions,
  sql,
  type Db,
  type SnapshotFixture,
} from "@om/db";
import { resolveCoach } from "./coaches";
import { toParisIso } from "./dates";
import { canonicalTeamName } from "./teams";

/** Nom officiel en base et réputation, par nom canonique. Un club absent d'ici est créé sous son nom canonique. */
const CLUB_PROFILES: Record<string, { name: string; reputation: number }> = {
  Marseille: { name: "Olympique de Marseille", reputation: 85 },
  "Paris-SG": { name: "Paris Saint-Germain", reputation: 90 },
  Monaco: { name: "AS Monaco", reputation: 82 },
  Lyon: { name: "Olympique Lyonnais", reputation: 81 },
  Lille: { name: "LOSC Lille", reputation: 80 },
  Lens: { name: "RC Lens", reputation: 78 },
  Nice: { name: "OGC Nice", reputation: 78 },
  Rennes: { name: "Stade Rennais", reputation: 77 },
  Brest: { name: "Stade Brestois", reputation: 76 },
  Strasbourg: { name: "RC Strasbourg", reputation: 74 },
  Toulouse: { name: "Toulouse FC", reputation: 73 },
  Auxerre: { name: "AJ Auxerre", reputation: 72 },
  Troyes: { name: "ESTAC Troyes", reputation: 71 },
  Angers: { name: "Angers SCO", reputation: 71 },
  "Le Havre": { name: "Le Havre AC", reputation: 71 },
  Lorient: { name: "FC Lorient", reputation: 71 },
  "Paris FC": { name: "Paris FC", reputation: 72 },
  "Le Mans": { name: "Le Mans FC", reputation: 68 },
  // Europa League
  Leverkusen: { name: "Bayer Leverkusen", reputation: 86 },
  Olympiacos: { name: "Olympiacos FC", reputation: 77 },
  "Beşiktaş": { name: "Beşiktaş JK", reputation: 76 },
  Celtic: { name: "Celtic FC", reputation: 76 },
  Celta: { name: "Celta de Vigo", reputation: 76 },
  Anderlecht: { name: "RSC Anderlecht", reputation: 75 },
  "Sturm Graz": { name: "SK Sturm Graz", reputation: 73 },
  "Levski Sofia": { name: "PFC Levski Sofia", reputation: 70 },
};

/** En dessous, la réponse de l'API est jugée incomplète et on ne touche à rien. */
const MIN_KNOWN_COACHES = 10;

/**
 * Met à jour `clubs.coach` depuis l'API, corrigée par `COACH_CORRECTIONS`. Un club sans nom connu passe à null :
 * mieux vaut un nom manquant, que le staff peut saisir sur la page du match, qu'un nom périmé.
 */
export async function syncClubCoaches(db: Db, coaches: ReadonlyMap<string, string | null>): Promise<number> {
  const known = [...coaches.values()].filter(Boolean).length;
  if (known < MIN_KNOWN_COACHES) throw new Error(`seulement ${known} entraîneurs renvoyés, données conservées`);

  const existing = await db.select({ id: clubs.id, name: clubs.name, coach: clubs.coach }).from(clubs);
  let updated = 0;
  for (const club of existing) {
    const team = canonicalTeamName(club.name);
    const coach = resolveCoach(team, coaches.get(team) ?? null);
    if (coach === club.coach) continue;
    await db.update(clubs).set({ coach, updatedAt: new Date() }).where(eq(clubs.id, club.id));
    console.log(`✓ entraîneur ${club.name} : ${club.coach ?? "—"} → ${coach ?? "—"}`);
    updated++;
  }
  return updated;
}

/**
 * Recopie l'entraîneur actuel des deux clubs sur chaque match qui n'a pas commencé. Au coup d'envoi, le nom est figé :
 * la condition est celle de la base, donc un match reporté est suivi jusqu'à sa nouvelle date.
 * Un match commencé sans nom reste sans nom.
 */
export async function recordMatchCoaches(db: Db): Promise<number> {
  const coachOf = (clubId: typeof matches.homeTeamId | typeof matches.awayTeamId) =>
    sql<string | null>`(SELECT ${clubs.coach} FROM ${clubs} WHERE ${clubs.id} = ${clubId})`;
  const homeCoach = coachOf(matches.homeTeamId);
  const awayCoach = coachOf(matches.awayTeamId);
  const recorded = await db
    .update(matches)
    .set({ homeCoach, awayCoach, updatedAt: new Date() })
    .where(
      sql`NOT match_has_kicked_off(${matches.id})
        AND (${matches.homeCoach}, ${matches.awayCoach}) IS DISTINCT FROM (${homeCoach}, ${awayCoach})`,
    )
    .returning({ id: matches.id });
  return recorded.length;
}

/** Heure de repli quand seul le jour est connu : midi, donc avant tout coup d'envoi possible ce jour-là. */
const TBD_HOUR = "12:00:00";

/**
 * Coup d'envoi à enregistrer. Horaire non fixé : la source renvoie minuit UTC, qui fermerait les pronos
 * à 1 h du matin ; on retient midi à Paris le jour annoncé.
 */
export function kickoffOf(fixture: Pick<SnapshotFixture, "date" | "timeTbd">): Date {
  if (!fixture.timeTbd) return new Date(fixture.date);
  const day = fixture.date.slice(0, 10);
  // Le décalage de Paris est lu à midi, pas à minuit : il diffère les jours de changement d'heure.
  const offset = toParisIso(`${day}T11:00:00Z`).slice(-6);
  return new Date(`${day}T${TBD_HOUR}${offset}`);
}

/** Adversaire pas encore connu (tirage à venir) : rien à enregistrer pour l'instant. */
export const isPlaceholder = (team: string) => /^(tbd|tba|inconnu)$/i.test(team) || /\b(winner|loser)\b/i.test(team);

type MatchRow = typeof matches.$inferSelect;

export interface SyncedMatch {
  matchId: number;
  fixture: SnapshotFixture;
}

/**
 * Aligne la table `matches` sur les matchs d'une compétition : date, horaire provisoire, report, score.
 * Crée les matchs absents (Coupe, tours suivants) et les clubs inconnus.
 *
 * Un match est reconnu par son identifiant chez la source. À défaut, par compétition, saison et équipes,
 * parmi les lignes encore sans identifiant ou dont l'identifiant a disparu de la source.
 * Un match joué ne redevient jamais « à jouer ».
 */
export async function syncMatchesFromFixtures(
  db: Db,
  fixtures: readonly SnapshotFixture[],
): Promise<{ matches: SyncedMatch[]; created: number; updated: number }> {
  const competitions = [...new Set(fixtures.map((f) => f.competition))];
  if (competitions.length === 0) return { matches: [], created: 0, updated: 0 };

  const clubIds = new Map<string, number>();
  for (const club of await db.select({ id: clubs.id, name: clubs.name }).from(clubs)) {
    clubIds.set(canonicalTeamName(club.name), club.id);
  }
  const clubIdOf = async (team: string): Promise<number> => {
    const canonical = canonicalTeamName(team);
    const known = clubIds.get(canonical);
    if (known) return known;
    const [created] = await db
      .insert(clubs)
      .values(CLUB_PROFILES[canonical] ?? { name: canonical })
      .returning({ id: clubs.id });
    clubIds.set(canonical, created.id);
    console.log(`+ club créé : ${CLUB_PROFILES[canonical]?.name ?? canonical}`);
    return created.id;
  };

  const rows = await db.select().from(matches).where(inArray(matches.competition, competitions));
  const byExternalId = new Map(rows.flatMap((r) => (r.externalId ? [[r.externalId, r] as const] : [])));
  const incomingIds = new Set(fixtures.flatMap((f) => f.externalId ?? []));
  const claimed = new Set<number>();

  const findByTeams = (fixture: SnapshotFixture, homeId: number, awayId: number, date: Date): MatchRow | undefined =>
    rows
      .filter(
        (r) =>
          !claimed.has(r.id) &&
          r.competition === fixture.competition &&
          r.homeTeamId === homeId &&
          r.awayTeamId === awayId &&
          currentSeasonYear(r.date) === currentSeasonYear(date) &&
          (!r.externalId || !incomingIds.has(r.externalId)),
      )
      .sort((a, b) => Math.abs(a.date.getTime() - date.getTime()) - Math.abs(b.date.getTime() - date.getTime()))[0];

  const synced: SyncedMatch[] = [];
  let created = 0;
  let updated = 0;

  for (const fixture of fixtures) {
    if (isPlaceholder(fixture.homeTeam) || isPlaceholder(fixture.awayTeam)) continue;

    const homeTeamId = await clubIdOf(fixture.homeTeam);
    const awayTeamId = await clubIdOf(fixture.awayTeam);
    const date = kickoffOf(fixture);
    const values = {
      homeTeamId,
      awayTeamId,
      date,
      externalId: fixture.externalId ?? null,
      timeTbd: fixture.timeTbd,
      postponed: fixture.postponed === true && !fixture.played,
      played: fixture.played,
      homeScore: fixture.homeScore ?? 0,
      awayScore: fixture.awayScore ?? 0,
    };

    const existing =
      (fixture.externalId ? byExternalId.get(fixture.externalId) : undefined) ??
      findByTeams(fixture, homeTeamId, awayTeamId, date);

    if (!existing) {
      const [row] = await db
        .insert(matches)
        .values({ ...values, competition: fixture.competition, matchLog: [] })
        .returning({ id: matches.id });
      synced.push({ matchId: row.id, fixture });
      created++;
      console.log(`+ match créé : ${fixture.homeTeam} – ${fixture.awayTeam} (${fixture.competition})`);
      continue;
    }

    claimed.add(existing.id);
    synced.push({ matchId: existing.id, fixture });

    if (existing.played && !fixture.played) {
      console.warn(`⚠ ${fixture.homeTeam} – ${fixture.awayTeam} : déjà joué en base, réponse de la source ignorée.`);
      continue;
    }

    values.externalId ??= existing.externalId;
    const changed =
      existing.date.getTime() !== date.getTime() ||
      (["homeTeamId", "awayTeamId", "externalId", "timeTbd", "postponed", "played", "homeScore", "awayScore"] as const).some(
        (key) => existing[key] !== values[key],
      );
    if (!changed) continue;

    // L'entraîneur suit son équipe si le terrain est inversé, et disparaît avec elle si l'équipe change.
    const coachOf = (clubId: number) =>
      clubId === existing.homeTeamId ? existing.homeCoach : clubId === existing.awayTeamId ? existing.awayCoach : null;
    const coaches = { homeCoach: coachOf(homeTeamId), awayCoach: coachOf(awayTeamId) };

    await db.transaction(async (tx) => {
      await tx.update(matches).set({ ...values, ...coaches, updatedAt: new Date() }).where(eq(matches.id, existing.id));
      // Terrain inversé (fréquent en Coupe) : un prono « 0-3 » doit suivre ses équipes.
      if (existing.homeTeamId === awayTeamId && existing.awayTeamId === homeTeamId) {
        await tx
          .update(predictions)
          .set({ homeScore: predictions.awayScore, awayScore: predictions.homeScore })
          .where(eq(predictions.matchId, existing.id));
      }
    });
    updated++;
    if (existing.date.getTime() !== date.getTime()) {
      console.log(`↻ ${fixture.homeTeam} – ${fixture.awayTeam} : ${existing.date.toISOString()} → ${date.toISOString()}`);
    }
  }

  return { matches: synced, created, updated };
}

/**
 * Attribue les points des pronostics d'après les résultats réels renvoyés par la source.
 * Ne lit jamais matches.home_score / away_score, qui peuvent contenir un score simulé.
 */
export async function scorePredictions(db: Db, synced: readonly SyncedMatch[]): Promise<number> {
  let scored = 0;
  for (const { matchId, fixture } of synced) {
    if (!fixture.played || fixture.homeScore == null || fixture.awayScore == null) continue;
    scored += await scoreMatchPredictions(db, matchId, { home: fixture.homeScore, away: fixture.awayScore });
  }
  if (scored > 0) console.log(`✓ ${scored} pronostic(s) corrigé(s).`);
  return scored;
}
