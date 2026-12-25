import type {
  Formation,
  LineupSlot,
  PlayerPosition,
  RosterPlayer,
} from "@/src/lib/types/lineup";

/** Noms employés partout sur le site : Ligue 1, puis adversaires en Europa League. */
const CLUBS = [
  "Angers", "Auxerre", "Brest", "Le Havre", "Le Mans", "Lens", "Lille", "Lorient", "Lyon",
  "Marseille", "Monaco", "Nice", "Paris FC", "Paris-SG", "Rennes", "Strasbourg", "Toulouse", "Troyes",
  "Beşiktaş", "Olympiacos", "Sturm Graz", "Leverkusen", "Levski Sofia", "Celta", "Celtic", "Anderlecht",
];

const ALIASES: Record<string, string> = {
  "Olympique de Marseille": "Marseille",
  OM: "Marseille",
  OLM: "Marseille",
  MAR: "Marseille",
  "Paris Saint-Germain": "Paris-SG",
  PSG: "Paris-SG",
  "Paris SG": "Paris-SG",
  "Olympique Lyonnais": "Lyon",
  OL: "Lyon",
  LOSC: "Lille",
  "LOSC Lille": "Lille",
  "Stade Rennais": "Rennes",
  "Stade Brestois": "Brest",
  "RC Strasbourg Alsace": "Strasbourg",
  "RC Strasbourg": "Strasbourg",
  "AJ Auxerre": "Auxerre",
  "ESTAC Troyes": "Troyes",
  "ES Troyes AC": "Troyes",
  "Olympiakos": "Olympiacos",
  "Olympiacos Piraeus": "Olympiacos",
  "Olympiacos FC": "Olympiacos",
  "Bayer Leverkusen": "Leverkusen",
  "Bayer 04 Leverkusen": "Leverkusen",
  "Celta Vigo": "Celta",
  "Celta de Vigo": "Celta",
  "RC Celta": "Celta",
  "Angers SCO": "Angers",
  "Le Havre AC": "Le Havre",
  HAC: "Le Havre",
  "Le Mans FC": "Le Mans",
  "RC Lens": "Lens",
  "FC Lorient": "Lorient",
  "AS Monaco": "Monaco",
  "OGC Nice": "Nice",
  "Toulouse FC": "Toulouse",
  "Beşiktaş JK": "Beşiktaş",
  Besiktas: "Beşiktaş",
  "SK Sturm Graz": "Sturm Graz",
  "PFC Levski Sofia": "Levski Sofia",
  "Celtic FC": "Celtic",
  "RSC Anderlecht": "Anderlecht",
};

export function resolveTeamName(name: string): string {
  if (CLUBS.includes(name)) return name;
  if (ALIASES[name]) return ALIASES[name];
  const trimmed = name.trim();
  if (CLUBS.includes(trimmed)) return trimmed;
  if (ALIASES[trimmed]) return ALIASES[trimmed];

  const lower = trimmed.toLowerCase();
  for (const [alias, target] of Object.entries(ALIASES)) {
    if (alias.toLowerCase() === lower) return target;
  }
  for (const canon of CLUBS) {
    if (canon.toLowerCase() === lower || lower.includes(canon.toLowerCase())) return canon;
  }
  return name;
}

// ---------------------------------------------------------------------------
// Onze de départ
// ---------------------------------------------------------------------------

export interface FormationSlot {
  position: PlayerPosition;
  role: string;
  x: number;
  y: number;
}

export const FORMATION_SLOTS: Record<Formation, FormationSlot[]> = {
  "4-3-3": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "LB",  x: 15, y: 25 },
    { position: "DEF", role: "CB",  x: 38, y: 22 },
    { position: "DEF", role: "CB",  x: 62, y: 22 },
    { position: "DEF", role: "RB",  x: 85, y: 25 },
    { position: "MID", role: "CM",  x: 30, y: 48 },
    { position: "MID", role: "CDM", x: 50, y: 42 },
    { position: "MID", role: "CM",  x: 70, y: 48 },
    { position: "FWD", role: "LW",  x: 20, y: 75 },
    { position: "FWD", role: "ST",  x: 50, y: 80 },
    { position: "FWD", role: "RW",  x: 80, y: 75 },
  ],
  "4-4-2": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "LB",  x: 15, y: 25 },
    { position: "DEF", role: "CB",  x: 38, y: 22 },
    { position: "DEF", role: "CB",  x: 62, y: 22 },
    { position: "DEF", role: "RB",  x: 85, y: 25 },
    { position: "MID", role: "LM",  x: 15, y: 50 },
    { position: "MID", role: "CM",  x: 38, y: 45 },
    { position: "MID", role: "CM",  x: 62, y: 45 },
    { position: "MID", role: "RM",  x: 85, y: 50 },
    { position: "FWD", role: "ST",  x: 38, y: 78 },
    { position: "FWD", role: "ST",  x: 62, y: 78 },
  ],
  "3-5-2": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "CB",  x: 25, y: 22 },
    { position: "DEF", role: "CB",  x: 50, y: 20 },
    { position: "DEF", role: "CB",  x: 75, y: 22 },
    { position: "MID", role: "LWB", x: 10, y: 45 },
    { position: "MID", role: "CM",  x: 32, y: 42 },
    { position: "MID", role: "CDM", x: 50, y: 38 },
    { position: "MID", role: "CM",  x: 68, y: 42 },
    { position: "MID", role: "RWB", x: 90, y: 45 },
    { position: "FWD", role: "ST",  x: 38, y: 78 },
    { position: "FWD", role: "ST",  x: 62, y: 78 },
  ],
  "4-2-3-1": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "LB",  x: 15, y: 25 },
    { position: "DEF", role: "CB",  x: 38, y: 22 },
    { position: "DEF", role: "CB",  x: 62, y: 22 },
    { position: "DEF", role: "RB",  x: 85, y: 25 },
    { position: "MID", role: "CDM", x: 38, y: 40 },
    { position: "MID", role: "CDM", x: 62, y: 40 },
    { position: "MID", role: "LW",  x: 20, y: 60 },
    { position: "MID", role: "CAM", x: 50, y: 58 },
    { position: "MID", role: "RW",  x: 80, y: 60 },
    { position: "FWD", role: "ST",  x: 50, y: 80 },
  ],
  "3-4-3": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "CB",  x: 25, y: 22 },
    { position: "DEF", role: "CB",  x: 50, y: 20 },
    { position: "DEF", role: "CB",  x: 75, y: 22 },
    { position: "MID", role: "LM",  x: 15, y: 48 },
    { position: "MID", role: "CM",  x: 38, y: 42 },
    { position: "MID", role: "CM",  x: 62, y: 42 },
    { position: "MID", role: "RM",  x: 85, y: 48 },
    { position: "FWD", role: "LW",  x: 22, y: 75 },
    { position: "FWD", role: "ST",  x: 50, y: 80 },
    { position: "FWD", role: "RW",  x: 78, y: 75 },
  ],
  "4-2-2-2": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "LB",  x: 15, y: 25 },
    { position: "DEF", role: "CB",  x: 38, y: 22 },
    { position: "DEF", role: "CB",  x: 62, y: 22 },
    { position: "DEF", role: "RB",  x: 85, y: 25 },
    { position: "MID", role: "CDM", x: 35, y: 42 },
    { position: "MID", role: "CDM", x: 65, y: 42 },
    { position: "MID", role: "CAM", x: 25, y: 62 },
    { position: "MID", role: "CAM", x: 75, y: 62 },
    { position: "FWD", role: "ST",  x: 38, y: 80 },
    { position: "FWD", role: "ST",  x: 62, y: 80 },
  ],
  "5-3-2": [
    { position: "GK",  role: "GK",  x: 50, y: 5 },
    { position: "DEF", role: "LWB", x: 12, y: 30 },
    { position: "DEF", role: "CB",  x: 32, y: 22 },
    { position: "DEF", role: "CB",  x: 50, y: 20 },
    { position: "DEF", role: "CB",  x: 68, y: 22 },
    { position: "DEF", role: "RWB", x: 88, y: 30 },
    { position: "MID", role: "CM",  x: 30, y: 50 },
    { position: "MID", role: "CDM", x: 50, y: 45 },
    { position: "MID", role: "CM",  x: 70, y: 50 },
    { position: "FWD", role: "ST",  x: 38, y: 78 },
    { position: "FWD", role: "ST",  x: 62, y: 78 },
  ],
};

/** Poste habituel d'un joueur, d'après son libellé dans l'effectif, et ceux où il dépanne. */
function rolesOf({ position, positionLabel }: RosterPlayer): string[] {
  const label = positionLabel.toLowerCase();
  const side = label.includes("gauche") ? "L" : label.includes("droit") ? "R" : null;
  if (position === "GK") return ["GK"];
  if (position === "DEF") return side ? [`${side}B`, `${side}WB`] : ["CB"];
  if (position === "FWD") return side ? [`${side}W`, `${side}M`] : ["ST"];
  if (label.includes("défensif")) return ["CDM", "CM"];
  if (label.includes("offensif")) return ["CAM", "CM"];
  return ["CM", "CDM", "CAM"];
}

/**
 * Place onze joueurs sur un schéma : poste habituel, postes de dépannage, même ligne, puis qui reste.
 * Une première proposition que la rédaction corrige : aucune source ne dit qui joue.
 */
export function buildLineup(
  players: readonly RosterPlayer[],
  formation: Formation,
): { starters: LineupSlot[]; substitutes: RosterPlayer[] } {
  const slots = FORMATION_SLOTS[formation];
  const left = [...players];
  const placed: (RosterPlayer | undefined)[] = slots.map(() => undefined);
  const fits: ((p: RosterPlayer, slot: FormationSlot) => boolean)[] = [
    (p, slot) => rolesOf(p)[0] === slot.role,
    (p, slot) => rolesOf(p).includes(slot.role),
    (p, slot) => p.position === slot.position,
    () => true,
  ];
  for (const fit of fits) {
    slots.forEach((slot, i) => {
      const index = placed[i] ? -1 : left.findIndex((p) => fit(p, slot));
      if (index !== -1) placed[i] = left.splice(index, 1)[0];
    });
  }
  return {
    starters: slots.flatMap(({ role, x, y }, i) => (placed[i] ? [{ player: placed[i], role, x, y }] : [])),
    substitutes: left.slice(0, 9),
  };
}
