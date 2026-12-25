/**
 * Les clés du match. Chaque règle confronte les chiffres des deux équipes et produit, si les
 * données le justifient, une clé notée de 0 à 1 selon son caractère marquant. On garde les trois
 * meilleures sur des thèmes différents : deux affiches n'ont donc les mêmes clés que si
 * leurs chiffres racontent la même chose.
 */
import { capitalize, clubForms, decimal, longDate, withDe, ordinal, plural } from "./names";
import { rankOn, streak, type MetricRank, type TeamProfile } from "./season-stats";

export interface MatchKey {
  title: string;
  description: string;
}

export interface ScoredKey extends MatchKey {
  theme: string;
  score: number;
  /** Équipe que la clé avantage, pour équilibrer la sélection. */
  favors: string | null;
}

export interface HeadToHeadMatch {
  date: string;
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export interface TeamContext {
  profile: TeamProfile;
}

export interface MatchContext {
  home: TeamContext;
  away: TeamContext;
  /** Toutes les équipes de la compétition, pour situer chaque chiffre. */
  league: TeamProfile[];
  /** Confrontations en Ligue 1, de la plus récente à la plus ancienne. */
  headToHead: HeadToHeadMatch[];
  competitionLabel: string;
  kickoff: string;
}

const MIN_MATCHES = 4;
const OM = "Marseille";
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** « 2e total de Ligue 1 », « meilleur total de Ligue 1 », « dernier total… » */
function rankLabel(r: MetricRank, noun: string, competition: string, feminine = false): string {
  const tied = r.tied > 1 ? " à égalité" : "";
  if (r.rank === 1) return `${feminine ? "meilleure" : "meilleur"} ${noun} ${withDe(competition)}${tied}`;
  return `${ordinal(r.rank, feminine)} ${noun} ${withDe(competition)}${tied}`;
}

type Rule = (ctx: MatchContext) => (ScoredKey | null)[];

/** Applique une règle dans les deux sens : équipe qui attaque, équipe qui défend. */
const bothWays =
  (rule: (attack: TeamContext, defence: TeamContext, ctx: MatchContext) => ScoredKey | null): Rule =>
  (ctx) => [rule(ctx.home, ctx.away, ctx), rule(ctx.away, ctx.home, ctx)];

const venue: Rule = ({ home: { profile: h }, away: { profile: a }, league, competitionLabel }) => {
  const perMatch = (r: { played: number; points: number }) => (r.played >= 2 ? r.points / r.played : null);
  const homeRank = rankOn(league, h.team, (p) => perMatch(p.home));
  const awayRank = rankOn(league, a.team, (p) => perMatch(p.away));
  if (!homeRank || !awayRank || h.home.played < 3 || a.away.played < 3) return [null];
  const gap = homeRank.edge - awayRank.edge;
  const bothStrong = homeRank.edge > 0.45 && awayRank.edge > 0.45;
  const score = bothStrong ? (homeRank.edge + awayRank.edge) / 2 : Math.abs(gap) / 2;
  if (score < 0.3) return [null];
  const H = clubForms(h.team);
  const A = clubForms(a.team);
  return [
    {
      theme: "terrain",
      favors: bothStrong ? null : gap > 0 ? h.team : a.team,
      score: clamp(score) * 0.95,
      title: bothStrong
        ? `${capitalize(H.name)} chez soi, ${A.name} en voyage`
        : gap > 0
          ? "L'avantage du terrain"
          : `${capitalize(A.name)} à l'aise à l'extérieur`,
      description: `À domicile, ${H.name} a pris ${h.home.points} points sur ${h.home.played * 3} (${ordinal(homeRank.rank)} bilan ${withDe(competitionLabel)}). En déplacement, ${A.name} en a pris ${a.away.points} sur ${a.away.played * 3} (${ordinal(awayRank.rank)}).`,
    },
  ];
};

const attackVsDefence = bothWays(({ profile: a }, { profile: d }, { league, competitionLabel }) => {
  const att = rankOn(league, a.team, (p) => p.overall.goalsFor / p.overall.played);
  const def = rankOn(league, d.team, (p) => p.overall.goalsAgainst / p.overall.played, "low");
  if (!att || !def) return null;
  const A = clubForms(a.team);
  const D = clubForms(d.team);
  if (att.edge <= -0.6) {
    return {
      theme: `attaque-${a.team}`,
      favors: d.team,
      score: clamp(-att.edge) * 0.75,
      title: `Les buts qui manquent ${A.a}`,
      description: `${capitalize(A.name)} n'a marqué que ${plural(a.overall.goalsFor, "but")} en ${a.overall.played} matchs (${ordinal(att.rank, true)} attaque sur ${att.size}). En face, ${D.name} en encaisse ${decimal(def.value)} par match (${ordinal(def.rank, true)} défense).`,
    };
  }
  if (att.edge < 0.45) return null;
  const numbers = `${capitalize(A.name)} marque ${decimal(att.value)} ${att.value >= 2 ? "buts" : "but"} par match (${rankLabel(att, "attaque", competitionLabel, true)}), ${D.name} en encaisse ${decimal(def.value)} (${rankLabel(def, "défense", competitionLabel, true)}).`;
  if (def.edge >= 0.45) {
    return {
      theme: "attaque-defense",
      favors: null,
      score: clamp((att.edge + def.edge) / 2),
      title: `L'attaque ${A.de} face à la défense ${D.de}`,
      description: numbers,
    };
  }
  if (def.edge <= -0.3) {
    return {
      theme: "attaque-defense",
      favors: a.team,
      score: clamp((att.edge - def.edge) / 2) * 0.95,
      title: `La défense ${D.de} sous pression`,
      description: numbers,
    };
  }
  return null;
});

const form: Rule = ({ home, away, competitionLabel }) =>
  [home, away].map(({ profile: p }): ScoredKey | null => {
    const name = capitalize(clubForms(p.team).name);
    const de = clubForms(p.team).de;
    const wins = streak(p.matches, (m) => m.result === "V");
    const unbeaten = streak(p.matches, (m) => m.result !== "D");
    const losses = streak(p.matches, (m) => m.result === "D");
    const winless = streak(p.matches, (m) => m.result !== "V");
    const blank = streak(p.matches, (m) => m.goalsFor === 0);
    const base = { theme: `serie-${p.team}` };
    if (wins >= 3) {
      const conceded = p.matches.slice(0, wins).reduce((n, m) => n + m.goalsAgainst, 0);
      return { ...base, favors: p.team, score: clamp(0.5 + wins * 0.09), title: `La série ${de}`, description: `${name} a gagné ses ${wins} derniers matchs ${withDe(competitionLabel)}, avec ${plural(conceded, "but encaissé", "buts encaissés")} sur la période.` };
    }
    if (blank >= 2) {
      return { ...base, favors: null, score: clamp(0.5 + blank * 0.12), title: `Le but qui manque ${clubForms(p.team).a}`, description: `${name} n'a pas marqué lors de ses ${blank} derniers matchs ${withDe(competitionLabel)}.` };
    }
    if (losses >= 3) {
      return { ...base, favors: null, score: clamp(0.45 + losses * 0.1), title: `Arrêter la série ${de}`, description: `${name} reste sur ${losses} défaites de suite en ${competitionLabel}.` };
    }
    if (winless >= 4) {
      return { ...base, favors: null, score: clamp(0.35 + winless * 0.07), title: `La victoire qui se fait attendre`, description: `${name} n'a plus gagné depuis ${winless} matchs ${withDe(competitionLabel)}.` };
    }
    if (unbeaten >= 5) {
      return { ...base, favors: p.team, score: clamp(0.35 + unbeaten * 0.06), title: `L'invincibilité ${de}`, description: `${name} n'a pas perdu depuis ${unbeaten} matchs ${withDe(competitionLabel)}.` };
    }
    return null;
  });

const headToHead: Rule = ({ home: { profile: h }, headToHead: meetings, away: { profile: a } }) => {
  const out: (ScoredKey | null)[] = [];
  const om = a.team === OM ? a.team : h.team;
  const other = om === h.team ? a.team : h.team;
  const O = clubForms(om);
  const X = clubForms(other);
  const outcome = (m: HeadToHeadMatch) => {
    const gf = m.home === om ? m.homeGoals : m.awayGoals;
    const ga = m.home === om ? m.awayGoals : m.homeGoals;
    return gf > ga ? "V" : gf < ga ? "D" : "N";
  };

  // Sur ce terrain précis.
  const here = meetings.filter((m) => m.home === h.team);
  if (here.length >= 4) {
    const noWin = here.findIndex((m) => outcome(m) === "V");
    const noLoss = here.findIndex((m) => outcome(m) === "D");
    const winless = noWin === -1 ? here.length : noWin;
    const unbeaten = noLoss === -1 ? here.length : noLoss;
    const where = om === h.team ? `à domicile contre ${X.name}` : `sur la pelouse ${X.de}`;
    if (winless >= 3) {
      const last = here[noWin];
      const since = last ? `La dernière fois, c'était le ${longDate(last.date)} (${last.homeGoals}-${last.awayGoals}).` : `C'est le cas sur les ${here.length} derniers matchs recensés depuis 2014.`;
      out.push({ theme: "historique", favors: other, score: clamp(0.4 + winless * 0.08), title: `Un terrain qui résiste ${O.a}`, description: `${capitalize(O.name)} n'a gagné aucun de ses ${winless} derniers matchs de Ligue 1 ${where}. ${since}` });
    } else if (unbeaten >= 4) {
      out.push({ theme: "historique", favors: om, score: clamp(0.35 + unbeaten * 0.07), title: `Un adversaire qui réussit ${O.a}`, description: `${capitalize(O.name)} est invaincu lors de ses ${unbeaten} derniers matchs de Ligue 1 ${where}.` });
    }
  }

  // Cinq dernières confrontations, tous terrains.
  const last5 = meetings.slice(0, 5);
  if (last5.length === 5) {
    const wins = last5.filter((m) => outcome(m) === "V").length;
    const losses = last5.filter((m) => outcome(m) === "D").length;
    const goals = last5.reduce((n, m) => n + m.homeGoals + m.awayGoals, 0);
    if (wins >= 4 || losses >= 4) {
      const [winner, count] = wins >= 4 ? [om, wins] : [other, losses];
      out.push({ theme: "historique", favors: winner, score: 0.5 + count * 0.07, title: `L'ascendant ${clubForms(winner).de}`, description: `${capitalize(clubForms(winner).name)} a gagné ${count} des 5 dernières confrontations en Ligue 1.` });
    }
    if (goals >= 18) {
      out.push({ theme: "historique", favors: null, score: clamp(0.3 + goals * 0.018), title: "Une affiche à buts", description: `${goals} buts sur les 5 dernières confrontations en Ligue 1, soit ${decimal(goals / 5)} par match.` });
    } else if (goals <= 8) {
      out.push({ theme: "historique", favors: null, score: clamp(0.85 - goals * 0.04), title: "Une affiche fermée", description: `Seulement ${goals} buts sur les 5 dernières confrontations en Ligue 1.` });
    }
  }
  return out;
};

const RULES: Rule[] = [venue, attackVsDefence, form, headToHead];

/** Toutes les clés que les données justifient, de la plus marquante à la moins marquante. */
export function scoreKeys(ctx: MatchContext): ScoredKey[] {
  const enough = ctx.home.profile.overall.played >= MIN_MATCHES && ctx.away.profile.overall.played >= MIN_MATCHES;
  const rules = enough ? RULES : [headToHead];
  return rules
    .flatMap((rule) => rule(ctx))
    .filter((k): k is ScoredKey => k !== null)
    .sort((a, b) => b.score - a.score);
}

/** Sélection : un seul exemplaire par thème, et une pénalité si tout va dans le même sens. */
export function pickKeys(keys: readonly ScoredKey[], count = 3): ScoredKey[] {
  const picked: ScoredKey[] = [];
  const pool = [...keys];
  const family = (k: ScoredKey) => k.theme.split("-")[0];
  while (picked.length < count && pool.length > 0) {
    const weight = (k: ScoredKey) =>
      k.score -
      (k.favors && picked.some((p) => p.favors === k.favors) ? 0.15 : 0) -
      (picked.some((p) => family(p) === family(k)) ? 0.2 : 0);
    pool.sort((a, b) => weight(b) - weight(a));
    const next = pool.shift()!;
    picked.push(next);
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i].theme === next.theme) pool.splice(i, 1);
  }
  return picked;
}
