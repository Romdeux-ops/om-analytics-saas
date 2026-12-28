"use client";

import { useId, useState, type ReactNode } from "react";
import { Modal } from "@/src/components/ui/Modal";
import type { EditorialOverrides, MatchEditorialPreview } from "@/src/lib/data/match-preview";
import type { KeyPlayer, Tendency } from "@/src/lib/preview/compose";
import { cn } from "@/src/lib/ui/cn";
import { fullTeamName, isOmTeam } from "@/src/lib/ui/teams";
import { saveMatchEditorialAction, resetMatchEditorialAction } from "@/src/app/actions/match";

interface MatchEditorialEditorModalProps {
  open: boolean;
  onClose: () => void;
  matchId: number;
  editorial: MatchEditorialPreview;
  homeTeamName: string;
  awayTeamName: string;
  homeCoach: string | null;
  awayCoach: string | null;
}

const TABS = [
  { id: "article", label: "01 · Titres" },
  { id: "paragraphs", label: "02 · Corps" },
  { id: "keys", label: "03 · Clés" },
  { id: "players", label: "04 · Joueurs" },
  { id: "prediction", label: "05 · Pronostic" },
  { id: "coaches", label: "06 · Coachs" },
] as const;

/** Un libellé et son champ : cliquer sur l'un active l'autre. */
function Field({ label, muted = false, children }: { label: string; muted?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={cn("label mb-1.5 block", muted && "text-ink/50")}>{label}</span>
      {children}
    </label>
  );
}

export function MatchEditorialEditorModal({
  open,
  onClose,
  matchId,
  editorial,
  homeTeamName,
  awayTeamName,
  homeCoach,
  awayCoach,
}: MatchEditorialEditorModalProps) {
  const fieldId = useId();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["id"]>("article");

  const [headline, setHeadline] = useState(editorial.headline);
  const [subheadline, setSubheadline] = useState(editorial.subheadline);
  const [paragraphs, setParagraphs] = useState<string[]>(
    editorial.paragraphs.length > 0 ? [...editorial.paragraphs] : [""],
  );
  const [tacticalKeys, setTacticalKeys] = useState(() =>
    Array.from({ length: Math.max(3, editorial.tacticalKeys.length) }, (_, i) => ({
      title: editorial.tacticalKeys[i]?.title ?? "",
      description: editorial.tacticalKeys[i]?.description ?? "",
    })),
  );
  const opponentName = isOmTeam(homeTeamName) ? awayTeamName : homeTeamName;
  const omName = isOmTeam(homeTeamName) ? homeTeamName : awayTeamName;
  const [keyPlayer, setKeyPlayer] = useState<KeyPlayer>(
    editorial.keyPlayer ?? { name: "", team: fullTeamName(omName), description: "" },
  );
  const [opponentKeyPlayer, setOpponentKeyPlayer] = useState<KeyPlayer>(
    editorial.opponentKeyPlayer ?? { name: "", team: fullTeamName(opponentName), description: "" },
  );
  const [tendency, setTendency] = useState<Tendency>(
    editorial.tendency ?? { homeWinPct: 0, drawPct: 0, awayWinPct: 0, predictionText: "" },
  );
  const [coachHome, setCoachHome] = useState(homeCoach ?? "");
  const [coachAway, setCoachAway] = useState(awayCoach ?? "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSave() {
    const total = tendency.homeWinPct + tendency.drawPct + tendency.awayWinPct;
    if (total !== 0 && total !== 100) {
      setActiveTab("prediction");
      setError(`Le pronostic 1 N 2 doit faire 100 % (actuellement ${total} %).`);
      return;
    }
    setSaving(true);
    setError(null);

    const player = (p: KeyPlayer): KeyPlayer | null =>
      p.name.trim() ? { name: p.name.trim(), team: p.team.trim(), description: p.description.trim() } : null;

    const edited: Required<EditorialOverrides> = {
      headline: headline.trim() || editorial.headline,
      subheadline: subheadline.trim() || editorial.subheadline,
      paragraphs: paragraphs.map((p) => p.trim()).filter(Boolean),
      tacticalKeys: tacticalKeys
        .map((k) => ({ title: k.title.trim(), description: k.description.trim() }))
        .filter((k) => k.title),
      keyPlayer: player(keyPlayer),
      opponentKeyPlayer: player(opponentKeyPlayer),
      tendency: total === 0 ? null : tendency,
      homeCoach: coachHome.trim(),
      awayCoach: coachAway.trim(),
    };
    const current: Required<EditorialOverrides> = {
      headline: editorial.headline,
      subheadline: editorial.subheadline,
      paragraphs: editorial.paragraphs,
      tacticalKeys: editorial.tacticalKeys,
      keyPlayer: editorial.keyPlayer,
      opponentKeyPlayer: editorial.opponentKeyPlayer,
      tendency: editorial.tendency,
      homeCoach: homeCoach ?? "",
      awayCoach: awayCoach ?? "",
    };

    // Seuls les champs modifiés (maintenant ou avant) sont figés, les autres suivent les données.
    const changes = Object.fromEntries(
      (Object.keys(edited) as (keyof EditorialOverrides)[])
        .filter(
          (key) =>
            editorial.overrides[key] !== undefined || JSON.stringify(edited[key]) !== JSON.stringify(current[key]),
        )
        .map((key) => [key, edited[key]]),
    ) as EditorialOverrides;
    // Un nom de coach effacé rend la main à la synchro.
    if (changes.homeCoach === "") delete changes.homeCoach;
    if (changes.awayCoach === "") delete changes.awayCoach;

    const res = await saveMatchEditorialAction(matchId, changes);
    if (!res.ok) {
      setSaving(false);
      setError(res.error);
      return;
    }
    window.location.reload();
  }

  async function handleReset() {
    if (!window.confirm("Effacer toutes les modifications de ce match et revenir aux textes calculés ?")) return;
    setSaving(true);
    setError(null);

    const res = await resetMatchEditorialAction(matchId);
    setSaving(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    window.location.reload();
  }

  return (
    <Modal open={open} onClose={onClose} titleId="editorial-editor-title" className="max-w-2xl">
      <div className="space-y-5">
        <div className="border-b border-ink pb-3 pr-8">
          <p className="label text-ink/50">Régie éditoriale</p>
          <h2 id="editorial-editor-title" className="display mt-1 text-4xl">
            Modifier l&apos;avant-match
          </h2>
          <p className="editorial mt-1 text-base text-ink/60">
            Seuls les champs que vous modifiez sont figés. Les autres suivent les données.
          </p>
        </div>

        {error && (
          <p className="label border border-live bg-live px-3 py-2 text-on-accent" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap border border-ink">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`label flex-1 border-r border-ink px-3 py-2 last:border-r-0 ${
                activeTab === tab.id ? "bg-ink text-paper" : "hover:bg-accent hover:text-on-accent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "article" && (
          <div className="no-scrollbar max-h-[50vh] space-y-4 overflow-y-auto pr-1">
            <Field label="Titre principal">
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Ex: OM — ESTAC : le choc sous haute tension"
                className="field"
              />
            </Field>
            <Field label="Sous-titre / Enjeux">
              <textarea
                rows={3}
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                placeholder="Respectivement 4e et 12e de Ligue 1…"
                className="field leading-relaxed"
              />
            </Field>
          </div>
        )}

        {activeTab === "paragraphs" && (
          <div className="no-scrollbar max-h-[50vh] space-y-4 overflow-y-auto pr-1">
            <div className="flex items-center justify-between">
              <span className="label text-ink/50">
                {paragraphs.length} paragraphe{paragraphs.length > 1 ? "s" : ""}
              </span>
              <button
                type="button"
                onClick={() => setParagraphs([...paragraphs, ""])}
                className="label border-b border-ink pb-0.5 hover:border-accent"
              >
                + Paragraphe
              </button>
            </div>

            {paragraphs.map((p, i) => (
              <div key={i} className="border border-ink p-3">
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor={`${fieldId}-paragraph-${i}`} className="label text-ink/50">
                    Paragraphe {i + 1}
                  </label>
                  {paragraphs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setParagraphs(paragraphs.filter((_, idx) => idx !== i))}
                      className="label text-live-text hover:underline"
                    >
                      Retirer
                    </button>
                  )}
                </div>
                <textarea
                  id={`${fieldId}-paragraph-${i}`}
                  rows={4}
                  value={p}
                  onChange={(e) => {
                    const next = [...paragraphs];
                    next[i] = e.target.value;
                    setParagraphs(next);
                  }}
                  placeholder={`Contenu du paragraphe ${i + 1}…`}
                  className="field leading-relaxed"
                />
              </div>
            ))}
          </div>
        )}

        {activeTab === "keys" && (
          <div className="no-scrollbar max-h-[50vh] space-y-4 overflow-y-auto pr-1">
            <p className="editorial text-base text-ink/60">
              Trois points sur lesquels la rencontre bascule.
            </p>
            {tacticalKeys.map((k, i) => (
              <div key={i} className="space-y-2 border border-ink p-3">
                <label htmlFor={`${fieldId}-key-${i}`} className="label block text-ink/50">
                  Clé {String(i + 1).padStart(2, "0")}
                </label>
                <input
                  id={`${fieldId}-key-${i}`}
                  type="text"
                  value={k.title}
                  onChange={(e) => {
                    const next = [...tacticalKeys];
                    next[i] = { ...next[i], title: e.target.value };
                    setTacticalKeys(next);
                  }}
                  placeholder={`Titre de la clé ${i + 1}…`}
                  className="field"
                />
                <textarea
                  rows={2}
                  aria-label={`Description de la clé ${i + 1}`}
                  value={k.description}
                  onChange={(e) => {
                    const next = [...tacticalKeys];
                    next[i] = { ...next[i], description: e.target.value };
                    setTacticalKeys(next);
                  }}
                  placeholder="Description tactique…"
                  className="field leading-relaxed"
                />
              </div>
            ))}
          </div>
        )}

        {activeTab === "players" && (
          <div className="no-scrollbar max-h-[50vh] space-y-4 overflow-y-auto pr-1">
            {(
              [
                [omName, keyPlayer, setKeyPlayer],
                [opponentName, opponentKeyPlayer, setOpponentKeyPlayer],
              ] as const
            ).map(([team, player, setPlayer], i) => (
              <div key={team} className="space-y-2 border border-ink p-3">
                <label htmlFor={`${fieldId}-player-${i}`} className="label block text-ink/50">
                  {fullTeamName(team)}
                </label>
                <input
                  id={`${fieldId}-player-${i}`}
                  type="text"
                  aria-label={`Joueur à suivre, ${team}`}
                  value={player.name}
                  onChange={(e) => setPlayer({ ...player, name: e.target.value })}
                  placeholder="Nom du joueur (vide : ne rien afficher)"
                  className="field"
                />
                <textarea
                  rows={3}
                  aria-label={`Description du joueur, ${team}`}
                  value={player.description}
                  onChange={(e) => setPlayer({ ...player, description: e.target.value })}
                  placeholder="Pourquoi le suivre ?"
                  className="field leading-relaxed"
                />
              </div>
            ))}
          </div>
        )}

        {activeTab === "coaches" && (
          <div className="no-scrollbar max-h-[50vh] space-y-4 overflow-y-auto pr-1">
            <p className="editorial text-base text-ink/60">
              Les noms sont mis à jour par la synchro. Corrigez ici si un changement n&apos;est pas encore remonté.
            </p>
            {(
              [
                [homeTeamName, coachHome, setCoachHome],
                [awayTeamName, coachAway, setCoachAway],
              ] as const
            ).map(([team, value, setValue]) => (
              <Field key={team} label={fullTeamName(team)}>
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Nom de l'entraîneur"
                  className="field"
                />
              </Field>
            ))}
          </div>
        )}

        {activeTab === "prediction" && (
          <div className="no-scrollbar max-h-[50vh] space-y-5 overflow-y-auto pr-1">
            <div className="space-y-3 border border-ink p-3">
              <p className="label">1 · N · 2</p>
              <div className="grid grid-cols-3 gap-2">
                <Field label="1 (%)" muted>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tendency.homeWinPct}
                    onChange={(e) => setTendency({ ...tendency, homeWinPct: Number(e.target.value) })}
                    className="field tabular"
                  />
                </Field>
                <Field label="N (%)" muted>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tendency.drawPct}
                    onChange={(e) => setTendency({ ...tendency, drawPct: Number(e.target.value) })}
                    className="field tabular"
                  />
                </Field>
                <Field label="2 (%)" muted>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tendency.awayWinPct}
                    onChange={(e) => setTendency({ ...tendency, awayWinPct: Number(e.target.value) })}
                    className="field tabular"
                  />
                </Field>
              </div>
              <Field label="Texte du pronostic" muted>
                <textarea
                  rows={2}
                  value={tendency.predictionText}
                  onChange={(e) => setTendency({ ...tendency, predictionText: e.target.value })}
                  placeholder="Léger avantage aux locaux…"
                  className="field leading-relaxed"
                />
              </Field>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="label border-b border-ink/40 pb-0.5 hover:border-live hover:text-live-text disabled:opacity-40"
          >
            Tout rétablir
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="label border border-ink px-4 py-2 hover:bg-ink hover:text-paper disabled:opacity-40"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="label border border-ink bg-accent px-5 py-2 text-on-accent transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--ink)] disabled:opacity-40"
            >
              {saving ? "Sauvegarde…" : "Enregistrer les textes"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
