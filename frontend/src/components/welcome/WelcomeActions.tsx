"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { Button } from "@/src/components/ui/Button";
import { setGuestModeAction } from "@/src/app/actions/auth";
import { useAuth } from "@/src/components/auth/AuthProvider";
import { useStadiumEntrance } from "@/src/components/entrance/StadiumEntrance";
import { BallStrike } from "@/src/components/welcome/BallStrike";
import { TifoWave } from "@/src/components/welcome/TifoWave";
import { FlapTitle } from "@/src/components/welcome/FlapTitle";

type Choice = "login" | "signup" | "guest";

export function WelcomeActions() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { openAuthModal, enterGuestMode } = useAuth();
  const { enterStadium } = useStadiumEntrance();
  const [playing, setPlaying] = useState<Choice | null>(null);
  const loginRowRef = useRef<HTMLDivElement>(null);
  const loginNetRef = useRef<HTMLSpanElement>(null);
  const guestCookie = useRef<Promise<void> | null>(null);

  function enterAsGuest() {
    const cookie = guestCookie.current ?? setGuestModeAction();
    void cookie.then(() => {
      enterGuestMode();
      enterStadium(() => {
        router.push("/");
        router.refresh();
      });
    });
  }

  function choose(choice: Choice) {
    if (playing) return;
    if (choice === "guest") guestCookie.current = setGuestModeAction();

    if (reduceMotion) {
      if (choice === "guest") enterAsGuest();
      else openAuthModal(choice);
      return;
    }
    setPlaying(choice);
  }

  return (
    <div className="w-full max-w-xl space-y-0 border-y border-ink">
      <div
        ref={loginRowRef}
        className="relative flex items-center justify-between gap-4 border-b border-ink py-4"
      >
        <div>
          <p className="label text-ink/50">{playing === "login" ? "But !" : "01"}</p>
          <p className="display mt-1 text-3xl">Se connecter</p>
          <p className="editorial mt-1 text-base text-ink/60">Accédez à votre compte supporter</p>
        </div>
        <span ref={loginNetRef} className="inline-flex origin-right">
          <Button variant="primary" size="sm" onClick={() => choose("login")}>
            Connexion →
          </Button>
        </span>
        {playing === "login" && (
          <BallStrike
            rowRef={loginRowRef}
            targetRef={loginNetRef}
            onDone={() => {
              setPlaying(null);
              openAuthModal("login");
            }}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-4 border-b border-ink py-4">
        <div>
          <p className="label text-ink/50">02</p>
          <p className="display mt-1 text-3xl">Créer un compte</p>
          <p className="editorial mt-1 text-base text-ink/60">Rejoignez le virage</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => choose("signup")}>
          S&apos;inscrire
        </Button>
        {playing === "signup" && (
          <TifoWave onReveal={() => openAuthModal("signup")} onComplete={() => setPlaying(null)} />
        )}
      </div>

      <div className="flex items-center justify-between gap-4 py-4">
        <div>
          <p className="label text-ink/50">{playing === "guest" ? "Coup d'envoi" : "03"}</p>
          {playing === "guest" ? (
            <FlapTitle text="Droit au but" className="display mt-1 text-3xl" onDone={enterAsGuest} />
          ) : (
            <p className="display mt-1 text-3xl">Tribune visiteurs</p>
          )}
          <p className="editorial mt-1 text-base text-ink/60">Lecture seule · Fan Zone en observation</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => choose("guest")}>
          Continuer
        </Button>
      </div>
    </div>
  );
}
