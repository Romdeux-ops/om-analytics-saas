import { injuredIn } from "@/src/lib/lineup/origin";
import type {
  Formation,
  LineupSlot,
  PlayerPosition,
  ProbableLineup,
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

interface FormationSlot {
  position: PlayerPosition;
  role: string;
  x: number;
  y: number;
}

const FORMATION_SLOTS: Record<Formation, FormationSlot[]> = {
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

export { FORMATION_SLOTS };

const KNOWN_SPECIFIC_ROLES: Record<string, { role: string; secondary?: string[] }> = {
  // OM (Effectif 2026-2027)
  "timothy weah": { role: "RB", secondary: ["RWB", "RW"] },
  "weah": { role: "RB", secondary: ["RWB", "RW"] },
  "emerson": { role: "LB", secondary: ["LWB"] },
  "emerson palmieri": { role: "LB", secondary: ["LWB"] },
  "ulisses garcia": { role: "LB", secondary: ["LWB"] },
  "nayef aguerd": { role: "CB" },
  "aguerd": { role: "CB" },
  "cj egan-riley": { role: "CB", secondary: ["RB"] },
  "egan-riley": { role: "CB", secondary: ["RB"] },
  "derek cornelius": { role: "CB" },
  "cornelius": { role: "CB" },
  "bamo meïté": { role: "CB" },
  "bamo meite": { role: "CB" },
  "alexi koum": { role: "CB", secondary: ["LB"] },
  "kelyann bezahaf": { role: "RB" },
  "jeffrey de lange": { role: "GK" },
  "de lange": { role: "GK" },
  "théo vermot": { role: "GK" },
  "theo vermot": { role: "GK" },
  "jelle van neck": { role: "GK" },
  "pierre-emile højbjerg": { role: "CDM", secondary: ["CM"] },
  "pierre-emile hojbjerg": { role: "CDM", secondary: ["CM"] },
  "højbjerg": { role: "CDM", secondary: ["CM"] },
  "tochukwu nnadi": { role: "CDM", secondary: ["CM"] },
  "nnadi": { role: "CDM", secondary: ["CM"] },
  "geoffrey kondogbia": { role: "CDM", secondary: ["CM"] },
  "kondogbia": { role: "CDM", secondary: ["CM"] },
  "himad abdelli": { role: "CM", secondary: ["CAM"] },
  "abdelli": { role: "CM", secondary: ["CAM"] },
  "angel gomes": { role: "CM", secondary: ["CAM"] },
  "gomes": { role: "CM", secondary: ["CAM"] },
  "nouhoum kamissoko": { role: "CM" },
  "amine gouiri": { role: "ST", secondary: ["CF"] },
  "gouiri": { role: "ST", secondary: ["CF"] },
  "neal maupay": { role: "ST" },
  "maupay": { role: "ST" },
  "faris moumbagna": { role: "ST" },
  "moumbagna": { role: "ST" },
  "igor paixão": { role: "LW", secondary: ["LM"] },
  "igor paixao": { role: "LW", secondary: ["LM"] },
  "paixão": { role: "LW", secondary: ["LM"] },
  "amine harit": { role: "RW", secondary: ["CAM", "LW"] },
  "harit": { role: "RW", secondary: ["CAM", "LW"] },
  "keyliane abdallah": { role: "RW" },
  "tadjidine mmadi": { role: "LW" },

  // ESTAC Troyes
  "zacharie boucher": { role: "GK" },
  "hillel konaté": { role: "GK" },
  "ismael boura": { role: "LB" },
  "adrien monfray": { role: "CB" },
  "paolo gozzi": { role: "CB" },
  "paolo gozzi iweru": { role: "CB" },
  "michel diaz": { role: "CB" },
  "yvann titi": { role: "RB" },
  "lucas maronnier": { role: "LB" },
  "xavier chavalerin": { role: "CDM", secondary: ["CM"] },
  "chavalerin": { role: "CDM", secondary: ["CM"] },
  "youssouf m'changama": { role: "CM", secondary: ["CAM"] },
  "junior olaitan": { role: "CAM", secondary: ["CM"] },
  "cyriaque irie": { role: "RW" },
  "jafet mpanzu": { role: "LW" },
  "renaud ripart": { role: "ST" },
  "ripart": { role: "ST" },
  "nicolas de préville": { role: "ST" },
  "tawfick issa": { role: "ST" },
  "taïryk arconte": { role: "ST" },
};

function getPlayerRole(player: RosterPlayer): { role: string; secondary: string[] } {
  const normName = player.displayName.toLowerCase().trim();
  const shortNorm = player.shortName.toLowerCase().trim();

  for (const [key, mapping] of Object.entries(KNOWN_SPECIFIC_ROLES)) {
    if (normName === key || shortNorm === key || normName.includes(key)) {
      return { role: mapping.role, secondary: mapping.secondary ?? [] };
    }
  }

  const label = (player.positionLabel || "").toLowerCase();
  if (player.position === "GK") return { role: "GK", secondary: [] };
  if (player.position === "DEF") {
    if (label.includes("left") || label.includes("gauch")) return { role: "LB", secondary: ["LWB"] };
    if (label.includes("right") || label.includes("droit")) return { role: "RB", secondary: ["RWB"] };
    return { role: "CB", secondary: [] };
  }
  if (player.position === "MID") {
    if (label.includes("defensive") || label.includes("défensif")) return { role: "CDM", secondary: ["CM"] };
    if (label.includes("attacking") || label.includes("offensif")) return { role: "CAM", secondary: ["CM"] };
    return { role: "CM", secondary: ["CDM", "CAM"] };
  }
  if (player.position === "FWD") {
    if (label.includes("left") || label.includes("gauch")) return { role: "LW", secondary: ["LM"] };
    if (label.includes("right") || label.includes("droit")) return { role: "RW", secondary: ["RM"] };
    return { role: "ST", secondary: ["CF"] };
  }
  return { role: "CM", secondary: [] };
}

function starterScore(p: RosterPlayer): number {
  return p.starts * 2 + p.subIns;
}

export function buildProbableLineup(
  roster: RosterPlayer[],
  formation: Formation = "4-3-3",
): ProbableLineup {
  const slots = FORMATION_SLOTS[formation] ?? FORMATION_SLOTS["4-3-3"];
  const available = roster
    .filter((p) => !p.isInjured)
    .sort((a, b) => starterScore(b) - starterScore(a));

  const used = new Set<string>();
  const starters: (LineupSlot | null)[] = new Array(slots.length).fill(null);

  // Passe 1 : le poste habituel d'abord, les postes secondaires ensuite. Dans l'autre sens, un ailier
  // droit dépanneur prendrait l'aile gauche au titulaire du poste.
  const fits = [
    (p: RosterPlayer, role: string) => getPlayerRole(p).role === role,
    (p: RosterPlayer, role: string) => getPlayerRole(p).secondary.includes(role),
  ];
  for (const fit of fits) {
    slots.forEach((slot, i) => {
      const candidate = starters[i] ? undefined : available.find((p) => !used.has(p.id) && fit(p, slot.role));
      if (!candidate) return;
      used.add(candidate.id);
      starters[i] = { player: candidate, role: slot.role, x: slot.x, y: slot.y };
    });
  }

  // Passe 2 : Remplir les slots restants avec les joueurs de même ligne générale (DEF, MID, FWD, GK)
  for (let i = 0; i < slots.length; i++) {
    if (!starters[i]) {
      const slot = slots[i];
      const fallback =
        available.find((p) => !used.has(p.id) && p.position === slot.position) ??
        available.find((p) => !used.has(p.id));

      if (fallback) {
        used.add(fallback.id);
        starters[i] = { player: fallback, role: slot.role, x: slot.x, y: slot.y };
      }
    }
  }

  // Remplaçants : les meilleurs restants (max 9)
  const substitutes = available.filter((p) => !used.has(p.id)).slice(0, 9);

  // Joueurs indisponibles (blessés recensés dans l'effectif)
  const unavailable = injuredIn(roster);

  return {
    origin: "squad",
    formation,
    starters: starters.filter((s): s is LineupSlot => s !== null),
    substitutes,
    unavailable,
    allSquadPlayers: roster,
  };
}
