/**
 * Contrôles de l'avant-match calculé (pas de framework de test dans le projet).
 * Usage : `bun scripts/check-preview.ts` depuis `frontend/`.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UnavailablePlayersSection } from "@/src/components/simulation/UnavailablePlayersSection";
import { composePreview, type ComposeInput, type TeamSheet } from "@/src/lib/preview/compose";
import { buildLeague, buildTeamProfile, rankOn, streak, tableOf, type SeasonMatch } from "@/src/lib/preview/season-stats";
import { parseRssItems, readOverrides } from "@/src/lib/data/match-preview";
import { parseEvent } from "@/src/lib/data/season-matches";
import { decodeHtmlEntities } from "@/src/lib/text/html-entities";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// Championnat fictif de 10 clubs, aller-retour, scores déterministes.
const TEAMS = ["Marseille", "Lyon", "Angers", "Monaco", "Paris-SG", "Lille", "Le Havre", "Nice", "Brest", "Auxerre"];
const START = Date.UTC(2026, 7, 1);
const season: SeasonMatch[] = [];
TEAMS.forEach((home, h) =>
  TEAMS.forEach((away, a) => {
    if (h === a) return;
    const homeGoals = (h * 7 + a * 3) % 4;
    const awayGoals = (h * 5 + a * 11) % 3;
    const goals = [
      ...Array.from({ length: homeGoals }, (_, i) => ({ side: "home" as const, minute: 10 + i * 35, clock: `${10 + i * 35}'`, scorer: `Joueur ${h}${i % 2}`, penalty: false, ownGoal: false })),
      ...Array.from({ length: awayGoals }, (_, i) => ({ side: "away" as const, minute: 20 + i * 60, clock: `${20 + i * 60}'`, scorer: `Joueur ${a}0`, penalty: false, ownGoal: false })),
    ].sort((x, y) => x.minute - y.minute);
    const stats = (n: number) => ({ possession: 40 + n * 2, shots: 8 + n, shotsOnTarget: 3 + (n % 4), corners: 3 + (n % 5) });
    season.push({ id: `${h}-${a}`, date: new Date(START + season.length * 86_400_000).toISOString(), home, away, homeGoals, awayGoals, goals, shootout: null, extraTime: false, stats: { home: stats(h), away: stats(a) } });
  }),
);

const end = new Date(START + 365 * 86_400_000);
const league = buildLeague(season, end);

check("chaque équipe a joué 18 matchs", league.every((p) => p.overall.played === 18));
check("buts marqués = buts encaissés sur la saison", league.reduce((n, p) => n + p.overall.goalsFor - p.overall.goalsAgainst, 0) === 0);
check("domicile + extérieur = total", league.every((p) => p.home.points + p.away.points === p.overall.points));
check("classement trié par points", tableOf(league).every((r, i, t) => i === 0 || t[i - 1].points >= r.points));

const cutoff = new Date(season[20].date);
check("un match joué ne voit pas les matchs suivants", buildLeague(season, cutoff).every((p) => p.matches.every((m) => new Date(m.date) < cutoff)));

const best = rankOn(league, "Auxerre", (p) => p.averages?.possession);
check("rang : la meilleure possession est 1re", best?.rank === 1 && best.edge === 1);
check("série : s'arrête au premier échec", streak(buildTeamProfile(season, "Lyon", end).matches, () => false) === 0);

const sheet = (team: string, extra: Partial<TeamSheet> = {}): TeamSheet => {
  const row = tableOf(league).find((r) => r.team === team)!;
  return { profile: buildTeamProfile(season, team, end), absents: [], shortRest: null, coach: `Coach ${team}`, formation: "4-3-3", standing: row, squad: [], ...extra };
};
const input = (home: TeamSheet, away: TeamSheet, extra: Partial<ComposeInput> = {}): ComposeInput => ({
  home, away, league, headToHead: [], competitionLabel: "Ligue 1", kickoff: end.toISOString(), occasion: "19e journée de Ligue 1", eventLabel: "Ligue 1", stadium: "Stade", daysAhead: 2, model: null, ...extra,
});

const previews = TEAMS.slice(1).map((t) => composePreview(input(sheet(t), sheet("Marseille"))));
const signature = (p: (typeof previews)[number]) => p.tacticalKeys.map((k) => k.description).join("|");
check("les clés diffèrent d'un adversaire à l'autre", new Set(previews.map(signature)).size === previews.length);
check("trois clés au plus, sans doublon", previews.every((p) => p.tacticalKeys.length <= 3 && new Set(p.tacticalKeys.map((k) => k.title)).size === p.tacticalKeys.length));
const everything = previews.map((p) => JSON.stringify(p)).join(" ");
check("aucune valeur manquante dans les textes", !/undefined|NaN|\[object|null (but|point|match)/.test(everything));
check("élisions françaises", !/\bde (Angers|Auxerre|Le Havre|Le PSG|l'OM pour)\b|\bà (le|Le) /.test(everything), everything.match(/\bde (Angers|Auxerre|Le Havre)\b.{0,20}/)?.[0]);
check("pas de pronostic sans modèle", previews.every((p) => p.tendency === null));

const star = sheet("Marseille").profile.scorers[0].name;
const without = composePreview(input(sheet("Lyon"), sheet("Marseille", { absents: [{ name: star, reason: "injured", starts: 10 }] })));
check("un buteur absent n'est plus le joueur à suivre", without.keyPlayer?.name !== star);
check("un buteur absent devient une clé du match", without.tacticalKeys.some((k) => k.title.includes(star)));

const tendency = composePreview(input(sheet("Lyon"), sheet("Marseille"), { model: { home: 0.335, draw: 0.33, away: 0.335, expectedHome: 1.2, expectedAway: 1.2 } })).tendency!;
check("1 N 2 : somme à 100", tendency.homeWinPct + tendency.drawPct + tendency.awayWinPct === 100);

check("corrections : champs inconnus ignorés", JSON.stringify(readOverrides({ headline: "x", sourceBadge: "y" })) === '{"headline":"x"}');

const parsed = parseEvent({
  id: "1",
  date: "2026-12-06T19:45Z",
  competitions: [
    {
      status: { type: { completed: true } },
      competitors: [
        { homeAway: "home", score: "1", team: { id: "176", displayName: "Marseille" } },
        { homeAway: "away", score: "0", team: { id: "2502", displayName: "Nice" } },
      ],
      details: [{ scoringPlay: true, clock: { displayValue: "90'+4'" }, team: { id: "176" }, athletesInvolved: [{ displayName: "X" }] }],
    },
  ],
});
check("lecture ESPN : but du temps additionnel", parsed?.goals[0]?.minute === 90 && parsed.goals[0].side === "home" && parsed.stats === null);

// Revue de presse : entités des flux RSS.
const decodes = (label: string, raw: string, expected: string) => {
  const actual = decodeHtmlEntities(raw);
  check(`entités : ${label}`, actual === expected, actual === expected ? "" : `« ${actual} » au lieu de « ${expected} »`);
};
decodes("hexadécimales, casse indifférente", "d&#xE9;luge face &#Xe0; Rennes", "déluge face à Rennes");
decodes("décimales, zéros en tête compris", "l&#039;OM &#233;limin&#233; &#8217;", "l'OM éliminé ’");
decodes("hors du plan de base", "&#x26BD; &#128309;", "⚽ 🔵");
decodes("nommées, casse respectée", "&Eacute;quipe &eacute;lue &laquo;&nbsp;c&oelig;ur&nbsp;&raquo; &hellip;", "Équipe élue «\u00a0cœur\u00a0» …");
decodes("une seule passe", "&amp;lt;b&amp;gt; &amp;#xE9; &#38;eacute;", "&lt;b&gt; &#xE9; &eacute;");
decodes("inconnues ou invalides laissées telles quelles", "&inconnue; &constructor; &#0; &#xD800; &#x110000; &#; OM & PSG", "&inconnue; &constructor; &#0; &#xD800; &#x110000; &#; OM & PSG");

const [plain, cdata, ...others] = parseRssItems(`<rss><channel>
  <item><title>OL - OM&#xA0;: &#xE9;pisode&#xA0;2</title><link>https://exemple.test/a?x=1&amp;y=2</link><enclosure url="https://exemple.test/photo.jpg"/></item>
  <item><title><![CDATA[L&#039;OM &lt;script&gt; & co]]></title><link>https://exemple.test/b</link></item>
  <item><title>Sans lien</title></item>
</channel></rss>`);
check("flux : titre entier et lien décodés, rien d'autre de repris", JSON.stringify(plain) === JSON.stringify({ title: "OL - OM : épisode 2", link: "https://exemple.test/a?x=1&y=2" }), JSON.stringify(plain));
check("flux : CDATA décodé, article sans lien écarté", cdata.title === "L'OM <script> & co" && others.length === 0, JSON.stringify(cdata));
check("flux : une balise décodée s'affiche comme du texte", renderToStaticMarkup(createElement("p", null, cdata.title)) === "<p>L&#x27;OM &lt;script&gt; &amp; co</p>");

// Une liste d'absents vide veut dire « on ne sait pas » : rien pour le lecteur, la saisie pour le staff.
const absences = (isEditable: boolean) =>
  renderToStaticMarkup(createElement(UnavailablePlayersSection, { teamName: "Marseille", isEditable, onAddClick: () => {} }));
check("absents inconnus : rien n'est affirmé au lecteur", absences(false) === "");
check("absents inconnus : le staff peut toujours déclarer", absences(true).includes("+ Déclarer"));

console.log(failures === 0 ? "\nTout est conforme." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
