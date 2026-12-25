import { formatSeason } from "@om/db/season";
import { scoreOutcome } from "@om/db/prediction-points";
import { settleDuel } from "@/src/lib/predictions/duel";
import type {
  MatchOutcome,
  MatchPredictionData,
  ModelPick,
  ModelSide,
  Scoreline,
  SeasonDuel,
  Versus,
} from "@/src/lib/predictions/types";
import { cn } from "@/src/lib/ui/cn";
import { formatKickoffLong } from "@/src/lib/ui/fixture";
import { shortTeamName } from "@/src/lib/ui/teams";

const NO_MODEL: Record<Exclude<ModelSide["status"], "pick">, (isOpen: boolean) => string> = {
  uncovered: () => "Le modèle ne couvre que la Ligue 1 : pas de duel sur ce match.",
  missing: (isOpen) =>
    isOpen
      ? "Le modèle n'a pas encore écrit sa prédiction pour ce match."
      : "Aucune prédiction du modèle n'a été écrite avant le coup d'envoi. Rien n'est recalculé après coup : pas de duel sur ce match.",
  unavailable: () => "Les prédictions du modèle sont momentanément illisibles.",
};

interface ModelDuelProps {
  data: MatchPredictionData;
  /** Prono enregistré : l'état local du formulaire avant le match, celui de la base ensuite. */
  mine: Scoreline | null;
}

/** Le prono du supporter face à celui du modèle, puis le résultat du duel et le cumul de la saison. */
export function ModelDuel({ data, mine }: ModelDuelProps) {
  const { model, seasonDuel } = data;
  return (
    <section className="border-t border-ink p-4" aria-label="Toi contre le modèle">
      {model.status === "pick" ? (
        <Duel data={data} mine={mine} model={model} />
      ) : (
        <>
          <p className="label text-ink/60">Toi contre le modèle</p>
          <p className="editorial mt-2 text-lg text-ink/60">{NO_MODEL[model.status](data.isOpen)}</p>
        </>
      )}
      {seasonDuel && seasonDuel.played > 0 && (
        <div className="mt-5">
          <p className="label mb-2 text-ink/60">Le cumul · Saison {formatSeason()}</p>
          <SeasonDuelTable duel={seasonDuel} />
        </div>
      )}
    </section>
  );
}

function Duel({ data, mine, model }: ModelDuelProps & { model: ModelPick }) {
  const settled = mine && data.result ? settleDuel(mine, model, data.result) : null;
  const outcomeLabel = (outcome: MatchOutcome) =>
    outcome === "draw" ? "Match nul" : `Victoire ${shortTeamName(outcome === "home" ? data.homeTeam : data.awayTeam)}`;

  return (
    <>
      <p className="label text-ink/60">Toi contre le modèle</p>
      {settled && (
        <p className="display mt-1 text-5xl leading-none tabular">
          Toi {settled.points.me}, modèle {settled.points.model}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 border border-ink">
        <Side
          name="Toi"
          score={mine}
          outcome={mine ? outcomeLabel(scoreOutcome(mine)) : data.isOpen ? "À toi de jouer" : "Pas de prono"}
          found={settled?.outcome.me}
        />
        <Side
          name="Le modèle"
          score={model.score}
          outcome={`${outcomeLabel(model.outcome)} · ${Math.round(model.probability * 100)}\u00a0%`}
          found={settled?.outcome.model}
          className="border-l border-ink"
        />
      </div>

      {scoreOutcome(model.score) !== model.outcome && (
        <p className="editorial mt-3 text-base text-ink/70">
          Pour le modèle, {model.score.home}–{model.score.away} est le score le plus probable, mais l&apos;issue la plus
          probable est « {outcomeLabel(model.outcome)} ». Il joue les deux.
        </p>
      )}
      <p className="label mt-3 text-ink/50">Prédiction écrite {formatKickoffLong(model.writtenAt, false)}</p>
    </>
  );
}

function Side({
  name,
  score,
  outcome,
  found,
  className,
}: {
  name: string;
  score: Scoreline | null;
  outcome: string;
  /** Issue 1/N/2 trouvée ; absent tant que le duel n'est pas joué. */
  found?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 p-3", className)}>
      <p className="label text-ink/60">{name}</p>
      <p className="display mt-1 text-5xl leading-none tabular">
        {score ? `${score.home}–${score.away}` : <span className="text-ink/30">—</span>}
      </p>
      <p className="mt-2 text-[12px] font-semibold uppercase tracking-wide">{outcome}</p>
      {found !== undefined && (
        <p className={cn("label mt-1", found ? "text-accent-text" : "text-ink/50")}>
          {found ? "Bonne issue" : "Mauvaise issue"}
        </p>
      )}
    </div>
  );
}

/** Cumul des deux duels : points au barème des pronos, et issues 1/N/2 trouvées. */
export function SeasonDuelTable({ duel }: { duel: SeasonDuel }) {
  const rows: { label: string; score: Versus<number> }[] = [
    { label: "Points", score: duel.points },
    { label: "Bonnes issues (1/N/2)", score: duel.outcomes },
  ];
  return (
    <>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className="label py-2 text-left text-ink/60">
              {duel.played} match{duel.played > 1 ? "s" : ""}
            </th>
            <th scope="col" className="label w-20 py-2 text-right text-ink/60">
              Toi
            </th>
            <th scope="col" className="label w-20 py-2 text-right text-ink/60">
              Modèle
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, score }) => (
            <tr key={label} className="border-b border-ink/15 tabular">
              <th scope="row" className="py-2 text-left text-[12px] font-semibold uppercase tracking-wide">
                {label}
              </th>
              <Total value={score.me} leads={score.me > score.model} />
              <Total value={score.model} leads={score.model > score.me} />
            </tr>
          ))}
        </tbody>
      </table>
      {duel.withoutModel > 0 && (
        <p className="label mt-3 text-ink/50">
          {duel.withoutModel} match{duel.withoutModel > 1 ? "s" : ""} de Ligue 1 hors duel : aucune prédiction du modèle
          écrite avant le coup d&apos;envoi.
        </p>
      )}
    </>
  );
}

function Total({ value, leads }: { value: number; leads: boolean }) {
  return (
    <td className={cn("display py-2 text-right text-3xl leading-none", leads ? "text-accent-text" : "text-ink/50")}>
      {value}
    </td>
  );
}
