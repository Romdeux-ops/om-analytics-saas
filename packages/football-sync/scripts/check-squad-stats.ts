/**
 * Contrôles de l'association effectif en base ↔ effectif ESPN.
 * Usage : `bun scripts/check-squad-stats.ts` depuis `packages/football-sync/`.
 */
import type { RosterPlayer } from "../src/espn-roster";
import { matchRoster } from "../src/sync-players";

let failures = 0;
function check(label: string, ok: boolean) {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}`);
}

const espn = (displayName: string) => ({ displayName }) as RosterPlayer;
const match = (squad: string[], roster: string[]) =>
  Object.fromEntries(
    [...matchRoster(squad.map((name) => ({ name })), roster.map(espn))].map(([p, r]) => [p.name, r.displayName]),
  );

check("accents et majuscules ignorés", match(["Igor Paixão"], ["igor paixao"])["Igor Paixão"] === "igor paixao");
check("nom court côté ESPN", match(["Emerson Palmieri"], ["Emerson"])["Emerson Palmieri"] === "Emerson");
check(
  "nom complet côté ESPN",
  match(["Antoine Valero"], ["Antoine Dominique Henri Valero"])["Antoine Valero"] === "Antoine Dominique Henri Valero",
);
check("prénom commun : pas de confusion", Object.keys(match(["Amine Gouiri"], ["Amine Harit"])).length === 0);
check("nom ambigu ignoré", Object.keys(match(["Emerson"], ["Emerson Palmieri", "Emerson Royal"])).length === 0);
const exact = match(["Emerson", "Emerson Palmieri"], ["Emerson", "Emerson Palmieri"]);
check("le nom identique prime", exact["Emerson"] === "Emerson" && exact["Emerson Palmieri"] === "Emerson Palmieri");

console.log(failures === 0 ? "\nTout est conforme." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
