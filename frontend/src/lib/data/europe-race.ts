import { unstable_cache } from "next/cache";
import { currentSeasonYear, getSeasonProjections, seasonCode } from "@om/db";
import { getDb } from "@/src/lib/db";
import { FOOTBALL_CACHE_TAG } from "@/src/lib/data/football";
import { describeEuropeRace, type EuropeRace } from "@/src/lib/ui/europe-race";

/** « La course à l'Europe » de la saison, ou null : rien n'est affiché sans projection publiée. */
export const getEuropeRace = unstable_cache(
  async (): Promise<EuropeRace | null> => {
    try {
      const { latest, previous } = await getSeasonProjections(getDb(), seasonCode(currentSeasonYear()));
      return latest && describeEuropeRace(latest, previous);
    } catch (error) {
      console.error("[course à l'Europe] Lecture de season_projections impossible, bloc masqué.", error);
      return null;
    }
  },
  ["europe-race"],
  { revalidate: 300, tags: [FOOTBALL_CACHE_TAG] },
);
