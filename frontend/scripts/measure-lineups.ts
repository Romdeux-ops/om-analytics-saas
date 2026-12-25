/**
 * Combien de titulaires le onze probable retrouve-t-il ? Rejoue les matchs déjà joués de Ligue 1 :
 * pour chacun, compare le onze aligné au précédent onze de l'équipe, puis aux onze plus titularisés.
 * Blessures et départs, que la source ne date pas, sont laissés de côté.
 * Usage : `bun scripts/measure-lineups.ts` depuis `frontend/` (lit ESPN, environ une minute).
 */
import { parseMatchSheet, type EspnSheetSide, type SheetSide } from "@om/db/match-sheet";
import { currentSeasonYear } from "@om/db/season";
import { fetchEspn } from "@/src/lib/data/match-sheets";
import { parseEvent, seasonMonths } from "@/src/lib/data/season-matches";
import { lineupFromLastMatch } from "@/src/lib/lineup/match-sheet";
import type { SeasonMatch } from "@/src/lib/preview/season-stats";

const LEAGUE = "fra.1";
/** Les premières journées n'ont pas assez d'historique pour comparer les deux méthodes. */
const MIN_HISTORY = 4;
const BATCH = 8;

const matches: SeasonMatch[] = [];
for (const month of seasonMonths(currentSeasonYear(), new Date())) {
  const { events = [] } = await fetchEspn<{ events?: Parameters<typeof parseEvent>[0][] }>(LEAGUE, `scoreboard?dates=${month}&limit=300`);
  matches.push(...events.flatMap((e) => parseEvent(e) ?? []));
}
matches.sort((a, b) => a.date.localeCompare(b.date));

const history = new Map<string, SheetSide[]>();
let missing = 0;
for (let i = 0; i < matches.length; i += BATCH) {
  const batch = matches.slice(i, i + BATCH);
  const sheets = await Promise.all(
    batch.map(async (m) => parseMatchSheet((await fetchEspn<{ rosters?: EspnSheetSide[] }>(LEAGUE, `summary?event=${m.id}`)).rosters)),
  );
  sheets.forEach((sheet, k) => {
    if (!sheet) return void (missing += 1);
    for (const side of ["home", "away"] as const) history.set(batch[k][side], [...(history.get(batch[k][side]) ?? []), sheet[side]]);
  });
}

function mostStarted(past: SheetSide[]): string[] {
  const starts = new Map<string, number>();
  for (const { starters } of past) for (const { id } of starters) starts.set(id, (starts.get(id) ?? 0) + 1);
  return [...starts].sort((a, b) => b[1] - a[1]).slice(0, 11).map(([id]) => id);
}

const METHODS: Record<string, (past: SheetSide[]) => string[]> = {
  "dernier onze (site)": (past) => lineupFromLastMatch(past[past.length - 1], []).starters.map((s) => s.player.id),
  "les plus titularisés": mostStarted,
};

console.log(`${matches.length} matchs, ${missing} sans feuille.`);
for (const [label, guess] of Object.entries(METHODS)) {
  const score = (teams: [string, SheetSide[]][]) => {
    const hits = teams.flatMap(([, sides]) =>
      sides.slice(MIN_HISTORY).map((actual, i) => {
        const guessed = new Set(guess(sides.slice(0, i + MIN_HISTORY)));
        return actual.starters.filter((p) => guessed.has(p.id)).length;
      }),
    );
    return `${(hits.reduce((a, b) => a + b, 0) / hits.length).toFixed(2)}/11 (${hits.length} onze)`;
  };
  const all = [...history];
  console.log(`${label.padEnd(22)} Ligue 1 ${score(all)} · OM ${score(all.filter(([team]) => team === "Marseille"))}`);
}
