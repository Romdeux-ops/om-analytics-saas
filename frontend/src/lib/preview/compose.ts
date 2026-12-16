/** Mise en texte de l'avant-match à partir des chiffres. Aucune phrase n'avance un fait absent des données. */
import { capitalize, clubForms, clubLabel, decimal, joinList, longDate, ordinal, plural } from "./names";
import { pickKeys, restSentence, samePlayer, scoreKeys, type HeadToHeadMatch, type MatchContext, type MatchKey, type TeamContext } from "./insights";
import { rankOn, streak, type MetricRank, type TeamProfile } from "./season-stats";
import { fullTeamName } from "@/src/lib/ui/teams";

export interface KeyPlayer {
  name: string;
  team: string;
  description: string;
}

export interface Tendency {
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  predictionText: string;
}

export interface ComposedPreview {
  headline: string;
  subheadline: string;
  paragraphs: string[];
  tacticalKeys: MatchKey[];
  /** Un joueur par équipe, celui de l'OM en premier. */
  keyPlayer: KeyPlayer | null;
  opponentKeyPlayer: KeyPlayer | null;
  tendency: Tendency | null;
}

export interface SquadPlayer {
  name: string;
  assists: number;
}

export interface TeamSheet extends TeamContext {
  coach: string | null;
  formation: string | null;
  standing: { rank: number; points: number } | null;
  /** Effectif actuel ; vide si la source est indisponible. */
  squad: SquadPlayer[];
  /** Buts du joueur dans l'autre compétition suivie, par nom. */
  otherGoals?: { competition: string; scorers: { name: string; goals: number }[] };
}

export interface ComposeInput extends MatchContext {
  home: TeamSheet;
  away: TeamSheet;
  /** « 15e journée de Ligue 1 », « Coupe de France, 32es de finale ». */
  occasion: string;
  /** Compétition du match ; `competitionLabel` est celle des statistiques (le championnat, pour la Coupe). */
  eventLabel: string;
  stadium: string;
  /** Jours entre les données et le coup d'envoi : au-delà de 10, l'enjeu comptable n'a pas encore de sens. */
  daysAhead: number;
  model: { home: number; draw: number; away: number; expectedHome: number; expectedAway: number } | null;
}

const OM = "Marseille";

// ---------------------------------------------------------------------------
// Titre et chapeau
// ---------------------------------------------------------------------------

function headlineOf(input: ComposeInput): string {
  const { home, away, headToHead } = input;
  const H = clubForms(home.profile.team);
  const A = clubForms(away.profile.team);
  const pair = `${clubLabel(home.profile.team)} - ${clubLabel(away.profile.team)}`;
  const options: { score: number; text: string }[] = [];

  for (const [side, foe] of [[home, away], [away, home]] as const) {
    const name = capitalize(clubForms(side.profile.team).name);
    const other = clubForms(foe.profile.team);
    const wins = streak(side.profile.matches, (m) => m.result === "V");
    const winless = streak(side.profile.matches, (m) => m.result !== "V");
    const bonus = side.profile.team === OM ? 0.1 : 0;
    const move = side === home ? `reçoit ${other.name}` : `se déplace ${foe.profile.team === OM ? "à Marseille" : other.a}`;
    if (wins >= 3) options.push({ score: 0.5 + wins * 0.08 + bonus, text: `Sur une série de ${wins} victoires, ${clubForms(side.profile.team).name} ${move}` });
    if (winless >= 4) options.push({ score: 0.4 + winless * 0.07 + bonus, text: `${name} ${move} pour mettre fin à ${winless} matchs sans victoire` });
  }

  const homeUnbeaten = streak(home.profile.matches.filter((m) => m.isHome), (m) => m.result !== "D");
  if (homeUnbeaten >= 5) options.push({ score: 0.45 + homeUnbeaten * 0.05, text: `Invaincu sur sa pelouse depuis ${homeUnbeaten} matchs, ${H.name} reçoit ${A.name}` });

  if (home.standing && away.standing) {
    const gap = Math.abs(home.standing.points - away.standing.points);
    const best = Math.min(home.standing.rank, away.standing.rank);
    const worst = Math.max(home.standing.rank, away.standing.rank);
    const size = input.league.length;
    if (worst <= 5) options.push({ score: 0.85, text: gap === 0 ? `${pair}, à égalité de points en haut du tableau` : `${pair}, ${plural(gap, "point")} d'écart dans le haut du tableau` });
    else if (best >= size - 6 && size >= 10) options.push({ score: 0.75, text: `${pair}, un match pour s'éloigner du bas de tableau` });
    else if (gap <= 3) options.push({ score: 0.6, text: gap === 0 ? `${pair}, deux équipes à égalité de points` : `${pair}, ${plural(gap, "point")} entre les deux équipes` });
    options.push({ score: 0.3, text: `${pair} : le ${ordinal(home.standing.rank)} reçoit le ${ordinal(away.standing.rank)}` });
  }

  const om = home.profile.team === OM ? home : away;
  const here = headToHead.filter((m) => m.home === home.profile.team);
  const firstWin = here.findIndex((m) => (m.home === om.profile.team ? m.homeGoals > m.awayGoals : m.awayGoals > m.homeGoals));
  if (om === away && firstWin >= 4) {
    options.push({ score: 0.5 + firstWin * 0.07, text: `${capitalize(A.name)} cherche une première victoire sur la pelouse ${H.de} depuis ${here[firstWin].date.slice(0, 4)}` });
  }

  options.sort((a, b) => b.score - a.score);
  return options[0]?.text ?? `${pair}, ${input.occasion}`;
}

function subheadlineOf({ home, away, occasion, stadium }: ComposeInput): string {
  const intro = `${occasion}, ${stadium}.`;
  if (!home.standing || !away.standing) return intro;
  const H = capitalize(clubForms(home.profile.team).name);
  const A = clubForms(away.profile.team).name;
  return `${intro} ${H} est ${ordinal(home.standing.rank)} avec ${plural(home.standing.points, "point")}, ${A} ${ordinal(away.standing.rank)} avec ${away.standing.points}.`;
}

// ---------------------------------------------------------------------------
// Paragraphes
// ---------------------------------------------------------------------------

function formSentence(p: TeamProfile): string | null {
  const last = p.matches.slice(0, 5);
  if (last.length < 3) return null;
  const count = (r: string) => last.filter((m) => m.result === r).length;
  const parts = [
    count("V") ? plural(count("V"), "victoire") : null,
    count("N") ? plural(count("N"), "nul") : null,
    count("D") ? plural(count("D"), "défaite") : null,
  ].filter((x): x is string => x !== null);
  const gf = last.reduce((n, m) => n + m.goalsFor, 0);
  const ga = last.reduce((n, m) => n + m.goalsAgainst, 0);
  return `${capitalize(clubForms(p.team).name)} sort de ${last.length} matchs avec ${joinList(parts)} (${plural(gf, "but marqué", "buts marqués")}, ${ga} ${ga >= 2 ? "encaissés" : "encaissé"})`;
}

function stakes(input: ComposeInput, withRest: boolean): string {
  const { home, away, eventLabel } = input;
  const H = clubForms(home.profile.team);
  const A = clubForms(away.profile.team);
  const out: string[] = [];
  const isFar = input.daysAhead > 10;
  if (isFar) out.push(`Le match est dans ${input.daysAhead} jours : les chiffres ci-dessous seront mis à jour d'ici là.`);
  if (home.standing && away.standing) {
    const [ahead, behind, aheadForms, behindForms] =
      home.standing.rank < away.standing.rank ? [home, away, H, A] : [away, home, A, H];
    const gap = ahead.standing!.points - behind.standing!.points;
    if (isFar) {
      // Trop de journées d'ici au match pour parler de dépassement au classement.
    } else if (gap === 0) out.push("Les deux équipes ont le même total de points.");
    else if (gap < 3) out.push(`Avec ${plural(gap, "point")} de retard, ${behindForms.name} passerait devant en cas de victoire.`);
    else if (gap === 3) out.push(`Une victoire permettrait ${behindForms.a} de revenir à hauteur ${aheadForms.de}.`);
    else out.push(`${capitalize(aheadForms.name)} compte ${gap} points d'avance.`);
  } else {
    out.push(`${capitalize(H.name)} reçoit ${A.name} en ${eventLabel}.`);
  }
  for (const t of [home, away]) {
    const sentence = formSentence(t.profile);
    if (sentence) out.push(`${sentence}.`);
  }
  if (withRest) out.push(...[home, away].flatMap((t) => restSentence(t) ?? []));
  return out.join(" ");
}

interface Trait {
  rank: MetricRank | null;
  text: (value: number, rank: string) => string;
}

function traitsOf(league: TeamProfile[], p: TeamProfile): Trait[] {
  const on = (metric: (x: TeamProfile) => number | null | undefined, best: "high" | "low" = "high") => rankOn(league, p.team, metric, best);
  return [
    { rank: on((x) => x.overall.goalsFor / x.overall.played), text: (_v, r) => `${plural(p.overall.goalsFor, "but marqué", "buts marqués")} en ${plural(p.overall.played, "match", "matchs")} (${r})` },
    { rank: on((x) => x.overall.goalsAgainst / x.overall.played, "low"), text: (_v, r) => `${plural(p.overall.goalsAgainst, "but encaissé", "buts encaissés")} (${r})` },
    { rank: on((x) => x.averages?.shots), text: (v, r) => `${decimal(v)} tirs tentés par match (${r})` },
    { rank: on((x) => x.averages?.shotsAgainst, "low"), text: (v, r) => `${decimal(v)} tirs concédés par match (${r})` },
    { rank: on((x) => x.averages?.conversion), text: (v, r) => `${decimal(v, 0)} % de tirs cadrés convertis (${r})` },
    { rank: on((x) => x.cleanSheets / x.overall.played), text: (_v, r) => `${p.cleanSheets === 0 ? "aucun match" : plural(p.cleanSheets, "match", "matchs")} sans encaisser (${r})` },
    { rank: on((x) => x.averages?.possession), text: (v, r) => `${decimal(v, 0)} % de possession (${r})` },
  ];
}

function strengths(input: ComposeInput): string | null {
  const out = [input.home, input.away].flatMap(({ profile }) => {
    if (profile.overall.played < 4) return [];
    const traits = traitsOf(input.league, profile)
      .filter((t): t is Trait & { rank: MetricRank } => t.rank !== null)
      .sort((a, b) => b.rank.edge - a.rank.edge);
    const say = (t: Trait & { rank: MetricRank }) => t.text(t.rank.value, `${ordinal(t.rank.rank)} sur ${t.rank.size}`);
    const good = traits.filter((t) => t.rank.edge > 0.25).slice(0, 2);
    const bad = traits.filter((t) => t.rank.edge < -0.25).slice(-1);
    const de = clubForms(profile.team).de;
    const sentences: string[] = [];
    if (good.length > 0) sentences.push(`${good.length > 1 ? "Les points forts" : "Le point fort"} ${de} : ${joinList(good.map(say))}.`);
    if (bad.length > 0) sentences.push(`${good.length > 0 ? "Le point faible" : `Le point faible ${de}`} : ${say(bad[0])}.`);
    return sentences.length > 0 ? [sentences.join(" ")] : [];
  });
  return out.length > 0 ? out.join(" ") : null;
}

function history(meetings: readonly HeadToHeadMatch[], home: string, away: string): string | null {
  if (meetings.length === 0) return null;
  const om = away === OM ? away : home;
  const other = om === home ? away : home;
  const wins = (team: string) =>
    meetings.filter((m) => (m.home === team ? m.homeGoals > m.awayGoals : m.awayGoals > m.homeGoals)).length;
  const w = wins(om);
  const l = wins(other);
  const draws = meetings.length - w - l;
  const last = meetings[0];
  const since = meetings[meetings.length - 1].date.slice(0, 4);
  const balance =
    meetings.length >= 3
      ? `En ${meetings.length} confrontations de Ligue 1 depuis ${since}, ${clubForms(om).name} compte ${w === 0 ? "aucune victoire" : plural(w, "victoire")}, ${clubForms(other).name} ${l === 0 ? (w === 0 ? "non plus" : "aucune") : l}, pour ${draws === 0 ? "aucun nul" : plural(draws, "nul")}. `
      : "";
  return `${balance}La dernière, le ${longDate(last.date)}, s'est terminée par ${last.homeGoals}-${last.awayGoals} sur la pelouse ${clubForms(last.home).de}.`;
}

function squads({ home, away }: ComposeInput): string | null {
  const out: string[] = [];
  const bench = (t: TeamSheet) =>
    t.coach ? `${t.coach}${t.formation ? `, dont l'équipe débute le plus souvent en ${t.formation},` : ""}` : null;
  const hb = bench(home);
  const ab = bench(away);
  if (hb && ab) out.push(`Sur les bancs, ${hb} affronte ${ab.replace(/,$/, "")}.`);
  for (const t of [home, away]) {
    if (t.absents.length === 0) continue;
    out.push(`Absents côté ${clubLabel(t.profile.team)} : ${joinList(t.absents.slice(0, 6).map((a) => a.name))}.`);
  }
  return out.length > 0 ? out.join(" ") : null;
}

// ---------------------------------------------------------------------------
// Joueurs à suivre
// ---------------------------------------------------------------------------

function keyPlayerOf(sheet: TeamSheet, competitionLabel: string): KeyPlayer | null {
  const { profile, absents, squad } = sheet;
  const inSquad = (name: string) => squad.length === 0 || squad.some((p) => samePlayer(p.name, name));
  const candidates = profile.scorers
    .filter((s) => inSquad(s.name) && !absents.some((a) => samePlayer(a.name, s.name)))
    .map((s) => ({ ...s, weight: s.goals + s.recentGoals * 1.5 }))
    .sort((a, b) => b.weight - a.weight);
  const best = candidates[0];
  if (!best) return null;

  const club = clubForms(profile.team);
  const details: string[] = [];
  const penalties = best.penalties > 0 ? ` (dont ${plural(best.penalties, "penalty", "penaltys")})` : "";
  const isTop = profile.scorers[0].name === best.name && (profile.scorers[1]?.goals ?? 0) < best.goals;
  details.push(`${plural(best.goals, "but")}${penalties} en ${competitionLabel} cette saison${isTop ? `, meilleur buteur ${club.de}` : ""}.`);
  if (best.recentMatches >= 2) details.push(`Buteur lors de ${best.recentMatches} des ${Math.min(5, profile.overall.played)} derniers matchs.`);
  const other = sheet.otherGoals?.scorers.find((s) => samePlayer(s.name, best.name));
  if (other) details.push(`À ajouter : ${plural(other.goals, "but")} en ${sheet.otherGoals!.competition}.`);
  const assists = squad.find((p) => samePlayer(p.name, best.name))?.assists ?? 0;
  if (assists >= 2) details.push(`${assists} passes décisives.`);
  return { name: best.name, team: fullTeamName(profile.team), description: details.join(" ") };
}

// ---------------------------------------------------------------------------
// Tendance
// ---------------------------------------------------------------------------

function tendencyOf({ model, home, away }: ComposeInput): Tendency | null {
  if (!model) return null;
  const homeWinPct = Math.round(model.home * 100);
  const awayWinPct = Math.round(model.away * 100);
  const H = clubForms(home.profile.team).name;
  const A = clubForms(away.profile.team).name;
  const gap = Math.abs(model.home - model.away);
  const favorite = model.home > model.away ? H : A;
  const verdict =
    gap < 0.07 ? "Le modèle ne dégage pas de favori."
    : gap < 0.2 ? `Léger avantage ${favorite === H ? clubForms(home.profile.team).a : clubForms(away.profile.team).a}.`
    : gap < 0.4 ? `${capitalize(favorite)} part favori.`
    : `${capitalize(favorite)} est nettement favori.`;
  return {
    homeWinPct,
    drawPct: 100 - homeWinPct - awayWinPct,
    awayWinPct,
    predictionText: `${verdict} Buts attendus : ${decimal(model.expectedHome)} pour ${H}, ${decimal(model.expectedAway)} pour ${A}.`,
  };
}

// ---------------------------------------------------------------------------

export function composePreview(input: ComposeInput): ComposedPreview {
  const { home, away, competitionLabel } = input;
  const om = home.profile.team === OM ? home : away.profile.team === OM ? away : home;
  const opponent = om === home ? away : home;
  const keys = pickKeys(scoreKeys(input));
  return {
    headline: headlineOf(input),
    subheadline: subheadlineOf(input),
    paragraphs: [
      stakes(input, !keys.some((k) => k.theme === "repos")),
      strengths(input),
      history(input.headToHead, home.profile.team, away.profile.team),
      squads(input),
    ].filter((p): p is string => p !== null),
    tacticalKeys: keys.map(({ title, description }) => ({ title, description })),
    keyPlayer: keyPlayerOf(om, competitionLabel),
    opponentKeyPlayer: keyPlayerOf(opponent, competitionLabel),
    tendency: tendencyOf(input),
  };
}

/** Trois chiffres situés dans le championnat, pour la présentation des deux bancs. */
export interface TeamStyle {
  label: string;
  figures: { label: string; value: string; rank: string | null }[];
}

export function styleOf(league: TeamProfile[], team: string): TeamStyle | null {
  const p = league.find((x) => x.team === team);
  if (!p || !p.averages || p.overall.played < 2) return null;
  const { possession } = p.averages;
  const figure = (label: string, metric: (x: TeamProfile) => number | null | undefined, unit = "", best: "high" | "low" = "high", digits = 1) => {
    const value = metric(p);
    const rank = rankOn(league, team, metric, best);
    return { label, value: value == null ? "—" : `${decimal(value, digits)}${unit}`, rank: rank ? `${ordinal(rank.rank)} sur ${rank.size}` : null };
  };
  return {
    label: possession >= 54 ? "Équipe de possession" : possession <= 46 ? "Laisse le ballon à l'adversaire" : "Possession partagée",
    figures: [
      figure("Possession", (x) => x.averages?.possession, " %", "high", 0),
      figure("Tirs par match", (x) => x.averages?.shots),
      figure("Buts marqués par match", (x) => x.overall.goalsFor / x.overall.played),
      figure("Buts encaissés par match", (x) => x.overall.goalsAgainst / x.overall.played, "", "low"),
    ],
  };
}
