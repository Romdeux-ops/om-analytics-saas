"use client";

import { useEffect, type RefObject } from "react";
import { useAnimate } from "framer-motion";

interface BallStrikeProps {
  /** Ligne de l'option : le ballon part de sa bordure basse, côté gauche. */
  rowRef: RefObject<HTMLElement | null>;
  /** Le bouton visé, qui fait office de filet. */
  targetRef: RefObject<HTMLElement | null>;
  onDone: () => void;
}

const BALL = 20;

/** La frappe : le ballon roule sur la ligne puis part dans le filet (le bouton). */
export function BallStrike({ rowRef, targetRef, onDone }: BallStrikeProps) {
  const [scope, animate] = useAnimate<HTMLDivElement>();

  useEffect(() => {
    const row = rowRef.current;
    const target = targetRef.current;
    if (!row || !target || !scope.current) {
      onDone();
      return;
    }

    const r = row.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const dx = t.left - r.left + t.width / 2 - BALL / 2;
    const dy = t.top - r.top + t.height / 2 - r.height;
    let cancelled = false;

    void (async () => {
      await animate(
        scope.current,
        { x: [0, dx * 0.7, dx], y: [0, 0, dy], rotate: [0, 900] },
        { duration: 0.72, times: [0, 0.7, 1], ease: ["easeIn", "easeOut"] },
      );
      if (cancelled) return;
      // Le ballon disparaît dans le filet, qui se gonfle.
      void animate(scope.current, { scale: 0.4, opacity: 0 }, { duration: 0.12 });
      await animate(
        target,
        { scaleX: [1, 1.2, 0.94, 1], scaleY: [1, 1.08, 0.97, 1] },
        { duration: 0.38, ease: "easeOut" },
      );
      if (!cancelled) onDone();
    })();

    return () => {
      cancelled = true;
    };
    // Une seule frappe par montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={scope}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-full z-10"
      style={{ width: BALL, height: BALL, marginTop: -BALL / 2 }}
    >
      <svg viewBox="0 0 20 20" width={BALL} height={BALL}>
        <circle cx="10" cy="10" r="9" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.5" />
        <path d="M10 6.3l3.5 2.5-1.3 4.1H7.8L6.5 8.8z" fill="var(--ink)" />
        <path
          d="M10 6.3V1.4M13.5 8.8l4.4-1.5M12.2 12.9l2.8 3.8M7.8 12.9L5 16.7M6.5 8.8L2.1 7.3"
          stroke="var(--ink)"
          strokeWidth="1.2"
          fill="none"
        />
      </svg>
    </div>
  );
}
