"use client";

import { memo } from "react";
import { absenceSourceLabel } from "@/src/lib/lineup/origin";
import type { UnavailablePlayer } from "@/src/lib/types/lineup";

interface UnavailablePlayersSectionProps {
  unavailable?: UnavailablePlayer[];
  teamName: string;
  isEditable?: boolean;
  onToggleReason?: (playerId: string) => void;
  onRestorePlayer?: (playerId: string) => void;
  onAddClick?: () => void;
  className?: string;
}

/**
 * Les absents, façon feuille de match : noms rayés et motif en toutes lettres.
 * Une liste vide veut dire « on ne sait pas », pas « aucun absent » : le lecteur ne voit alors rien,
 * seul le staff garde le bloc pour déclarer un absent.
 */
export const UnavailablePlayersSection = memo(function UnavailablePlayersSection({
  unavailable = [],
  isEditable = false,
  onToggleReason,
  onRestorePlayer,
  onAddClick,
  className = "",
}: UnavailablePlayersSectionProps) {
  if (unavailable.length === 0 && !isEditable) return null;

  return (
    <div className={`border-t border-ink pt-2 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="label">Blessés &amp; suspendus ({unavailable.length})</span>

        {isEditable && onAddClick && (
          <button
            type="button"
            onClick={onAddClick}
            className="label border border-ink px-2 py-0.5 hover:bg-ink hover:text-paper"
            title="Ajouter un joueur blessé ou suspendu"
          >
            + Déclarer
          </button>
        )}
      </div>

      <ul className="mt-2">
        {unavailable.length === 0 ? (
          <li className="editorial py-2 text-base text-ink/55">Aucun absent déclaré pour l&apos;instant.</li>
        ) : (
          unavailable.map(({ player, reason, source, asOf }) => {
            const isInjured = reason === "injured";
            const label = isInjured ? "Blessé" : "Suspendu";

            return (
              <li key={player.id} className="flex items-center justify-between gap-3 border-b border-ink/15 py-1.5">
                <div className="min-w-0 text-xs">
                  <p className="truncate">
                    {player.jersey !== null && <span className="mr-1.5 tabular text-ink/50">{player.jersey}</span>}
                    <span className="font-bold uppercase line-through decoration-ink decoration-2">{player.shortName}</span>
                    <span className="label ml-2 text-ink/50">{player.position}</span>
                  </p>
                  <p className="mt-0.5 text-ink/60">{absenceSourceLabel({ source, asOf })}</p>
                </div>

                <span className="flex shrink-0 items-center gap-1.5">
                  {isEditable && onToggleReason ? (
                    <button
                      type="button"
                      onClick={() => onToggleReason(player.id)}
                      className={`label border px-1.5 py-0.5 transition-colors ${
                        isInjured ? "border-ink hover:bg-live hover:text-on-accent" : "border-live bg-live text-on-accent hover:bg-ink hover:text-paper"
                      }`}
                      title="Cliquer pour basculer entre Blessé et Suspendu"
                    >
                      {label} ⇄
                    </button>
                  ) : (
                    <span className={`label border px-1.5 py-0.5 ${isInjured ? "border-ink" : "border-live bg-live text-on-accent"}`}>
                      {label}
                    </span>
                  )}

                  {isEditable && onRestorePlayer && (
                    <button
                      type="button"
                      onClick={() => onRestorePlayer(player.id)}
                      className="label border border-ink px-1.5 py-0.5 hover:bg-accent hover:text-on-accent"
                      title="Rétablir ce joueur (le remettre sur le banc)"
                    >
                      Rétablir
                    </button>
                  )}
                </span>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
});
