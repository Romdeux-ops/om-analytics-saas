/** Contrôles de l'heure de synchro affichée et des fenêtres de prono. Usage : `bun run scripts/check-freshness.ts`. */
import { hasKickedOff, ratingWindow } from "@/src/lib/predictions/window";
import { joinLabels, stageLabel } from "@/src/lib/ui/fixture";
import { describeFreshness, describeFrozen } from "@/src/lib/ui/freshness";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}
const plain = (s: string) => s.replace(/\s/g, " ");

const now = new Date("2026-12-14T23:10:00+01:00");
const text = (...synced: (string | null)[]) => plain(describeFreshness(synced, now).text);

check("synchro du jour", text("2026-12-14T21:58:00Z") === "Données à jour à 22 h 58", text("2026-12-14T21:58:00Z"));
check("synchro de la veille, moins de 12 h", plain(describeFreshness(["2026-12-14T22:30:00Z"], new Date("2026-12-15T07:00:00+01:00")).text) === "Données à jour le 14 décembre à 23 h 30");
check("plus de 12 h : avertissement", describeFreshness(["2026-12-13T21:58:00Z"], now).state === "stale" && text("2026-12-13T21:58:00Z") === "Pas de mise à jour depuis le 13 décembre à 22 h 58", text("2026-12-13T21:58:00Z"));
check("plusieurs compétitions : la plus ancienne compte", describeFreshness(["2026-12-14T21:58:00Z", "2026-12-12T10:00:00Z"], now).state === "stale");
check("compétition jamais synchronisée : données de secours", describeFreshness(["2026-12-14T21:58:00Z", null], now).state === "fallback");

check("compétition arrêtée : dite telle quelle, avec sa date", describeFrozen("Europa League", "2026-12-25T09:00:00Z") === "Europa League : plus de mise à jour automatique depuis le 25 décembre 2026" && describeFrozen("Coupe", null).includes("données de secours"));

const started = { date: new Date(Date.now() - 3 * 3_600_000), postponed: false };
check("match commencé : pronos clos, notes ouvertes", hasKickedOff(started) && ratingWindow(started) === "open");
check("match reporté : pronos ouverts, notes fermées", !hasKickedOff({ ...started, postponed: true }) && ratingWindow({ ...started, postponed: true }) === "upcoming");

check("journée, tour, Coupe sans tour connu", [
  stageLabel({ competition: "ligue1", matchday: 15 }),
  stageLabel({ competition: "ligue1", matchday: 15 }, "long"),
  stageLabel({ competition: "coupe", matchday: 1, round: "32es de finale" }),
  stageLabel({ competition: "coupe", matchday: 1 }),
].join("|") === "J15|Journée 15|32es de finale|");
check("surtitre sans partie vide", joinLabels("Coupe de France", "", "Extérieur") === "Coupe de France · Extérieur");

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
