"use client";

import { memo, useState } from "react";
import Image from "next/image";
import type { MatchEditorialPreview } from "@/src/lib/data/match-preview";
import { MatchEditorialEditorModal } from "@/src/components/presentation/MatchEditorialEditorModal";
import { SectionHeading } from "@/src/components/ui/SectionHeading";

interface MatchEditorialSectionProps {
  editorial: MatchEditorialPreview;
  homeTeamName: string;
  awayTeamName: string;
  homeCoach: string | null;
  awayCoach: string | null;
  matchId: number;
  isAdmin?: boolean;
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

/** L'avant-match mis en page comme un article de journal. */
export const MatchEditorialSection = memo(function MatchEditorialSection({
  editorial,
  homeTeamName,
  awayTeamName,
  homeCoach,
  awayCoach,
  matchId,
  isAdmin = false,
}: MatchEditorialSectionProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const { tendency } = editorial;
  const isCustomized = Object.keys(editorial.overrides).length > 0;
  const players = [editorial.keyPlayer, editorial.opponentKeyPlayer].filter((p) => p !== null);

  return (
    <section>
      <SectionHeading
        index="03"
        title="L'avant-match"
        subtitle="Analyse calculée sur les matchs joués cette saison"
        action={
          <span className="flex flex-wrap items-center justify-end gap-2">
            {isCustomized && <span className="bg-accent px-2 py-1 text-on-accent">Édité par le staff</span>}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="pressable border border-ink px-2 py-1 hover:bg-ink hover:text-paper"
              >
                Modifier les textes
              </button>
            )}
          </span>
        }
      />

      {isAdmin && editorOpen && (
        <MatchEditorialEditorModal
          open
          onClose={() => setEditorOpen(false)}
          matchId={matchId}
          editorial={editorial}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          homeCoach={homeCoach}
          awayCoach={awayCoach}
        />
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Article */}
        <article className="lg:col-span-8">
          <p className="label text-ink/60">
            {editorial.readTimeMinutes} min de lecture
            {editorial.dataThrough && ` · Données arrêtées au ${dayFormat.format(new Date(editorial.dataThrough))}`}
          </p>
          <h2 className="editorial mt-3 text-4xl normal-case leading-[1.02] text-ink md:text-6xl">
            {editorial.headline}
          </h2>
          <p className="mt-4 border-b border-ink pb-5 text-base font-bold leading-relaxed">
            {editorial.subheadline}
          </p>

          <div className="mt-6 gap-8 text-[13px] leading-relaxed text-ink/85 md:columns-2 md:[column-rule:1px_solid_var(--rule)]">
            {editorial.paragraphs.map((p, i) => (
              <p key={i} className="mb-4 text-justify [hyphens:auto]">
                {i === 0 && (
                  <span className="display float-left mr-2 mt-1 text-7xl leading-[0.75] text-accent-text">
                    {p.charAt(0)}
                  </span>
                )}
                {i === 0 ? p.slice(1) : p}
              </p>
            ))}
          </div>

          {!editorial.overrides.paragraphs && (
            <p className="mt-6 border-l-[6px] border-ink pl-4 text-xs leading-relaxed text-ink/70">
              <span className="label mb-1 block text-ink">D&apos;où viennent ces chiffres</span>
              Texte généré automatiquement à partir des résultats, des buteurs et des statistiques de chaque match de la
              saison, ainsi que des confrontations en Ligue 1 depuis 2014.
            </p>
          )}

          {editorial.tacticalKeys.length > 0 && (
          <div className="mt-10 border-t-[6px] border-ink pt-3">
            <p className="label text-ink/60">Les clés de la rencontre</p>
            <ol className="mt-4 grid gap-6 md:grid-cols-3">
              {editorial.tacticalKeys.map((key, i) => (
                <li key={i} className="border-t border-ink pt-3">
                  <span className="display text-6xl leading-none text-accent-text">{i + 1}</span>
                  <h5 className="mt-2 text-xs font-bold uppercase">{key.title}</h5>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink/70">{key.description}</p>
                </li>
              ))}
            </ol>
          </div>
          )}
        </article>

        {/* Encadrés */}
        <aside className="space-y-8 lg:col-span-4 lg:border-l lg:border-ink lg:pl-8">
          {players.length > 0 && (
            <div className="ink-block p-5">
              <p className="label text-paper/60">{players.length > 1 ? "Les joueurs à suivre" : "Le joueur à suivre"}</p>
              {players.map((player, i) => (
                <div key={player.name} className={i > 0 ? "mt-6 border-t border-paper/25 pt-5" : "mt-2"}>
                  <p className="display text-5xl">{player.name}</p>
                  <p className="label mt-1 text-accent-inverse">{player.team}</p>
                  <p className="editorial mt-3 text-lg leading-snug text-paper/80">{player.description}</p>
                </div>
              ))}
            </div>
          )}

          {tendency && (
          <div>
            <p className="label text-ink/60">Notre modèle · 1 N 2</p>
            <div className="mt-3 flex h-14 w-full border border-ink" aria-hidden="true">
              <div style={{ width: `${tendency.homeWinPct}%` }} className="bg-ink" />
              <div
                style={{ width: `${tendency.drawPct}%` }}
                className="border-x border-ink bg-[repeating-linear-gradient(135deg,var(--ink)_0_1px,transparent_1px_6px)]"
              />
              <div style={{ width: `${tendency.awayWinPct}%` }} className="bg-accent" />
            </div>
            <dl className="mt-2 grid grid-cols-3 text-center">
              <div className="text-left">
                <dt className="label text-ink/60">1</dt>
                <dd className="display text-3xl tabular">{tendency.homeWinPct}%</dd>
              </div>
              <div>
                <dt className="label text-ink/60">N</dt>
                <dd className="display text-3xl tabular">{tendency.drawPct}%</dd>
              </div>
              <div className="text-right">
                <dt className="label text-ink/60">2</dt>
                <dd className="display text-3xl tabular">{tendency.awayWinPct}%</dd>
              </div>
            </dl>
            <p className="editorial mt-3 text-lg leading-snug text-ink/75">{tendency.predictionText}</p>
          </div>
          )}

          {editorial.pressArticles.length > 0 && (
            <div className="border-t-[6px] border-ink pt-3">
              <p className="label text-ink/60">Revue de presse</p>
              <ul className="mt-2">
                {editorial.pressArticles.map((article, i) => (
                  <li key={i}>
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-3 border-b border-ink/20 py-3"
                    >
                      {article.imageUrl && (
                        <span className="block w-24 shrink-0 overflow-hidden border border-ink bg-ink/10">
                          <Image
                            src={article.imageUrl}
                            alt=""
                            width={192}
                            height={128}
                            unoptimized
                            className="aspect-[3/2] w-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                          />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="label block text-ink/50">{article.source}</span>
                        <span className="editorial mt-0.5 block text-lg leading-tight decoration-accent decoration-2 underline-offset-4 group-hover:underline">
                          {article.title}
                        </span>
                      </span>
                      <span className="arrow mt-4 shrink-0">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
});
