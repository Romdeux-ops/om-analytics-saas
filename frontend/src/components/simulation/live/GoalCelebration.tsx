"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { TIFO_BLUE, TIFO_FLIP_MS, TIFO_WHITE, TifoCards, tifoJitter, type TifoCard } from "@/src/components/tifo/TifoCards";
import type { Celebration } from "@/src/lib/simulation/celebration";

/** Durée totale, du premier carton à l'écran dégagé. */
export const GOAL_MS = 2200;
/** Durée restante une fois le but refusé. */
export const REFUSED_MS = 1000;
/** Le tifo redescend (animation `tifo-drop` de globals.css). */
const DROP_MS = 260;

const WAVE_MS = 900;
const MAX_CARDS = { mobile: 150, desktop: 400 };

/** Bandes diagonales bleues et blanches, levées en vague depuis le bas de l'écran. */
function buildStand(width: number, height: number) {
  // Le plus petit côté : un téléphone couché reste un téléphone.
  const budget = Math.min(width, height) < 600 ? MAX_CARDS.mobile : MAX_CARDS.desktop;
  // Côté en pixels entiers, sinon le fond apparaît entre les cartons.
  let tile = Math.ceil(Math.sqrt((width * height) / budget));
  while (Math.ceil(width / tile) * Math.ceil(height / tile) > budget) tile += 1;
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const maxJitter = 36;

  const cards: TifoCard[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cards.push({
        color: (c + r) % 5 < 3 ? TIFO_BLUE : TIFO_WHITE,
        delay: ((rows - 1 - r) / rows) * (WAVE_MS - TIFO_FLIP_MS - maxJitter) + tifoJitter(c, r),
      });
    }
  }
  return { tile, cols, cards };
}

interface GoalCelebrationProps {
  celebration: Celebration | null;
  /** Fin de l'animation, clic ou Échap. */
  onClose: () => void;
}

/** But de l'OM : le tifo se lève, le nom du buteur claque sur une bâche, puis tout redescend. */
export function GoalCelebration({ celebration, onClose }: GoalCelebrationProps) {
  return (
    <>
      {/* Toujours présent, sinon certains lecteurs d'écran manquent l'annonce. */}
      <p role="status" className="sr-only">
        {celebration?.announcement}
      </p>
      {celebration && createPortal(<Tifo key={celebration.goalId} celebration={celebration} onClose={onClose} />, document.body)}
    </>
  );
}

function Tifo({ celebration, onClose }: { celebration: Celebration; onClose: () => void }) {
  const { kicker, headline, jersey, detail, refused } = celebration;
  const still = useReducedMotion() ?? false;
  const [stand] = useState(() => buildStand(window.innerWidth, window.innerHeight));
  const [leaving, setLeaving] = useState(false);
  const nameRef = useRef<HTMLParagraphElement>(null);

  // Largeur du nom rapportée au corps du texte : court ou long, il remplit la bâche sans déborder.
  useLayoutEffect(() => {
    const name = nameRef.current;
    const text = name?.firstElementChild as HTMLElement | null | undefined;
    if (!name || !text) return;
    name.style.setProperty("--name-width", String(text.offsetWidth / parseFloat(getComputedStyle(name).fontSize)));
  }, [headline]);

  useEffect(() => {
    const total = refused ? REFUSED_MS : GOAL_MS;
    const drop = window.setTimeout(() => setLeaving(true), total - DROP_MS);
    const done = window.setTimeout(onClose, total);
    return () => {
      window.clearTimeout(drop);
      window.clearTimeout(done);
    };
  }, [refused, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      aria-hidden="true"
      className="goal-tifo"
      data-still={still || undefined}
      data-leaving={leaving || undefined}
      onClick={onClose}
    >
      <div
        className="absolute inset-0 grid content-start"
        style={{ gridTemplateColumns: `repeat(${stand.cols}, ${stand.tile}px)`, gridAutoRows: stand.tile }}
      >
        <TifoCards cards={stand.cards} still={still} />
      </div>

      <div className="goal-banner">
        <div className="flex items-end justify-between gap-4 px-[4vw]">
          <span className="goal-kicker label">{kicker}</span>
          {jersey !== null && <span className="goal-jersey display tabular">{jersey}</span>}
        </div>
        <div className="relative z-10">
          <p ref={nameRef} className="goal-name display">
            <span>{headline}</span>
          </p>
          {refused && <span className="goal-refused display">Refusé</span>}
        </div>
        <p className="goal-detail display tabular">{detail}</p>
      </div>
    </div>
  );
}
