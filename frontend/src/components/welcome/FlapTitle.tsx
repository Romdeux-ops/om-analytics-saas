"use client";

import { useEffect, useState } from "react";
import { cn } from "@/src/lib/ui/cn";

interface FlapTitleProps {
  /** Texte sur lequel les palettes s'arrêtent. */
  text: string;
  className?: string;
  onDone: () => void;
}

const ALPHABET = "ABCDEFGHIJKLMNOPRSTUVZ0123456789";
const TICK_MS = 60;
const FIRST_STOP_MS = 280;
const STAGGER_MS = 65;
const HOLD_MS = 260;

/** Le tableau d'affichage : chaque lettre défile puis s'arrête, l'une après l'autre. */
export function FlapTitle({ text, className, onDone }: FlapTitleProps) {
  const chars = [...text];
  const [shown, setShown] = useState<string[]>(() => chars.map((c) => (c === " " ? " " : "·")));
  const [settled, setSettled] = useState(0);

  useEffect(() => {
    const start = performance.now();
    let doneTimer: number | undefined;

    const tick = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const stopped = Math.min(
        chars.length,
        Math.max(0, Math.floor((elapsed - FIRST_STOP_MS) / STAGGER_MS) + 1),
      );
      setSettled(stopped);
      setShown(
        chars.map((c, i) =>
          c === " " || i < stopped ? c : ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
        ),
      );
      if (stopped === chars.length) {
        window.clearInterval(tick);
        doneTimer = window.setTimeout(onDone, HOLD_MS);
      }
    }, TICK_MS);

    return () => {
      window.clearInterval(tick);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
    // Un seul défilement par montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <p className={cn("flex", className)} aria-label={text}>
      {shown.map((c, i) =>
        c === " " ? (
          <span key={i} aria-hidden="true" className="inline-block w-[0.3em]" />
        ) : (
          <span
            key={`${i}-${c}`}
            aria-hidden="true"
            className={cn("flap tabular", i < settled && "text-accent-text")}
          >
            {c}
          </span>
        ),
      )}
    </p>
  );
}
