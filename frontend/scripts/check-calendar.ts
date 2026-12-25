/**
 * Contrôles du calendrier : découpage de la liste autour d'aujourd'hui.
 * Données figées. Usage : `bun run scripts/check-calendar.ts` depuis `frontend/`.
 */
import { splitFixtures, UPCOMING_SIZE } from "@/src/lib/calendar/sections";
import type { CalendarFixture } from "@/src/lib/types/fixture";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail ? ` — ${detail}` : ""}`);
}

const fixture = (id: number, date: string, extra: Partial<CalendarFixture> = {}): CalendarFixture => ({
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
check("aucun match perdu ni répété", [middle, start, end, withPostponed].every((s) =>
  [...s.earlier, ...(s.lastResult ? [s.lastResult] : []), ...s.upcoming, ...s.postponed, ...s.later].map((f) => f.matchday).sort((a, b) => a - b).join() === ids(season)));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
