import { unstable_cache } from "next/cache";
import { getSquadPageData as getSquadPageDataDb, type PlayerView, type SquadPageData } from "@om/db";
import { getDb } from "@/src/lib/db";

const OM_CLUB_NAME = "Olympique de Marseille";

const getCachedSquadPageData = unstable_cache(
  async () => getSquadPageDataDb(getDb(), OM_CLUB_NAME),
  ["om-squad-page-v2"],
  { revalidate: 60, tags: ["squad"] },
);

export async function getOmSquadPageData(): Promise<SquadPageData> {
  return getCachedSquadPageData();
}

export type { PlayerView, SquadPageData };
