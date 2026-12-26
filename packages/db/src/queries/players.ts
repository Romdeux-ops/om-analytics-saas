import { eq, sql } from "drizzle-orm";
import { createDb } from "../client";
import { clubs, players } from "../schema";

export interface PlayerView {
  id: string;
  jerseyNumber: number | null;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  positionLabel: string;
  age: number;
}

const OM_CLUB_NAME = "Olympique de Marseille";

function playerSelectFields() {
  return {
    id: players.id,
    jerseyNumber: players.jerseyNumber,
    name: players.name,
    position: players.position,
    positionLabel: players.positionLabel,
    age: players.age,
  };
}

export async function getSquad(
  db: ReturnType<typeof createDb>,
  clubName = OM_CLUB_NAME,
): Promise<PlayerView[]> {
  return db
    .select(playerSelectFields())
    .from(players)
    .innerJoin(clubs, eq(players.clubId, clubs.id))
    .where(eq(clubs.name, clubName))
    .orderBy(sql`${players.jerseyNumber} ASC NULLS LAST`, players.name);
}

export async function getCoach(
  db: ReturnType<typeof createDb>,
  clubName = OM_CLUB_NAME,
): Promise<string | null> {
  const [row] = await db
    .select({ coach: clubs.coach })
    .from(clubs)
    .where(eq(clubs.name, clubName))
    .limit(1);

  return row?.coach ?? null;
}

export interface SquadPageData {
  squad: PlayerView[];
  coach: string | null;
}

export async function getSquadPageData(
  db: ReturnType<typeof createDb>,
  clubName = OM_CLUB_NAME,
): Promise<SquadPageData> {
  const squad = await getSquad(db, clubName);

  const [clubRow] = await db
    .select({ coach: clubs.coach })
    .from(clubs)
    .where(eq(clubs.name, clubName))
    .limit(1);

  return {
    squad,
    coach: clubRow?.coach ?? null,
  };
}
