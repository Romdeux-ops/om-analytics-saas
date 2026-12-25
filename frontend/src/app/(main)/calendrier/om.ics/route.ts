import { getMatchesByExternalIds } from "@om/db";
import { buildOmCalendar, publishableFixtures, type IdentifiedFixture } from "@/src/lib/calendar/ics";
import { getAllOmFixtures } from "@/src/lib/data/calendar";
import { getDb } from "@/src/lib/db";
import { SITE_URL } from "@/src/lib/site";

// Jamais figé au build : une panne de la base ce jour-là resterait dans le fichier.
export const dynamic = "force-dynamic";

/** Calendrier de l'OM auquel un agenda s'abonne. Hors de /api/, que robots.txt interdit aux agendas en ligne. */
export async function GET() {
  const fixtures = publishableFixtures(await getAllOmFixtures());
  if (!fixtures) {
    // En erreur, un agenda garde sa dernière copie : c'est mieux que de lui envoyer les données de secours.
    return new Response("Calendrier momentanément indisponible.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "600" },
    });
  }

  const matchIds = await matchIdsOf(fixtures);
  const calendar = buildOmCalendar(fixtures, {
    generatedAt: new Date(),
    urlOf: ({ externalId }) => {
      const matchId = matchIds.get(externalId);
      return new URL(matchId === undefined ? "/pronostics" : `/simulation/${matchId}`, SITE_URL).toString();
    },
  });

  return new Response(calendar, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="om.ics"',
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}

/** Page de chaque match ; sans elle, le lien mène à la page des pronos. */
async function matchIdsOf(fixtures: readonly IdentifiedFixture[]): Promise<Map<string, number>> {
  try {
    const matches = await getMatchesByExternalIds(getDb(), fixtures.map((f) => f.externalId));
    return new Map(matches.flatMap((m) => (m.external_id ? [[m.external_id, m.id] as const] : [])));
  } catch (error) {
    console.error("[agenda] Lecture des matchs impossible, liens vers la page des pronos.", error);
    return new Map();
  }
}
