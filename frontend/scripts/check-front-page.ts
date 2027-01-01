/**
 * Contrôles de la rubrique d'actualité de la Une : choix des actus, actus écrites par le site, vignettes, sources.
 * Données figées, horloge passée en argument. Usage : `bun run scripts/check-front-page.ts` depuis `frontend/`.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NewsSection } from "@/src/components/home/NewsFeed";
import { SourceCredits } from "@/src/components/layout/SourceCredits";
import { ART_VARIANTS, composeFrontPage, pickArtVariants } from "@/src/lib/home/front-page";
import { buildOwnNews, type OwnNewsData } from "@/src/lib/home/own-news";
import type { ModelPick } from "@/src/lib/predictions/types";
import type { CalendarFixture } from "@/src/lib/types/fixture";
import type { NewsCategory, NewsItem, PressNews } from "@/src/lib/types/news";
import { describeEuropeRace } from "@/src/lib/ui/europe-race";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Dernier match joué de la saison d'exemple ; les autres sont espacés d'une semaine. */
const LAST = Date.UTC(2026, 11, 20, 14);

/** « D 2-1 Lyon » : l'OM à domicile, l'OM en premier dans le score. */
function played(results: readonly string[], competition: CalendarFixture["competition"] = "ligue1"): CalendarFixture[] {
  return results.map((text, i) => {
    const [venue, score, ...name] = text.split(" ");
    const [om, opp] = score.split("-").map(Number);
    const home = venue === "D";
    const opponent = name.join(" ");
    return {
      competition, externalId: `t:${i}`, matchday: i + 1, timeTbd: false, played: true,
      homeTeam: home ? "Marseille" : opponent, awayTeam: home ? opponent : "Marseille",
      homeScore: home ? om : opp, awayScore: home ? opp : om,
      date: new Date(LAST - (results.length - 1 - i) * 7 * DAY).toISOString(),
    };
  });
}
const upcoming = (time: number, extra: Partial<CalendarFixture> = {}): CalendarFixture => ({
  competition: "ligue1", externalId: "t:next", matchday: 15, homeTeam: "Brest", awayTeam: "Marseille",
  date: new Date(time).toISOString(), timeTbd: false, played: false, ...extra,
});
const pick = (outcome: ModelPick["outcome"], probability = 0.42): ModelPick => ({ status: "pick", outcome, probability, score: { home: 1, away: 0 }, writtenAt: "" });
const data = (extra: Partial<OwnNewsData>): OwnNewsData => ({ fixtures: [], standings: {}, race: null, matches: {}, ...extra });
const titles = (items: readonly NewsItem[]) => items.map((i) => i.title).join(" | ");
const own = (extra: Partial<OwnNewsData>, now: number) => buildOwnNews(data(extra), now);
const find = (set: ReturnType<typeof own>, id: string) => set.others.find((i) => i.id === id);

// ------------------------------------------------------------------ actu du moment
const SEASON = ["D 1-0 Lens", "E 0-2 Monaco", "D 2-3 Le Mans", "E 2-0 Auxerre", "D 1-0 Nice", "E 1-1 Lille", "E 2-1 Lyon"];
const season = played(SEASON);
const next = upcoming(LAST + 13 * DAY);
const matches = { "t:6": { id: 14, pick: pick("home") }, "t:next": { id: 15, pick: null } };

const afterMatch = own({ fixtures: [...season, next], matches }, LAST + DAY);
check("lendemain de match : le résultat ouvre et mène à la page du match", afterMatch.lead?.title === "Victoire 2-1 sur la pelouse de Lyon" && afterMatch.lead.url === "/simulation/14", afterMatch.lead?.title);
check("résultat sans page connue : calendrier", own({ fixtures: season }, LAST + DAY).lead?.url === "/calendrier");
const winterBreak = own({ fixtures: [...season, next], matches }, LAST + 8 * DAY + 3 * HOUR);
check("trêve : résultat de plus d'une semaine et match lointain, rien en tête", winterBreak.lead === null && winterBreak.others.length > 0, titles(winterBreak.others));
const eve = own({ fixtures: [...season, next], matches }, LAST + 12 * DAY);
check("veille de match : l'avant-match ouvre, avec le bon jour", eve.lead?.title === "L'OM se déplace chez Brest demain à 15h00" && eve.lead.url === "/simulation/15", eve.lead?.title);
check("le jour même", own({ fixtures: [next] }, LAST + 13 * DAY - 3 * HOUR).lead?.title.includes("aujourd'hui") === true);
check("horaire non fixé : aucune heure inventée", own({ fixtures: [{ ...next, timeTbd: true }] }, LAST + 12 * DAY).lead?.title.endsWith("(horaire à confirmer)") === true);
check("match reporté : pas annoncé", own({ fixtures: [{ ...next, postponed: true }] }, LAST + 12 * DAY).lead === null);
const midweek = own({ fixtures: [...season, upcoming(LAST + 3 * DAY)] }, LAST + DAY);
check("deux matchs rapprochés : l'avant-match ouvre, le résultat suit", midweek.lead?.id.startsWith("own-preview") === true && midweek.others[0]?.id.startsWith("own-result") === true);
check("jamais datée dans le futur", [afterMatch, eve, midweek].every((set, i) => [set.lead!, ...set.others].every((n) => Date.parse(n.publishedAt) <= LAST + [1, 12, 1][i] * DAY)));

// ------------------------------------------------------------------ actus de fond
const now = LAST + DAY;
const streak = (results: string[], competition?: CalendarFixture["competition"]) => find(own({ fixtures: played(results, competition) }, now), "own-streak");
check("série sans défaite", streak(SEASON)?.title === "L'OM reste sur 4 matchs sans défaite" && streak(SEASON)?.excerpt.endsWith("3 victoires et 1 nul.") === true, streak(SEASON)?.excerpt);
check("victoires de suite", streak(["D 0-1 A", "D 1-0 B", "E 1-0 C", "D 1-0 E"])?.title === "L'OM reste sur 3 victoires de suite");
check("série sans victoire", streak(["D 1-0 A", "D 1-1 B", "E 0-1 C", "D 0-1 E"])?.title === "L'OM n'a pas gagné lors de ses 3 derniers matchs");
check("deux victoires : pas une série", streak(["D 0-1 A", "D 1-0 B", "E 1-0 C"]) === undefined);
check("nul en Coupe, tirs au but inconnus : la série ne passe pas dessus", streak(["D 1-0 A", "D 1-0 B", "D 1-1 C", "D 1-0 E"], "coupe") === undefined);

const projection = (probabilities: Record<string, number>) => describeEuropeRace({ matchday: 14, places: 3, probabilities }, null);
const raceTitle = (probabilities: Record<string, number>) => find(own({ fixtures: season, race: projection(probabilities) }, now), "own-race");
const ahead = raceTitle({ "Paris-SG": 0.99, Marseille: 0.64, "Paris FC": 0.32, Lyon: 0.21, Lille: 0.13 });
check("course à l'Europe : le club juste derrière l'OM, avec sa chance", ahead?.title === "Course à l'Europe : Paris FC, premier poursuivant de l'OM" && ahead.excerpt.includes("32 %"), ahead?.excerpt);
check("ne répète pas la chance de l'OM, déjà à côté du classement", ahead?.excerpt.includes("64") === false);
check("OM hors des places : le club à dépasser", raceTitle({ "Paris-SG": 0.9, Lens: 0.7, Lille: 0.6, Marseille: 0.3 })?.title === "Course à l'Europe : Lille, le club à dépasser pour l'OM");
check("place acquise ou perdue : plus de course", raceTitle({ "Paris-SG": 1, Marseille: 1, Lens: 0.5, Lyon: 0.5 }) === undefined && raceTitle({ "Paris-SG": 1, Lens: 1, Lyon: 1, Marseille: 0 }) === undefined);

const model = (outcomes: Record<number, ModelPick["outcome"]>, at = now) =>
  find(own({ fixtures: season, matches: Object.fromEntries(Object.entries(outcomes).map(([i, o]) => [`t:${i}`, { id: 100 + Number(i), pick: pick(o) }])) }, at), "own-model");
check("modèle, un seul match jugé : ce match-là", model({ 6: "home" })?.title === "Notre modèle s'est trompé sur OL–OM" && model({ 6: "home" })!.excerpt.includes("une victoire de Lyon (42 %)"), model({ 6: "home" })?.excerpt);
check("modèle, trois matchs jugés : le bilan", model({ 4: "home", 5: "home", 6: "away" })?.title === "Matchs de l'OM : notre modèle a vu juste 2 fois sur 3", model({ 4: "home", 5: "home", 6: "away" })?.title);
check("modèle : aucun match jugé, aucune actu", model({}) === undefined);

const venue = find(own({ fixtures: season }, now), "own-venue");
check("bilan domicile / extérieur", venue?.title === "En Ligue 1, l'OM réussit mieux à domicile qu'à l'extérieur", `${venue?.title} — ${venue?.excerpt}`);
check("bilans égaux ou trop courts : rien", find(own({ fixtures: played(SEASON.slice(0, 4)) }, now), "own-venue") === undefined && find(own({ fixtures: played(["D 1-0 A", "E 1-0 B", "D 1-0 C", "E 1-0 E", "D 0-1 F", "E 0-1 G"]) }, now), "own-venue") === undefined);

const pending = own({ fixtures: [...season, upcoming(LAST + 10 * DAY)], race: projection({ Marseille: 0.6, Lens: 0.5, Lyon: 0.4, Lille: 0.3 }), matches }, LAST + 10 * DAY + 3 * HOUR);
check("match terminé, résultat pas encore reçu : rien qu'il pourrait démentir", pending.lead === null && pending.others.length === 0);
const seasonStart = own({ fixtures: [upcoming(LAST + 20 * DAY)] }, LAST);
check("avant le premier match : aucune actu", seasonStart.lead === null && seasonStart.others.length === 0);
const firstDay = own({ fixtures: played(["D 4-0 Strasbourg"]) }, now);
check("après la première journée : le résultat seul", firstDay.lead?.title === "Victoire 4-0 face à Strasbourg" && firstDay.others.length === 0);
const summer = own({ fixtures: season, race: projection({ Marseille: 0.6, Lens: 0.5, Lyon: 0.4, Lille: 0.3 }), matches }, LAST + 40 * DAY);
check("intersaison : plus aucune actu", summer.lead === null && summer.others.length === 0);

// ------------------------------------------------------------------ composition
const press = (count: number, ageDays = 0, category: NewsCategory = "club"): PressNews[] =>
  Array.from({ length: count }, (_, i) => ({
    kind: "press", id: `p${ageDays}-${i}`, title: `Article ${ageDays}-${i}`, category, url: `https://exemple.test/${i}`, source: "La Provence",
    publishedAt: new Date(now - ageDays * DAY - i * HOUR).toISOString(),
  }));
const kinds = (items: readonly NewsItem[]) => items.map((i) => (i.kind === "own" ? "s" : i.id.startsWith("p10") ? "v" : "p")).join("");
check("beaucoup d'articles : l'actu du moment puis la presse", kinds(composeFrontPage(press(9), afterMatch, now)) === "spppp");
check("beaucoup d'articles, rien en tête : la presse seule", kinds(composeFrontPage(press(9), winterBreak, now)) === "ppppp");
check("un seul article : nos actus complètent", kinds(composeFrontPage(press(1), winterBreak, now)).startsWith("ps"));
check("aucun article ou flux en panne : nos actus seules", /^s+$/.test(kinds(composeFrontPage([], afterMatch, now))));
check("la presse ancienne passe après nos actus", kinds(composeFrontPage(press(6, 10), { lead: null, others: afterMatch.others.slice(0, 1) }, now)) === "svvvv");
check("un article de plus de trois semaines ne paraît plus", composeFrontPage(press(3, 22), { lead: null, others: [] }, now).length === 0);
check("rien à dire : rubrique vide", composeFrontPage([], seasonStart, now).length === 0);
const page = composeFrontPage(press(1), afterMatch, now);
check("aucune actu en double", new Set(page.map((i) => i.id)).size === page.length);
check("nos actus sont signées et mènent à une page du site", page.filter((i) => i.kind === "own").every((i) => i.source === "OM Analytics" && i.url.startsWith("/")));

// ------------------------------------------------------------------ vignettes
const same = press(5, 0, "match");
const variants = pickArtVariants(same);
check("cinq articles de la même catégorie : cinq vignettes différentes", new Set(variants.values()).size === 5 && [...variants.values()].every((v) => v >= 0 && v < ART_VARIANTS));
const grown = pickArtVariants([{ ...same[0], id: "nouveau", publishedAt: new Date(now + HOUR).toISOString() }, ...same]);
check("un nouvel article ne change pas les vignettes déjà vues", same.every((i) => grown.get(i.id) === variants.get(i.id)));
check("même article, même vignette, quel que soit l'ordre", same.every((i) => pickArtVariants([...same].reverse()).get(i.id) === variants.get(i.id)));

// ------------------------------------------------------------------ rendu
const render = (news: readonly NewsItem[]) => renderToStaticMarkup(createElement(NewsSection, { news }));
const pages = [1, 2, 3, 4, 5].map((n) => render([...page.filter((i) => i.kind === "own"), ...press(5)].slice(0, n)));
check("de une à cinq actus : chacune a son lien et son illustration", pages.every((html, i) => html.split("<article").length - 1 === i + 1 && html.split('<div aria-hidden="true"').length - 1 === i + 1));
check("aucune image chargée", pages.every((html) => !/<img|url\(|background-image/.test(html)));
check("sans actu, la rubrique disparaît", render([]) === "");
check("sans article de presse, le titre ne parle pas de ce qu'on dit", !render(page.filter((i) => i.kind === "own")).includes("dit de l"));

const credits = renderToStaticMarkup(createElement(SourceCredits));
check("mention exigée par football-data.org, mot pour mot", credits.includes(">Football data provided by the Football-Data.org API<") && !/uppercase|class="[^"]*label/.test(credits));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
