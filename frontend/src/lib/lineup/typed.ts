/** Composition saisie par la rédaction : onze vide, joueurs de l'effectif, liste de noms. Fonctions pures. */
import type { PlayerView } from "@om/db";
import { FORMATION_SLOTS } from "@/src/lib/data/lineup";
import { normalizePlayerName } from "@/src/lib/predictions/rateable";
import type { Formation, LineupSlot, MatchLineups, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";

const STARTERS = 11;
const DEFAULT_FORMATION: Formation = "4-3-3";

/** « Pierre-Emile Højbjerg » → « P. Højbjerg ». */
function shortNameOf(name: string): string {
  const [first, ...rest] = name.split(" ");
  return rest.length > 0 ? `${first[0]}. ${rest.join(" ")}` : name;
}

const playerOf = (fields: Pick<RosterPlayer, "id" | "displayName" | "jersey" | "position"> & Partial<RosterPlayer>): RosterPlayer => ({
  shortName: shortNameOf(fields.displayName),
  positionLabel: "",
  age: 0,
  nationality: "",
  headshotUrl: null,
  appearances: 0,
  subIns: 0,
  starts: 0,
  goals: 0,
  assists: 0,
  saves: 0,
  isInjured: false,
  ...fields,
});

/** Joueurs de la page Effectif, proposés à la rédaction. */
export const rosterFromSquad = (squad: readonly PlayerView[]): RosterPlayer[] =>
  squad.map(({ id, name, jerseyNumber, position, positionLabel, age }) =>
    playerOf({ id, displayName: name, jersey: jerseyNumber, position, positionLabel, age }),
  );

/** Aucun onze connu : rien à montrer au lecteur, mais la rédaction peut en saisir un. */
export const emptyLineup = (squad: RosterPlayer[] = []): ProbableLineup => ({
  formation: DEFAULT_FORMATION,
  starters: [],
  substitutes: [],
  allSquadPlayers: squad,
});

export const hasStarters = (lineup: ProbableLineup): boolean => lineup.starters.length > 0;

/** Les deux onze sont connus : le simulateur peut nommer les joueurs des deux équipes. */
export const areComplete = ({ home, away }: MatchLineups): boolean => hasStarters(home) && hasStarters(away);

export const slotsOf = (formation: string) => FORMATION_SLOTS[formation as Formation] ?? FORMATION_SLOTS[DEFAULT_FORMATION];

/**
 * Un joueur par ligne, numéro facultatif : les onze premiers dans l'ordre des postes du schéma, puis le banc.
 * Un joueur déjà connu garde son identifiant, donc ses notes. Null s'il manque des titulaires.
 */
export function lineupFromNames(
  text: string,
  formation: string,
  known: readonly RosterPlayer[],
): Pick<ProbableLineup, "starters" | "substitutes"> | null {
  const byName = new Map(known.map((p) => [normalizePlayerName(p.displayName), p]));
  const slots = slotsOf(formation);
  const seen = new Set<string>();
  const players: RosterPlayer[] = [];
  for (const line of text.split("\n")) {
    const [, number, rawName] = line.trim().match(/^(?:(\d{1,2})[\s.\-–]+)?(.*)$/) ?? [];
    const name = rawName?.replace(/\s+/g, " ").trim();
    const key = normalizePlayerName(name ?? "");
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const jersey = number ? Number(number) : null;
    const member = byName.get(key);
    players.push(
      member
        ? { ...member, jersey: jersey ?? member.jersey }
        : playerOf({
            // L'identifiant sert de clé aux notes, limitée à 64 caractères en base.
            id: `staff-${key.replace(/\s/g, "-")}`.slice(0, 64),
            displayName: name,
            jersey,
            position: slots[players.length]?.position ?? "MID",
          }),
    );
  }
  if (players.length < STARTERS) return null;
  return {
    starters: slots.map(({ role, x, y }, i): LineupSlot => ({ player: players[i], role, x, y })),
    substitutes: players.slice(STARTERS),
  };
}
