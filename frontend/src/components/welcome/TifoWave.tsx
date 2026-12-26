"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { TIFO_BLUE, TIFO_WHITE, TifoCards, tifoJitter, type TifoCard } from "@/src/components/tifo/TifoCards";

interface TifoWaveProps {
  /** Le tifo est déployé : on peut ouvrir la suite pendant qu'il se dissout. */
  onReveal: () => void;
  /** Le tifo a disparu. */
  onComplete: () => void;
}

/** « OM » en 9 × 5 cartons. */
const GLYPHS = ["111010001", "101011011", "101010101", "101010001", "111010001"];

const WAVE_MS = 650;
const REVEAL_MS = 1350;
const TOTAL_MS = 1700;

function buildTifo(width: number, height: number) {
  const tile = Math.round(Math.min(44, Math.max(26, width / 36)));
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const scale = Math.max(1, Math.floor(Math.min((cols * 0.62) / 9, (rows * 0.5) / 5)));
  const ox = Math.floor((cols - 9 * scale) / 2);
  const oy = Math.floor((rows - 5 * scale) / 2);

  const cards: TifoCard[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = Math.floor((c - ox) / scale);
      const gy = Math.floor((r - oy) / scale);
      const inLetters = gx >= 0 && gx < 9 && gy >= 0 && gy < 5 && GLYPHS[gy][gx] === "1";
      const band = r < 2 || r >= rows - 2;
      cards.push({
        color: inLetters || band ? TIFO_BLUE : TIFO_WHITE,
        delay: (c / cols) * WAVE_MS + (r / rows) * 180 + tifoJitter(c, r),
      });
    }
  }
  return { tile, cols, cards };
}

/** Le tifo du Virage : les cartons se retournent en vague et dessinent « OM ». */
export function TifoWave({ onReveal, onComplete }: TifoWaveProps) {
  const [tifo] = useState(() => buildTifo(window.innerWidth, window.innerHeight));

  useEffect(() => {
    const reveal = window.setTimeout(onReveal, REVEAL_MS);
    const done = window.setTimeout(onComplete, TOTAL_MS);
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(done);
    };
    // Un seul tifo par montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] grid content-start overflow-hidden"
      style={{ gridTemplateColumns: `repeat(${tifo.cols}, ${tifo.tile}px)`, gridAutoRows: tifo.tile }}
      initial={{ opacity: 1 }}
      animate={{ opacity: [1, 1, 0] }}
      transition={{ duration: TOTAL_MS / 1000, times: [0, REVEAL_MS / TOTAL_MS, 1], ease: "easeOut" }}
    >
      <TifoCards cards={tifo.cards} />
    </motion.div>,
    document.body,
  );
}
