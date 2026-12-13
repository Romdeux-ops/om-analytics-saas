/**
 * Les clés du match. Chaque règle confronte les chiffres des deux équipes et produit, si les
 * données le justifient, une clé notée de 0 à 1 selon son caractère marquant. On garde les trois
 * meilleures sur des thèmes différents : deux affiches n'ont donc les mêmes clés que si
 * leurs chiffres racontent la même chose.
 */
import { capitalize, clubForms, decimal, joinList, longDate, withDe, ordinal, plural } from "./names";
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

export interface AbsentPlayer {
  name: string;
  reason: "injured" | "suspended";
  starts: number;
}

export interface TeamContext {
  profile: TeamProfile;
  absents: AbsentPlayer[];
  /** Dernier match toutes compétitions suivies, s'il a eu lieu 4 jours avant ou moins. */
  shortRest: { days: number; competition: string; opponent: string } | null;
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
/**
 * Une clé qui ne parle que de l'OM reviendrait à chaque journée : elle ne passe
 * que si rien de plus propre à l'affiche ne ressort.
 */
const soloWeight = (team: string) => (team === OM ? 0.6 : 1);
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

/** Force de l'un contre faiblesse de l'autre ; null si l'un des deux n'a rien de marquant. */
function mismatch(attack: MetricRank | null, weakness: MetricRank | null): number | null {
  if (!attack || !weakness || attack.edge < 0.2 || weakness.edge > -0.05) return null;
  return clamp((attack.edge - weakness.edge) / 2);
}

const lateGoals = bothWays(({ profile: a }, { profile: d }, { league, competitionLabel }) => {
  const score = mismatch(rankOn(league, a.team, (p) => p.lateFor), rankOn(league, d.team, (p) => p.lateAgainst, "low"));
  const rank = rankOn(league, a.team, (p) => p.lateFor);
  if (score === null || !rank || a.lateFor < 3 || d.lateAgainst < 2) return null;
  const A = clubForms(a.team);
  const D = clubForms(d.team);
  return {
    theme: "fin-de-match",
    favors: a.team,
    score,
    title: "Le dernier quart d'heure",
    description: `${capitalize(A.name)} a marqué ${a.lateFor} de ses ${a.overall.goalsFor} buts après la 75e minute, ${rankLabel(rank, "total", competitionLabel)}. ${capitalize(D.name)} en a encaissé ${d.lateAgainst} sur la même période.`,
  };
});

const earlyGoals = bothWays(({ profile: a }, { profile: d }, { league, competitionLabel }) => {
  const rank = rankOn(league, a.team, (p) => p.earlyFor);
  const score = mismatch(rank, rankOn(league, d.team, (p) => p.earlyAgainst, "low"));
  if (score === null || !rank || a.earlyFor < 3 || d.earlyAgainst < 2) return null;
  return {
    theme: "entame",
    favors: a.team,
    score: score * 0.95,
    title: "La première demi-heure",
    description: `${plural(a.earlyFor, "but")} ${a.earlyFor > 1 ? "inscrits" : "inscrit"} avant la 30e minute pour ${clubForms(a.team).name}, ${rankLabel(rank, "total", competitionLabel)}. ${capitalize(clubForms(d.team).name)} en a concédé ${d.earlyAgainst} dans ce créneau.`,
  };
});

const shotVolume = bothWays(({ profile: a }, { profile: d }, { league }) => {
  const rank = rankOn(league, a.team, (p) => p.averages?.shots);
  const score = mismatch(rank, rankOn(league, d.team, (p) => p.averages?.shotsAgainst, "low"));
  if (score === null || !a.averages || !d.averages) return null;
  return {
    theme: "tirs",
    favors: a.team,
    score: score * 0.85,
    title: `Contenir les tirs ${clubForms(a.team).de}`,
    description: `${capitalize(clubForms(a.team).name)} frappe ${decimal(a.averages.shots)} fois par match (${ordinal(rank!.rank)} sur ${rank!.size}). ${capitalize(clubForms(d.team).name)} concède ${decimal(d.averages.shotsAgainst)} tirs en moyenne.`,
  };
});

const corners = bothWays(({ profile: a }, { profile: d }, { league }) => {
  const rank = rankOn(league, a.team, (p) => p.averages?.corners);
  const score = mismatch(rank, rankOn(league, d.team, (p) => p.averages?.cornersAgainst, "low"));
  if (score === null || !a.averages || !d.averages) return null;
  return {
    theme: "corners",
    favors: a.team,
    score: score * 0.75,
    title: "Le nombre de corners",
    description: `${decimal(a.averages.corners)} corners obtenus par match pour ${clubForms(a.team).name} (${ordinal(rank!.rank)} sur ${rank!.size}), face à une équipe ${clubForms(d.team).de} qui en concède ${decimal(d.averages.cornersAgainst)}.`,
  };
});

const finishing = bothWays(({ profile: a }, { profile: d }, { league }) => {
  if (!a.averages || a.overall.goalsFor < 5) return null;
  const rank = rankOn(league, a.team, (p) => p.averages?.conversion);
  if (!rank || Math.abs(rank.edge) < 0.6) return null;
  const A = clubForms(a.team);
  const good = rank.edge > 0;
  return {
    theme: "finition",
    favors: good ? a.team : d.team,
    score: clamp(Math.abs(rank.edge)) * 0.75 * soloWeight(a.team),
    title: good ? `Le réalisme ${A.de}` : `La finition ${A.de}`,
    description: good
      ? `${capitalize(A.name)} convertit ${decimal(a.averages.conversion, 0)} % de ses tirs cadrés (${ordinal(rank.rank)} sur ${rank.size}). Peu de tirs peuvent suffire.`
      : `${capitalize(A.name)} ne convertit que ${decimal(a.averages.conversion, 0)} % de ses tirs cadrés (${ordinal(rank.rank)} sur ${rank.size}), malgré ${decimal(a.averages.shots)} tirs par match.`,
  };
});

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

const possession: Rule = ({ home: { profile: h }, away: { profile: a }, league }) => {
  const hr = rankOn(league, h.team, (p) => p.averages?.possession);
  const ar = rankOn(league, a.team, (p) => p.averages?.possession);
  if (!hr || !ar) return [null];
  const numbers = `${decimal(hr.value, 0)} % de possession en moyenne pour ${clubForms(h.team).name} (${ordinal(hr.rank, true)} équipe sur ${hr.size}), ${decimal(ar.value, 0)} % pour ${clubForms(a.team).name} (${ordinal(ar.rank, true)}).`;
  if (hr.edge > 0.5 && ar.edge > 0.5) {
    return [
      {
        theme: "possession",
        favors: null,
        score: clamp((hr.edge + ar.edge) / 2) * 0.85,
        title: "Deux équipes qui veulent le ballon",
        description: `${numbers} L'une des deux devra s'en passer.`,
      },
    ];
  }
  const diff = Math.abs(hr.value - ar.value);
  if (diff < 6) return [null];
  const [more, less] = hr.value > ar.value ? [h, a] : [a, h];
  return [
    {
      theme: "possession",
      favors: null,
      score: clamp(diff / 18) * 0.85,
      title: "Le ballon contre les espaces",
      description: `${numbers} ${capitalize(clubForms(more.team).name)} devrait faire le jeu, ${clubForms(less.team).name} attendre ses moments.`,
    },
  ];
};

const firstGoal: Rule = ({ home, away }) =>
  [home, away].map(({ profile: p }): ScoredKey | null => {
    if (p.openedScoring < 4 || p.concededFirst < 3) return null;
    const winRate = p.openedScoringWins / p.openedScoring;
    const pointsBehind = p.concededFirstPoints / p.concededFirst;
    const name = clubForms(p.team).name;
    if (winRate >= 0.75 && pointsBehind <= 1) {
      return {
        theme: "premier-but",
        favors: null,
        score: clamp(winRate - pointsBehind / 3) * 0.9 * soloWeight(p.team),
        title: "Ouvrir le score",
        description: `Quand ${name} marque en premier, le bilan est de ${plural(p.openedScoringWins, "victoire")} en ${p.openedScoring} matchs. Mené, ${name} n'a pris que ${plural(p.concededFirstPoints, "point")} en ${p.concededFirst} matchs.`,
      };
    }
    if (pointsBehind >= 1.3) {
      return {
        theme: "premier-but",
        favors: p.team,
        score: clamp(pointsBehind / 2.2) * 0.9 * soloWeight(p.team),
        title: `La capacité de réaction ${clubForms(p.team).de}`,
        description: `${capitalize(name)} a encaissé le premier but ${p.concededFirst} fois et en a tiré ${plural(p.concededFirstPoints, "point")}. Mener ne suffira pas.`,
      };
    }
    if (winRate <= 0.5) {
      return {
        theme: "premier-but",
        favors: null,
        score: clamp(1 - winRate) * 0.8 * soloWeight(p.team),
        title: `Tenir un avantage, le souci ${clubForms(p.team).de}`,
        description: `${capitalize(name)} a ouvert le score ${p.openedScoring} fois cette saison, pour ${plural(p.openedScoringWins, "victoire")} seulement.`,
      };
    }
    return null;
  });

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

const topScorer = bothWays(({ profile: p, absents }, _defence, { competitionLabel }) => {
  const [best, second] = p.scorers;
  if (!best || p.overall.goalsFor < 6) return null;
  const club = clubForms(p.team);
  const share = best.goals / p.overall.goalsFor;
  const isAbsent = absents.some((a) => samePlayer(a.name, best.name));
  if (isAbsent && best.goals >= 3) {
    return { theme: `buteur-${p.team}`, favors: null, score: clamp(0.8 + share * 0.5), title: `Remplacer ${best.name}`, description: `Meilleur buteur ${club.de} avec ${best.goals} buts sur ${p.overall.goalsFor} en ${competitionLabel}, ${best.name} est absent.${second ? ` Derrière, ${second.name} en compte ${second.goals}.` : ""}` };
  }
  if (isAbsent || best.goals < 5 || share < 0.3) return null;
  return { theme: `buteur-${p.team}`, favors: p.team, score: clamp(0.3 + share * 1.1) * soloWeight(p.team), title: `Le poids ${withDe(best.name)}`, description: `${best.goals} des ${p.overall.goalsFor} buts ${club.de} en ${competitionLabel}, soit ${decimal(share * 100, 0)} %.${second ? ` Le deuxième buteur, ${second.name}, en est à ${second.goals}.` : ""}` };
});

const absences = bothWays(({ profile: p, absents }) => {
  const best = p.scorers[0];
  const key = absents.filter((a) => a.starts >= Math.max(4, p.overall.played * 0.5) && !(best && samePlayer(a.name, best.name)));
  if (key.length === 0) return null;
  const club = clubForms(p.team);
  const list = key.slice(0, 3).map((a) => `${a.name} (${plural(a.starts, "titularisation")}, ${a.reason === "suspended" ? "suspendu" : "blessé"})`);
  return { theme: `absents-${p.team}`, favors: null, score: clamp(0.5 + key.length * 0.13), title: `Les absences ${club.de}`, description: `${capitalize(club.name)} devra composer sans ${joinList(list)}.` };
});

/** « L'OM a joué il y a 3 jours en Europa League contre le Celta. » */
export function restSentence(t: TeamContext): string | null {
  const r = t.shortRest;
  if (!r) return null;
  return `${capitalize(clubForms(t.profile.team).name)} a joué il y a ${plural(r.days, "jour")} en ${r.competition} contre ${clubForms(r.opponent).name}.`;
}

const fatigue: Rule = ({ home, away }) => {
  if (!home.shortRest && !away.shortRest) return [null];
  const tell = restSentence;
  if (home.shortRest && away.shortRest) {
    return [{ theme: "repos", favors: null, score: 0.5, title: "Deux équipes sur la récupération", description: `${tell(home)} ${tell(away)}` }];
  }
  const tired = home.shortRest ? home : away;
  return [{ theme: "repos", favors: null, score: 0.4 + (4 - tired.shortRest!.days) * 0.12, title: `La fraîcheur ${clubForms(tired.profile.team).de}`, description: `${tell(tired)} La gestion des remplacements comptera.` }];
};

const RULES: Rule[] = [
  lateGoals, earlyGoals, shotVolume, corners, finishing, venue, possession, firstGoal,
  attackVsDefence, form, headToHead, topScorer, absences, fatigue,
];

export function samePlayer(a: string, b: string): boolean {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[øØ]/g, "o").toLowerCase().trim();
  return norm(a) === norm(b);
}

/** Toutes les clés que les données justifient, de la plus marquante à la moins marquante. */
export function scoreKeys(ctx: MatchContext): ScoredKey[] {
  const enough = ctx.home.profile.overall.played >= MIN_MATCHES && ctx.away.profile.overall.played >= MIN_MATCHES;
  const rules = enough ? RULES : [headToHead, absences, fatigue];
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
