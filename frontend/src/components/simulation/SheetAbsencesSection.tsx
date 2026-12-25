import type { SheetAbsence } from "@om/db/match-sheet";
import { sourceDate } from "@/src/lib/lineup/origin";

/** Au-delà, ce sont surtout des joueurs aperçus quelques minutes. */
const SHOWN = 6;

interface SheetAbsencesSectionProps {
  /** null : la feuille n'est pas publiée, ou l'archive est incomplète. */
  absences: SheetAbsence[] | null;
  /** Absents déjà déclarés avec un motif : ils ont leur propre liste. */
  declaredIds: readonly string[];
  matchDate: Date;
}

/** Les absents déduits de la feuille de match, sans motif : elle n'en donne aucun. */
export function SheetAbsencesSection({ absences, declaredIds, matchDate }: SheetAbsencesSectionProps) {
  const missing = (absences ?? []).filter((p) => !declaredIds.includes(p.id));
  if (missing.length === 0) return null;
  const others = missing.length - SHOWN;

  return (
    <div className="border-t border-ink pt-2">
      <p className="label">Absents de la feuille ({missing.length})</p>
      <ul className="mt-2">
        {missing.slice(0, SHOWN).map(({ id, name, minutes }) => (
          <li key={id} className="flex items-baseline justify-between gap-3 border-b border-ink/15 py-1.5 text-xs">
            <span className="min-w-0 truncate font-bold uppercase">{name}</span>
            <span className="shrink-0 tabular text-ink/60">{minutes.toLocaleString("fr-FR")} min</span>
          </li>
        ))}
      </ul>
      {others > 0 && (
        <p className="mt-2 text-xs text-ink/60">
          Et {others} autre{others > 1 ? "s" : ""}, moins utilisé{others > 1 ? "s" : ""}.
        </p>
      )}
      <p className="mt-2 text-xs text-ink/60">
        Source : feuille de match ESPN du {sourceDate(matchDate)}. Ces joueurs ont déjà joué en Ligue 1 cette saison (minutes
        avant ce match). La feuille ne dit pas pourquoi ils manquent.
      </p>
    </div>
  );
}
