import { unstable_cache } from "next/cache";
import {
  getMatchesByExternalIds,
  getNewsItemsByKind,
  getPreMatchPredictions,
  pickDistinctPress,
  type NewsItemRecord,
} from "@om/db";
import { getDb } from "@/src/lib/db";
import { getAllOmFixtures } from "@/src/lib/data/calendar";
import { getEuropaStandings, getLigue1Standings } from "@/src/lib/data/competitions";
import { getEuropeRace } from "@/src/lib/data/europe-race";
import { FOOTBALL_CACHE_TAG } from "@/src/lib/data/football";
import { MATCHES_CACHE_TAG } from "@/src/lib/data/matches";
import { composeFrontPage } from "@/src/lib/home/front-page";
import { buildOwnNews, type OwnNewsData, type OwnNewsSet } from "@/src/lib/home/own-news";
import { modelSideOf } from "@/src/lib/predictions/duel";
import type { NewsItem, PressNews } from "@/src/lib/types/news";

/** Invalidé à la demande par POST /api/revalidate/football après chaque synchro. */
export const NEWS_CACHE_TAG = "news";

const loadPress = unstable_cache(
  async (): Promise<PressNews[]> => {
    try {
      return pickDistinctPress(await getNewsItemsByKind(getDb(), "article")).map(toPressNews);
    } catch (error) {
      console.error("[news] Lecture de news_items impossible.", error);
      return [];
    }
  },
  ["press-news"],
  { revalidate: 300, tags: [NEWS_CACHE_TAG] },
);

function toPressNews({ id, title, category, publishedAt, url, source }: NewsItemRecord): PressNews {
  return { kind: "press", id, title, category, publishedAt, url, source };
}

/** Page et prédiction d'avant-match des matchs indiqués. Illisibles : les actus renvoient au calendrier, sans le modèle. */
const loadMatches = unstable_cache(
  async (externalIds: string[]): Promise<OwnNewsData["matches"]> => {
    try {
      const db = getDb();
      const matches = await getMatchesByExternalIds(db, externalIds);
      const entries = new Map((await getPreMatchPredictions(db, matches.map((m) => m.id))).map((e) => [e.matchId, e]));
      return Object.fromEntries(
        matches.flatMap((match) => {
          const side = modelSideOf(match, entries);
          return match.external_id ? [[match.external_id, { id: match.id, pick: side.status === "pick" ? side : null }]] : [];
        }),
      );
    } catch (error) {
      console.error("[news] Lecture des matchs impossible.", error);
      return {};
    }
  },
  ["own-news-matches"],
  { revalidate: 300, tags: [FOOTBALL_CACHE_TAG, MATCHES_CACHE_TAG] },
);

export async function getOwnNews(): Promise<OwnNewsSet> {
  const [fixtures, ligue1, europa, race] = await Promise.all([
    getAllOmFixtures(),
    getLigue1Standings(),
    getEuropaStandings(),
    getEuropeRace(),
  ]);
  const matches = await loadMatches(fixtures.flatMap((f) => f.externalId ?? []));
  return buildOwnNews({ fixtures, standings: { ligue1, europa }, race, matches });
}

/** La rubrique d'actualité de la Une : la presse, complétée par nos propres actus. Vide si rien n'est à dire. */
export async function getFrontPageNews(): Promise<NewsItem[]> {
  const [press, own] = await Promise.all([loadPress(), getOwnNews()]);
  return composeFrontPage(press, own);
}
