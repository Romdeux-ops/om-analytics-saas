/**
 * Contrôles du calendrier : découpage de la liste autour d'aujourd'hui et fichier iCalendar des abonnés.
 * Données figées, horloge passée en argument. Usage : `bun run scripts/check-calendar.ts` depuis `frontend/`.
 */
import { buildOmCalendar, escapeText, foldLine, publishableFixtures, type IdentifiedFixture } from "@/src/lib/calendar/ics";
import { splitFixtures, UPCOMING_SIZE } from "@/src/lib/calendar/sections";
import type { CalendarFixture } from "@/src/lib/types/fixture";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail ? ` — ${detail}` : ""}`);
}

const fixture = (id: number, date: string, extra: Partial<CalendarFixture> = {}): IdentifiedFixture => ({
  competition: "ligue1", matchday: id, homeTeam: "Marseille", awayTeam: "Nice", date, timeTbd: false, played: false,
  ...extra, externalId: `football-data:${id}`,
});
const result = { played: true, homeScore: 2, awayScore: 1 };
const ids = (list: readonly CalendarFixture[]) => list.map((f) => f.matchday).join();

// ------------------------------------------------------------------ découpage de la liste
const day = (n: number) => new Date(Date.UTC(2026, 8, n, 19)).toISOString();
const season = Array.from({ length: 12 }, (_, i) => fixture(i + 1, day(i + 1), i < 4 ? result : {}));
const middle = splitFixtures(season);
check("en cours de saison : passé, dernier résultat, 5 prochains, suite",
  [ids(middle.earlier), middle.lastResult?.matchday, ids(middle.upcoming), ids(middle.later)].join("|") === "1,2,3|4|5,6,7,8,9|10,11,12");
const start = splitFixtures(season.map((f) => ({ ...f, played: false })));
check("avant la première journée : ni résultat ni passé", start.lastResult === null && start.earlier.length === 0 && start.upcoming.length === UPCOMING_SIZE);
const end = splitFixtures(season.map((f) => ({ ...f, ...result })));
check("saison finie : dernier résultat visible, rien à venir", end.lastResult?.matchday === 12 && end.earlier.length === 11 && end.upcoming.length + end.later.length === 0);
const withPostponed = splitFixtures(season.map((f) => (f.matchday === 2 || f.matchday === 6 ? { ...f, played: false, postponed: true } : f)));
check("reportés : à part, sans prendre la place d'un prochain match", ids(withPostponed.postponed) === "2,6" && ids(withPostponed.upcoming) === "5,7,8,9,10");
check("reporté puis joué : c'est un résultat", splitFixtures([fixture(1, day(1), { ...result, postponed: true })]).lastResult?.matchday === 1);
const europa = [fixture(1, day(1), { competition: "europa" }), fixture(2, day(9), { competition: "europa" }), fixture(3, day(1))];
const frozen = splitFixtures(europa, Date.parse(day(5)));
check("Europa League passée sans résultat : à part ; un match de Ligue 1 en attente reste à venir", ids(frozen.missing) === "1" && ids(frozen.upcoming) === "2,3");
check("aucun match perdu ni répété", [middle, start, end, withPostponed].every((s) =>
  [...s.earlier, ...(s.lastResult ? [s.lastResult] : []), ...s.upcoming, ...s.postponed, ...s.later].map((f) => f.matchday).sort((a, b) => a - b).join() === ids(season)));

// ------------------------------------------------------------------ fichier iCalendar
const NOW = new Date("2026-12-14T10:00:00Z");
const feed = (list: IdentifiedFixture[], generatedAt = NOW) =>
  buildOmCalendar(list, { generatedAt, urlOf: (f) => `https://exemple.test/simulation/${f.matchday}` });
/** Relit le fichier comme un agenda : lignes dépliées, puis propriétés de chaque événement. */
const parse = (ics: string) =>
  ics.replaceAll("\r\n ", "").split("BEGIN:VEVENT\r\n").slice(1).map((block) =>
    new Map(block.split("END:VEVENT")[0].trimEnd().split("\r\n").map((line): [string, string] => {
      const colon = line.indexOf(":");
      return [line.slice(0, colon), line.slice(colon + 1)];
    })));
const event = (date: string, extra: Partial<CalendarFixture> = {}) => parse(feed([fixture(7, date, extra)]))[0];

const winter = event("2026-12-13T20:45:00+01:00");
check("horaire confirmé en hiver : 20 h 45 à Paris, 19 h 45 UTC", winter.get("DTSTART") === "20261213T194500Z" && winter.get("DTEND") === "20261213T214500Z", winter.get("DTSTART"));
check("horaire confirmé en été : 20 h 45 à Paris, 18 h 45 UTC", event("2026-08-21T20:45:00+02:00").get("DTSTART") === "20260821T184500Z");
check("jours de changement d'heure : l'instant est conservé",
  event("2026-10-25T17:15:00+01:00").get("DTSTART") === "20261025T161500Z" && event("2027-03-28T15:00:00+02:00").get("DTSTART") === "20270328T130000Z");

// football-data.org renvoie minuit UTC quand l'horaire n'est pas fixé, soit 1 h ou 2 h à Paris.
const tbd = event("2027-02-13T01:00:00+01:00", { timeTbd: true });
check("horaire non confirmé : journée entière, aucune heure", tbd.get("DTSTART;VALUE=DATE") === "20270213" && tbd.get("DTEND;VALUE=DATE") === "20270214" && !tbd.has("DTSTART") && !tbd.has("DTEND"));
check("horaire non confirmé : signalé, provisoire, sans bloquer l'agenda", tbd.get("SUMMARY") === "OM – Nice (horaire à confirmer)" && tbd.get("STATUS") === "TENTATIVE" && tbd.get("TRANSP") === "TRANSPARENT");
check("journée entière : le jour est celui de Paris, même écrit en UTC", event("2027-04-02T22:30:00Z", { timeTbd: true }).get("DTSTART;VALUE=DATE") === "20270403");
check("journée entière : le lendemain passe le mois, l'année et l'heure d'été",
  event("2027-01-31T12:00:00+01:00", { timeTbd: true }).get("DTEND;VALUE=DATE") === "20270201" &&
  event("2026-12-31T12:00:00+01:00", { timeTbd: true }).get("DTEND;VALUE=DATE") === "20270101" &&
  event("2027-03-28T12:00:00+02:00", { timeTbd: true }).get("DTEND;VALUE=DATE") === "20270329");

const postponed = event("2026-12-13T20:45:00+01:00", { postponed: true });
check("reporté : annulé à l'ancienne date, sans heure ni nouvelle date inventée",
  postponed.get("STATUS") === "CANCELLED" && postponed.get("SUMMARY") === "Reporté : OM – Nice" && postponed.get("DTSTART;VALUE=DATE") === "20261213" && !postponed.has("DTSTART"));
const rescheduled = event("2027-01-20T21:00:00+01:00");
check("nouvelle date : même identifiant, événement confirmé", rescheduled.get("UID") === postponed.get("UID") && rescheduled.get("STATUS") === "CONFIRMED" && rescheduled.get("DTSTART") === "20270120T200000Z");
check("identifiant : stable d'une génération à l'autre, unique par match",
  parse(feed([fixture(7, day(1))], new Date("2027-01-01T00:00:00Z")))[0].get("UID") === winter.get("UID") && winter.get("UID") === "football-data-7@om-analytics" &&
  new Set(parse(feed(season)).map((e) => e.get("UID"))).size === season.length);

const played = event("2026-12-13T20:45:00+01:00", { ...result, homeTeam: "Lyon", awayTeam: "Marseille" });
check("match joué : score en description, pas dans le titre", played.get("SUMMARY") === "Lyon – OM" && played.get("DESCRIPTION")!.includes("Score : 2–1"));
check("lien vers la page du match", winter.get("URL") === "https://exemple.test/simulation/7" && winter.get("DESCRIPTION")!.endsWith("Ton prono :\\nhttps://exemple.test/simulation/7"));
check("lieu : Vélodrome à domicile, stade annoncé, rien d'inventé à l'extérieur",
  winter.get("LOCATION") === "Orange Vélodrome\\, Marseille" && !played.has("LOCATION") &&
  event(day(1), { homeTeam: "Castanet", awayTeam: "Marseille", venue: { name: "Stade Ernest-Wallon", city: "Toulouse" } }).get("LOCATION") === "Stade Ernest-Wallon\\, Toulouse");

check("données de secours sans identifiant : rien n'est publié",
  publishableFixtures([fixture(1, day(1)), { ...fixture(2, day(2)), externalId: undefined }]) === null && publishableFixtures([]) === null && publishableFixtures(season)?.length === 12);
let refused = false;
try { feed([fixture(1, "pas une date")]); } catch { refused = true; }
check("date illisible : pas de fichier", refused);

// ------------------------------------------------------------------ norme iCalendar
check("échappement : antislash, point-virgule, virgule, retours à la ligne", escapeText("a\\b;c,d\r\ne\nf\u0007") === "a\\\\b\\;c\\,d\\ne\\nf ");
const long = `SUMMARY:${"Beşiktaş – Málaga ⚽ ".repeat(12)}`;
const folded = foldLine(long);
check("lignes longues : 75 octets au plus, texte intact", folded.split("\r\n").every((l) => Buffer.byteLength(l) <= 75 && !l.includes("\ufffd")) && folded.replaceAll("\r\n ", "") === long);
check("ligne de 75 octets : pas coupée, 76 : coupée", foldLine("a".repeat(75)) === "a".repeat(75) && foldLine("a".repeat(76)).includes("\r\n "));
const full = feed([...season, fixture(20, day(20), { homeTeam: "Beşiktaş", awayTeam: "Marseille", competition: "europa", venue: { name: "Un stade au nom vraiment très long, pour dépasser la limite de la norme", city: "İstanbul" } })]);
check("fichier : CRLF partout, aucune ligne trop longue", !/[^\r]\n|\r[^\n]/.test(full) && full.endsWith("END:VCALENDAR\r\n") && full.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
check("fichier : en-tête obligatoire, un DTSTAMP et un UID par match", full.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:") && parse(full).length === 13 && parse(full).every((e) => e.get("DTSTAMP") === "20261214T100000Z" && e.has("UID")));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
