"use client";

import { memo, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import { LineupPitch, SubstitutesBench } from "@/src/components/simulation/LineupPitch";
import { UnavailablePlayersSection } from "@/src/components/simulation/UnavailablePlayersSection";
import { areOfficial, isOfficial, originLabel } from "@/src/lib/lineup/origin";
import { hasStarters, lineupFromNames, slotsOf } from "@/src/lib/lineup/typed";
import { cn } from "@/src/lib/ui/cn";
import { shortTeamName } from "@/src/lib/ui/teams";
import type { AbsenceReason, Formation, LineupSlot, MatchLineups, RosterPlayer } from "@/src/lib/types/lineup";
import { buildProbableLineup } from "@/src/lib/data/lineup";
import { PlayerPickerModal } from "@/src/components/presentation/PlayerPickerModal";
import { DeclareAbsenceModal } from "@/src/components/presentation/DeclareAbsenceModal";
import { saveMatchLineupAction, resetMatchLineupAction } from "@/src/app/actions/match";

const AVAILABLE_FORMATIONS: Formation[] = [
  "4-3-3",
  "4-2-3-1",
  "4-4-2",
  "4-2-2-2",
  "3-5-2",
  "3-4-3",
  "5-3-2",
];

interface ProbableLineupsSectionProps {
  lineups: MatchLineups;
  homeTeamName: string;
  awayTeamName: string;
  matchId?: number;
  isAdmin?: boolean;
  /** Numéro de rubrique, quand la section suit l'ordre du programme d'avant-match. */
  index?: string;
  onLineupsChange?: (updated: MatchLineups) => void;
}

export const ProbableLineupsSection = memo(function ProbableLineupsSection({
  lineups,
  homeTeamName,
  awayTeamName,
  matchId,
  isAdmin = false,
  index,
  onLineupsChange,
}: ProbableLineupsSectionProps) {
  const router = useRouter();
  const official = areOfficial(lineups);
  // Une feuille de match officielle ne se corrige pas.
  const canEdit = isAdmin && !official;
  const homeShort = shortTeamName(homeTeamName);
  const awayShort = shortTeamName(awayTeamName);

  const [activeTab, setActiveTab] = useState<"both" | "home" | "away">("both");
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingTeam, setEditingTeam] = useState<"home" | "away">("home");

  // Slot currently being edited in modal
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);

  // Modal de déclaration de blessure / suspension
  const [isAbsenceModalOpen, setIsAbsenceModalOpen] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [typedNames, setTypedNames] = useState("");

  // Équipe en cours d'édition
  const activeEditingLineup = lineups[editingTeam];

  // Tous les joueurs du club pour le modal
  const allTeamPlayers: RosterPlayer[] = useMemo(() => {
    const starters = activeEditingLineup.starters.map((s) => s.player);
    const bench = activeEditingLineup.substitutes;
    const extra = activeEditingLineup.allSquadPlayers ?? [];
    const unavailable = (activeEditingLineup.unavailable ?? []).map((u) => u.player);

    const map = new Map<string, RosterPlayer>();
    for (const p of [...starters, ...bench, ...extra, ...unavailable]) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [activeEditingLineup]);

  const currentSelectedSlot: LineupSlot | null = useMemo(() => {
    if (selectedSlotIndex === null) return null;
    return activeEditingLineup.starters[selectedSlotIndex] ?? null;
  }, [selectedSlotIndex, activeEditingLineup]);

  // 1. Changement de formation tactique (ex: 4-3-3 vers 4-2-3-1 ou 4-4-2)
  function handleFormationChange(newFormation: Formation) {
    const teamKey = editingTeam;
    const currentTeamLineup = lineups[teamKey];
    if (currentTeamLineup.formation === newFormation && hasStarters(currentTeamLineup)) return;

    const rebuilt = buildProbableLineup(allTeamPlayers, newFormation);

    const updatedLineups: MatchLineups = {
      ...lineups,
      [teamKey]: {
        ...currentTeamLineup,
        formation: newFormation,
        starters: rebuilt.starters,
        substitutes: rebuilt.substitutes,
        allSquadPlayers: allTeamPlayers,
      },
    };

    onLineupsChange?.(updatedLineups);
    setIsDirty(true);
  }

  // Saisie au clavier : la seule possible pour un adversaire, dont aucun effectif n'est connu
  function handleTypedNames() {
    const typed = lineupFromNames(typedNames, activeEditingLineup.formation, allTeamPlayers);
    if (!typed) {
      setError("Il faut au moins onze noms différents, un par ligne.");
      return;
    }
    setError(null);
    onLineupsChange?.({ ...lineups, [editingTeam]: { ...activeEditingLineup, ...typed } });
    setTypedNames("");
    setIsDirty(true);
  }

  // 2. Choix d'un joueur pour un poste titulaire
  function handleSelectPlayer(slotIndex: number, newPlayer: RosterPlayer) {
    const teamKey = editingTeam;
    const currentStarters = [...activeEditingLineup.starters];
    const currentSubs = [...activeEditingLineup.substitutes];
    const targetSlot = currentStarters[slotIndex];
    if (!targetSlot) return;

    const oldPlayer = targetSlot.player;
    if (oldPlayer.id === newPlayer.id) return;

    // Si le joueur est déjà titulaire à un autre poste -> Échanger les deux postes
    const existingStarterIndex = currentStarters.findIndex((s) => s.player.id === newPlayer.id);

    if (existingStarterIndex !== -1) {
      currentStarters[existingStarterIndex] = {
        ...currentStarters[existingStarterIndex],
        player: oldPlayer,
      };
      currentStarters[slotIndex] = {
        ...currentStarters[slotIndex],
        player: newPlayer,
      };
    } else {
      // Si le joueur vient du banc ou de la réserve -> le remplacer et basculer l'ancien sur le banc
      currentStarters[slotIndex] = {
        ...currentStarters[slotIndex],
        player: newPlayer,
      };

      const subIdx = currentSubs.findIndex((p) => p.id === newPlayer.id);
      if (subIdx !== -1) {
        currentSubs[subIdx] = oldPlayer;
      } else {
        currentSubs.unshift(oldPlayer);
      }
    }

    const updatedLineups: MatchLineups = {
      ...lineups,
      [teamKey]: {
        ...activeEditingLineup,
        starters: currentStarters,
        substitutes: currentSubs,
      },
    };

    onLineupsChange?.(updatedLineups);
    setIsDirty(true);
  }

  // 3. Déclarer un joueur blessé ou suspendu (retiré du banc ou des titulaires)
  function handleMarkUnavailable(
    teamKey: "home" | "away",
    player: RosterPlayer,
    reason: AbsenceReason,
  ) {
    const currentTeamLineup = lineups[teamKey];
    const starters = [...currentTeamLineup.starters];
    let subs = [...currentTeamLineup.substitutes];
    const prevUnavailable = currentTeamLineup.unavailable ?? [];

    // Si le joueur est titulaire, on le remplace par le premier remplaçant disponible
    const starterIdx = starters.findIndex((s) => s.player.id === player.id);
    if (starterIdx !== -1) {
      const targetSlot = starters[starterIdx];
      const candidateIdx = subs.findIndex((p) => p.position === targetSlot.player.position);
      const chosenSubIdx = candidateIdx !== -1 ? candidateIdx : (subs.length > 0 ? 0 : -1);

      if (chosenSubIdx !== -1) {
        const replacementPlayer = subs[chosenSubIdx];
        subs = subs.filter((_, idx) => idx !== chosenSubIdx);
        starters[starterIdx] = {
          ...targetSlot,
          player: replacementPlayer,
        };
      }
    } else {
      subs = subs.filter((p) => p.id !== player.id);
    }

    const newUnavailable = prevUnavailable.filter((u) => u.player.id !== player.id);
    newUnavailable.push({ player, reason, source: "staff", asOf: new Date().toISOString() });

    const updatedLineups: MatchLineups = {
      ...lineups,
      [teamKey]: {
        ...currentTeamLineup,
        starters,
        substitutes: subs,
        unavailable: newUnavailable,
      },
    };

    onLineupsChange?.(updatedLineups);
    setIsDirty(true);
  }

  // 4. Rétablir un joueur (le retirer des indisponibles et le remettre sur le banc)
  function handleRestorePlayer(teamKey: "home" | "away", playerId: string) {
    const currentTeamLineup = lineups[teamKey];
    const prevUnavailable = currentTeamLineup.unavailable ?? [];
    const target = prevUnavailable.find((u) => u.player.id === playerId);
    if (!target) return;

    const remainingUnavailable = prevUnavailable.filter((u) => u.player.id !== playerId);
    const updatedSubs = [target.player, ...currentTeamLineup.substitutes];

    const updatedLineups: MatchLineups = {
      ...lineups,
      [teamKey]: {
        ...currentTeamLineup,
        substitutes: updatedSubs,
        unavailable: remainingUnavailable,
      },
    };

    onLineupsChange?.(updatedLineups);
    setIsDirty(true);
  }

  // 5. Basculer entre Blessé et Suspendu
  function handleToggleUnavailableReason(teamKey: "home" | "away", playerId: string) {
    const currentTeamLineup = lineups[teamKey];
    const prevUnavailable = currentTeamLineup.unavailable ?? [];

    const updatedUnavailable = prevUnavailable.map((u) => {
      if (u.player.id !== playerId) return u;
      return {
        ...u,
        reason: u.reason === "injured" ? ("suspended" as const) : ("injured" as const),
        source: "staff" as const,
        asOf: new Date().toISOString(),
      };
    });

    const updatedLineups: MatchLineups = {
      ...lineups,
      [teamKey]: {
        ...currentTeamLineup,
        unavailable: updatedUnavailable,
      },
    };

    onLineupsChange?.(updatedLineups);
    setIsDirty(true);
  }

  // 3. Sauvegarde sur le serveur / base de données
  async function handleSaveLineup() {
    if (!matchId) return;
    setIsSaving(true);
    setError(null);

    const res = await saveMatchLineupAction(matchId, lineups);
    setIsSaving(false);

    if (!res.ok) {
      setError(res.error);
    } else {
      setIsDirty(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
      // L'avant-match tient compte des absents : on recharge ses textes.
      router.refresh();
    }
  }

  // 4. Réinitialisation
  async function handleResetLineup() {
    if (!matchId) return;
    if (!window.confirm("Effacer les compositions et les absents saisis pour ce match ?")) return;

    setIsSaving(true);
    setError(null);
    const res = await resetMatchLineupAction(matchId);
    setIsSaving(false);

    if (!res.ok) {
      setError(res.error);
    } else {
      window.location.reload();
    }
  }

  function renderTeam(teamKey: "home" | "away") {
    const lineup = lineups[teamKey];
    const teamName = teamKey === "home" ? lineups.homeTeam : lineups.awayTeam;
    const editing = isEditMode && editingTeam === teamKey;
    const known = hasStarters(lineup);

    return (
      <div className={`space-y-6 ${editing ? "outline-2 outline-offset-8 outline-dashed outline-ink" : ""}`}>
        <p className="label flex items-center justify-between text-ink/60">
          <span>{teamKey === "home" ? "Domicile" : "Extérieur"}</span>
          {editing ? (
            <span className="bg-ink px-1.5 py-0.5 text-paper">Édition</span>
          ) : known && (
            <span className={cn("px-1.5 py-0.5", isOfficial(lineup.origin) ? "bg-ink text-paper" : "border border-dashed border-ink")}>
              {originLabel(lineup.origin)}
            </span>
          )}
        </p>

        {known || editing ? (
          <>
            <LineupPitch
              lineup={lineup}
              teamName={teamName}
              isEditable={editing}
              onSlotClick={(idx) => {
                setEditingTeam(teamKey);
                setSelectedSlotIndex(idx);
              }}
            />

            <SubstitutesBench
              substitutes={lineup.substitutes}
              teamName={teamName}
              isEditable={editing}
              onMarkUnavailable={(player, reason) => handleMarkUnavailable(teamKey, player, reason)}
            />

          </>
        ) : (
          <div>
            <p className="display text-4xl">{teamName}</p>
            <p className="editorial mt-2 text-lg text-ink/60">Composition non saisie.</p>
          </div>
        )}

        <UnavailablePlayersSection
          unavailable={lineup.unavailable ?? []}
          teamName={teamName}
          isEditable={editing}
          onToggleReason={(id) => handleToggleUnavailableReason(teamKey, id)}
          onRestorePlayer={(id) => handleRestorePlayer(teamKey, id)}
          onAddClick={() => {
            setEditingTeam(teamKey);
            setIsAbsenceModalOpen(true);
          }}
        />

      </div>
    );
  }

  const segment = (active: boolean) =>
    `label border-r border-ink px-3 py-2 last:border-r-0 transition-colors duration-100 ${
      active ? "bg-ink text-paper" : "hover:bg-accent hover:text-on-accent"
    }`;

  return (
    <section>
      <SectionHeading
        index={index}
        className="flex-wrap md:flex-nowrap"
        title={official ? "Les onze officiels" : "Les onze probables"}
        subtitle={
          official
            ? "La feuille de match : titulaires, schémas et bancs"
            : "11 de départ, schémas tactiques et bancs, saisis par la rédaction"
        }
        action={
          <span className="flex flex-wrap items-center justify-end gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setIsEditMode(!isEditMode);
                  if (!isEditMode && activeTab === "both") {
                    setActiveTab("home");
                  }
                }}
                className={`border border-ink px-3 py-2 transition-colors ${
                  isEditMode ? "bg-accent text-on-accent" : "hover:bg-ink hover:text-paper"
                }`}
              >
                {isEditMode ? "Mode édition actif" : "Modifier la composition"}
              </button>
            )}

            <span className="flex border border-ink">
              {!isEditMode && (
                <button type="button" onClick={() => setActiveTab("both")} className={segment(activeTab === "both")}>
                  Côte à côte
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("home");
                  setEditingTeam("home");
                }}
                className={segment(activeTab === "home")}
              >
                {homeShort}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("away");
                  setEditingTeam("away");
                }}
                className={segment(activeTab === "away")}
              >
                {awayShort}
              </button>
            </span>
          </span>
        }
      />

      {/* Panneau tactique Staff / Admin */}
      {canEdit && isEditMode && (
        <div className="ink-block mb-8 space-y-5 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-paper/25 pb-3">
            <div>
              <p className="label text-paper/60">Panneau tactique staff</p>
              <p className="display mt-1 text-4xl">{editingTeam === "home" ? homeTeamName : awayTeamName}</p>
              <p className="mt-1 text-[11px] text-paper/60">
                Choisissez un schéma, saisissez les noms, ou cliquez sur un joueur du terrain pour le remplacer.
              </p>
            </div>

            <span className="flex border border-paper">
              {(["home", "away"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setEditingTeam(key);
                    setActiveTab(key);
                  }}
                  className={`label border-r border-paper px-3 py-2 last:border-r-0 ${
                    editingTeam === key ? "bg-paper text-ink" : "hover:bg-accent hover:text-on-accent"
                  }`}
                >
                  {key === "home" ? `${homeShort} (Dom)` : `${awayShort} (Ext)`}
                </button>
              ))}
            </span>
          </div>

          <div>
            <p className="label text-paper/60">
              Schéma tactique ({editingTeam === "home" ? homeShort : awayShort})
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVAILABLE_FORMATIONS.map((f) => {
                const isSelected = activeEditingLineup.formation === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleFormationChange(f)}
                    className={`display border px-3 py-1 text-2xl tabular transition-colors ${
                      isSelected
                        ? "border-accent-inverse bg-accent text-on-accent"
                        : "border-paper/40 hover:border-paper hover:bg-paper hover:text-ink"
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="typed-lineup" className="label text-paper/60">
              Saisir les noms : un joueur par ligne, numéro facultatif, puis le banc
            </label>
            <p className="mt-1 text-[11px] text-paper/60">
              Ordre des titulaires : {slotsOf(activeEditingLineup.formation).map((slot) => slot.role).join(", ")}
            </p>
            <textarea
              id="typed-lineup"
              rows={6}
              value={typedNames}
              onChange={(e) => setTypedNames(e.target.value)}
              className="field mt-2 w-full text-ink"
            />
            <button
              type="button"
              onClick={handleTypedNames}
              disabled={!typedNames.trim()}
              className="label mt-2 border border-paper px-3 py-2 hover:bg-paper hover:text-ink disabled:opacity-40"
            >
              Placer ces joueurs
            </button>
          </div>

          {error && <p className="label border border-live bg-live px-3 py-2 text-on-accent">{error}</p>}

          {saveSuccess && (
            <p className="label border border-paper px-3 py-2">
              Composition enregistrée avec succès dans le système.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper/25 pt-4">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleResetLineup}
              className="label border-b border-paper/50 pb-0.5 text-paper/70 hover:border-live hover:text-paper disabled:opacity-40"
            >
              Effacer la composition saisie
            </button>

            <div className="flex items-center gap-3">
              {isDirty && <span className="label text-accent-inverse">Modifications non enregistrées</span>}
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveLineup}
                className="label border border-paper bg-accent px-4 py-2.5 text-on-accent transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--paper)] disabled:opacity-40"
              >
                {isSaving ? "Enregistrement…" : "Enregistrer la composition"}
              </button>
            </div>
          </div>
        </div>
      )}

      <PlayerPickerModal
        open={selectedSlotIndex !== null}
        onClose={() => setSelectedSlotIndex(null)}
        currentSlot={currentSelectedSlot}
        slotIndex={selectedSlotIndex}
        teamName={editingTeam === "home" ? homeTeamName : awayTeamName}
        allPlayers={allTeamPlayers}
        currentStarters={activeEditingLineup.starters ?? []}
        onSelectPlayer={handleSelectPlayer}
      />

      <DeclareAbsenceModal
        open={isAbsenceModalOpen}
        onClose={() => setIsAbsenceModalOpen(false)}
        teamName={editingTeam === "home" ? homeTeamName : awayTeamName}
        players={allTeamPlayers}
        alreadyUnavailableIds={
          new Set(
            (activeEditingLineup.unavailable ?? []).map((u) => u.player.id),
          )
        }
        onDeclare={(player, reason) =>
          handleMarkUnavailable(editingTeam, player, reason)
        }
      />

        <div
          className={
            activeTab === "both"
              ? "grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0 lg:[&>*:first-child]:border-r lg:[&>*:first-child]:border-ink lg:[&>*:first-child]:pr-8 lg:[&>*:last-child]:pl-8"
              : "mx-auto max-w-2xl"
          }
        >
          {(activeTab === "both" || activeTab === "home") && renderTeam("home")}
          {(activeTab === "both" || activeTab === "away") && renderTeam("away")}
        </div>
    </section>
  );
});
