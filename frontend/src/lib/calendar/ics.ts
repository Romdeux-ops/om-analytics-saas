/**
 * Le calendrier de l'OM au format iCalendar (RFC 5545). Code pur, horloge en argument.
 *
 * Un agenda abonné recopie ce fichier chez tout le monde : chaque événement garde le même identifiant quand sa date
 * change, et une heure n'apparaît que si la source l'a confirmée.
 */
import { getCompetition } from "@/src/lib/data/competitions";
import type { CalendarFixture } from "@/src/lib/types/fixture";
import { joinLabels, stageLabel } from "@/src/lib/ui/fixture";
import { isOmTeam } from "@/src/lib/ui/teams";

const PARIS_TZ = "Europe/Paris";
const DAY_MS = 24 * 3_600_000;
/** Créneau réservé dans l'agenda : la source ne donne pas d'heure de fin. */
const MATCH_SLOT_MS = 2 * 3_600_000;
/** Longueur maximale d'une ligne, en octets et sans le CRLF. */
const MAX_LINE_BYTES = 75;

export type IdentifiedFixture = CalendarFixture & { externalId: string };

/**
 * Les matchs à publier, ou null si un seul n'a pas d'identifiant : ce sont alors les données de secours, peut-être
 * périmées, et les abonnés recevraient des doublons.
 */
export function publishableFixtures(fixtures: readonly CalendarFixture[]): IdentifiedFixture[] | null {
  const identified = fixtures.filter((f): f is IdentifiedFixture => Boolean(f.externalId));
  return identified.length > 0 && identified.length === fixtures.length ? identified : null;
}

export interface CalendarFeedOptions {
  /** Page où pronostiquer ou retrouver ce match, en adresse complète. */
  urlOf: (fixture: IdentifiedFixture) => string;
  generatedAt: Date;
}

export function buildOmCalendar(fixtures: readonly IdentifiedFixture[], options: CalendarFeedOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OM Analytics//Calendrier OM//FR",
    "CALSCALE:GREGORIAN",
    // NAME et REFRESH-INTERVAL viennent de la RFC 7986 ; les X- sont leurs équivalents plus anciens.
    "NAME:Matchs de l'OM",
    "X-WR-CALNAME:Matchs de l'OM",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...fixtures.flatMap((fixture) => eventLines(fixture, options)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${foldLine(line)}\r\n`).join("");
}

function eventLines(fixture: IdentifiedFixture, { urlOf, generatedAt }: CalendarFeedOptions): string[] {
  const postponed = fixture.postponed === true && !fixture.played;
  const url = urlOf(fixture);
  const place = placeOf(fixture);
  return [
    "BEGIN:VEVENT",
    // Le suffixe n'est pas une adresse : il ne doit jamais changer, même si le site change de domaine.
    `UID:${fixture.externalId.replace(/[^\w.-]/g, "-")}@om-analytics`,
    `DTSTAMP:${utcStamp(generatedAt)}`,
    ...dateLines(fixture, postponed),
    `SUMMARY:${escapeText(titleOf(fixture, postponed))}`,
    `DESCRIPTION:${escapeText([...detailsOf(fixture, postponed), url].join("\n"))}`,
    ...(place ? [`LOCATION:${escapeText(place)}`] : []),
    `URL:${url}`,
    `STATUS:${postponed ? "CANCELLED" : fixture.timeTbd && !fixture.played ? "TENTATIVE" : "CONFIRMED"}`,
    "END:VEVENT",
  ];
}

/**
 * Horaire confirmé : l'instant exact, en UTC, que l'agenda convertit lui-même (heure d'été comprise).
 * Sinon la journée entière, sans bloquer l'agenda.
 */
function dateLines(fixture: CalendarFixture, postponed: boolean): string[] {
  const kickoff = new Date(fixture.date);
  if (fixture.timeTbd || postponed) {
    const day = parisDay(kickoff);
    const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
    return [
      `DTSTART;VALUE=DATE:${day.replaceAll("-", "")}`,
      `DTEND;VALUE=DATE:${nextDay.replaceAll("-", "")}`,
      "TRANSP:TRANSPARENT",
    ];
  }
  return [`DTSTART:${utcStamp(kickoff)}`, `DTEND:${utcStamp(new Date(kickoff.getTime() + MATCH_SLOT_MS))}`];
}

function titleOf(fixture: CalendarFixture, postponed: boolean): string {
  const [home, away] = [fixture.homeTeam, fixture.awayTeam].map((name) => (isOmTeam(name) ? "OM" : name));
  const affiche = `${home} – ${away}`;
  if (postponed) return `Reporté : ${affiche}`;
  return fixture.timeTbd && !fixture.played ? `${affiche} (horaire à confirmer)` : affiche;
}

function detailsOf(fixture: CalendarFixture, postponed: boolean): string[] {
  const stage = joinLabels(getCompetition(fixture.competition).label, stageLabel(fixture, "long"));
  if (fixture.played) {
    const hasScore = fixture.homeScore != null && fixture.awayScore != null;
    return [stage, ...(hasScore ? [`Score : ${fixture.homeScore}–${fixture.awayScore}`] : []), "Le match :"];
  }
  if (postponed) return [stage, "Match reporté, nouvelle date à fixer.", "Ton prono :"];
  if (fixture.timeTbd) return [stage, "Horaire à confirmer, la date peut encore changer.", "Ton prono :"];
  return [stage, "Ton prono :"];
}

/** Le stade annoncé par la source ; à défaut le Vélodrome à domicile, et rien à l'extérieur. */
function placeOf({ venue, homeTeam }: CalendarFixture): string | null {
  if (venue) return [venue.name, venue.city].filter(Boolean).join(", ");
  return isOmTeam(homeTeam) ? "Orange Vélodrome, Marseille" : null;
}

/** « 20261213T194500Z ». Une date invalide lève une erreur : mieux vaut pas de fichier qu'un fichier faux. */
const utcStamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** « 2026-12-13 », jour de Paris. */
const parisDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: PARIS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

export function escapeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    // Les autres caractères de contrôle sont interdits par la norme.
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/[\\;,]/g, "\\$&")
    .replaceAll("\n", "\\n");
}

/** Coupe une ligne trop longue ; la suite commence par une espace. Un caractère accentué n'est jamais coupé en deux. */
export function foldLine(line: string): string {
  let folded = "";
  let bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > MAX_LINE_BYTES) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += char;
    bytes += size;
  }
  return folded;
}
