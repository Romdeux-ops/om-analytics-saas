"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/**
 * Sortie du tunnel : quand on quitte /welcome pour entrer dans l'app,
 * l'écran passe dans le noir d'un tunnel, puis l'arche lumineuse au bout
 * s'ouvre sur la page pendant que deux projecteurs balaient le stade.
 */

type Phase = "idle" | "tunnel" | "exit";

interface StadiumEntranceValue {
  /** Lance le tunnel et appelle `navigate` ; l'ouverture attend la nouvelle page. */
  enterStadium: (navigate: () => void) => void;
}

const StadiumEntranceContext = createContext<StadiumEntranceValue | null>(null);

/** Temps minimal passé dans le tunnel, pour que l'effet se lise. */
const MIN_TUNNEL_MS = 550;
/** Si la page ne change pas (erreur réseau…), on ouvre quand même. */
const MAX_TUNNEL_MS = 5000;
const EXIT_MS = 1100;

const TUNNEL_INK = "#07090d";
const LIGHT = "#f4f1ea";

export function StadiumEntranceProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("idle");
  const [minElapsed, setMinElapsed] = useState(false);
  // Le portail n'est monté qu'après un premier départ : rien à hydrater côté serveur.
  const [armed, setArmed] = useState(false);
  const startPath = useRef<string | null>(null);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const enterStadium = useCallback(
    (navigate: () => void) => {
      if (reduceMotion) {
        navigate();
        return;
      }
      clearTimers();
      startPath.current = window.location.pathname;
      setArmed(true);
      setMinElapsed(false);
      setPhase("tunnel");
      timers.current.push(
        window.setTimeout(() => setMinElapsed(true), MIN_TUNNEL_MS),
        window.setTimeout(() => setPhase((p) => (p === "tunnel" ? "exit" : p)), MAX_TUNNEL_MS),
      );
      navigate();
    },
    [reduceMotion],
  );

  // La nouvelle page est là et le tunnel a assez duré : on sort.
  useEffect(() => {
    if (phase === "tunnel" && minElapsed && pathname !== startPath.current) {
      setPhase("exit");
    }
  }, [phase, minElapsed, pathname]);

  useEffect(() => {
    if (phase !== "exit") return;
    const id = window.setTimeout(() => setPhase("idle"), EXIT_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const value = useMemo(() => ({ enterStadium }), [enterStadium]);

  return (
    <StadiumEntranceContext.Provider value={value}>
      {children}
      {armed &&
        createPortal(
          <AnimatePresence>{phase !== "idle" && <TunnelOverlay key="tunnel" phase={phase} />}</AnimatePresence>,
          document.body,
        )}
    </StadiumEntranceContext.Provider>
  );
}

function TunnelOverlay({ phase }: { phase: Exclude<Phase, "idle"> }) {
  const exiting = phase === "exit";
  const exitEase = [0.7, 0, 0.84, 0] as const;

  return (
    <motion.div
      aria-hidden="true"
      className="fixed inset-0 z-[100] overflow-hidden"
      style={{ pointerEvents: exiting ? "none" : "auto" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      {/* Cadres du tunnel qui défilent : on avance vers la lumière */}
      {!exiting &&
        [0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-1/2 border border-white/10"
            style={{
              width: 120,
              height: 160,
              marginLeft: -60,
              marginTop: -96,
              borderTopLeftRadius: 60,
              borderTopRightRadius: 60,
              zIndex: 2,
            }}
            initial={{ scale: 1.4 + i * 1.2, opacity: 0 }}
            animate={{ scale: [1.4 + i * 1.2, 4.4 + i * 1.2], opacity: [0, 0.9, 0] }}
            transition={{ duration: 1.4, ease: "easeIn", repeat: Infinity, delay: i * 0.45 }}
          />
        ))}

      {/* L'arche au bout du tunnel : son ombre géante fait le noir, son creux montre la page */}
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={{
          zIndex: 1,
          x: "-50%",
          y: "-60%",
          borderTopLeftRadius: "50% 38%",
          borderTopRightRadius: "50% 38%",
          boxShadow: `0 0 70px 18px rgba(0,163,224,0.35), 0 0 0 300vmax ${TUNNEL_INK}`,
        }}
        initial={{ width: 54, height: 76, backgroundColor: LIGHT }}
        animate={
          exiting
            ? { width: "320vmax", height: "320vmax", backgroundColor: "rgba(244,241,234,0)" }
            : { width: 64, height: 90, backgroundColor: LIGHT }
        }
        transition={
          exiting
            ? {
                width: { duration: 0.9, ease: exitEase },
                height: { duration: 0.9, ease: exitEase },
                backgroundColor: { duration: 0.5, delay: 0.35, ease: "easeOut" },
              }
            : { duration: 0.6, ease: "easeOut" }
        }
      />

      {/* Projecteurs du stade */}
      {exiting &&
        (["left", "right"] as const).map((side) => (
          <motion.div
            key={side}
            className="absolute top-[-10vh] h-[150vh] w-[34vw] mix-blend-screen"
            style={{
              zIndex: 3,
              [side]: "-6vw",
              transformOrigin: "50% 0%",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(160,220,245,0.18) 45%, rgba(255,255,255,0) 85%)",
              clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)",
              filter: "blur(6px)",
            }}
            initial={{ rotate: side === "left" ? -38 : 38, opacity: 0 }}
            animate={{ rotate: side === "left" ? 18 : -18, opacity: [0, 1, 0] }}
            transition={{ duration: 1, ease: "easeInOut" }}
          />
        ))}

      {!exiting && (
        <motion.p
          className="label absolute inset-x-0 top-1/2 mt-16 text-center text-[#efebe3]/60"
          style={{ zIndex: 2 }}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.3 }}
        >
          Entrée des joueurs · Vélodrome
        </motion.p>
      )}
    </motion.div>
  );
}

export function useStadiumEntrance() {
  const ctx = useContext(StadiumEntranceContext);
  if (!ctx) throw new Error("useStadiumEntrance must be used within StadiumEntranceProvider");
  return ctx;
}
