/**
 * Contrôles des retraits de points décidés par la DNCG ou la LFP. Usage : `bun run standings:check-adjustments`.
 * Classements figés, dates passées en argument. Aucune base, aucun réseau.
 */
import { applyPointAdjustments, LIGUE1_POINT_ADJUSTMENTS, pointAdjustmentsAt, type PointAdjustment } from "@om/db/point-adjustments";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const row = (rank: number, clubName: string, won: number, drawn: number, diff: number, points = 3 * won + drawn) => ({
  rank, clubName, won, drawn, goalsFor: 20 + diff, goalsAgainst: 20, points,
});
const show = (rows: { rank: number; clubName: string; points: number }[]) => rows.map((r) => `${r.rank}. ${r.clubName} ${r.points}`).join(", ");

// Haut du classement après la 14e journée de 2026-2027 ; bilans de victoires et nuls choisis pour donner ces points.
const j14 = [row(1, "Paris-SG", 11, 2, 19), row(2, "Marseille", 9, 0, 11), row(3, "Paris FC", 7, 3, 8), row(4, "Lyon", 7, 2, 5), row(5, "Monaco", 7, 2, 3)];
const inForce = pointAdjustmentsAt(2026, new Date("2026-12-26"));

const official = applyPointAdjustments(j14, inForce);
check("l'OM a 26 points et reste 2e", show(official) === "1. Paris-SG 35, 2. Marseille 26, 3. Paris FC 24, 4. Lyon 23, 5. Monaco 23", show(official));
check("appliquer deux fois ne retire pas deux points", show(applyPointAdjustments(official, inForce)) === show(official));
check("source déjà à jour : rien n'est retiré en plus", applyPointAdjustments([row(1, "Marseille", 9, 0, 11, 26)], inForce)[0].points === 26);
check("la veille de la décision : aucun retrait", pointAdjustmentsAt(2026, new Date("2026-12-16T20:00Z")).length === 0);
check("la saison suivante : aucun retrait", pointAdjustmentsAt(2027, new Date("2027-12-01")).length === 0);

const minus = (club: string, points: number): PointAdjustment => ({ ...LIGUE1_POINT_ADJUSTMENTS[0], club, points });
const overtaken = applyPointAdjustments(j14, [minus("Marseille", -4)]);
check("un club dépassé change de rang", show(overtaken) === "1. Paris-SG 35, 2. Paris FC 24, 3. Marseille 23, 4. Lyon 23, 5. Monaco 23", show(overtaken));
const tied = applyPointAdjustments([row(1, "Lille", 5, 0, 3), row(2, "Nice", 5, 0, 3), row(3, "Brest", 4, 0, 0)], [minus("Brest", -1)]);
check("égalité parfaite ailleurs : l'ordre de la source est gardé", show(tied) === "1. Lille 15, 2. Nice 15, 3. Brest 11");
check("chaque décision a une source et une date", LIGUE1_POINT_ADJUSTMENTS.every((a) => a.sourceUrl.startsWith("https://") && !Number.isNaN(Date.parse(a.effectiveOn))));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
