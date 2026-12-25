"use client";

import { MotionConfig } from "framer-motion";

/** Framer Motion suit le réglage « réduire les animations » de l'appareil, comme les animations CSS (globals.css). */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
