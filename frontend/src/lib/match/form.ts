/** Forme d'une équipe : les derniers matchs et leur bilan. Code pur. */
export type FormResultType = "V" | "N" | "D"; // Victoire, Nul, Défaite

export interface FormMatchItem {
  id: string;
  date: string;
  opponent: string;
  opponentShort: string;
  isHome: boolean;
  scoreFor: number;
  scoreAgainst: number;
  scoreFormatted: string;
  result: FormResultType;
}

export interface TeamFormData {
  /** Du plus récent au plus ancien. */
  matches: FormMatchItem[];
  wins: number;
  draws: number;
  losses: number;
  points: number;
  goalsFor: number;
  goalDiff: number;
  formSequence: FormResultType[];
}

export function summarizeForm(matches: FormMatchItem[]): TeamFormData {
  const count = (result: FormResultType) => matches.filter((m) => m.result === result).length;
  const sum = (key: "scoreFor" | "scoreAgainst") => matches.reduce((total, m) => total + m[key], 0);
  const wins = count("V");
  const draws = count("N");
  const goalsFor = sum("scoreFor");
  return {
    matches,
    wins,
    draws,
    losses: count("D"),
    points: wins * 3 + draws,
    goalsFor,
    goalDiff: goalsFor - sum("scoreAgainst"),
    formSequence: matches.map((m) => m.result),
  };
}
