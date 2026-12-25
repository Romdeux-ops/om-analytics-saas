"use client";

import { useState } from "react";

/** Copie une adresse ; si le navigateur refuse, elle s'affiche pour être copiée à la main. */
export function CopyLinkButton({ url, children }: { url: string; children: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className="label border-b-2 border-ink pb-0.5 hover:border-accent">
        {children}
      </button>
      <span role="status" className="label basis-full break-all text-ink/60 empty:hidden md:text-right">
        {state === "copied" && "Adresse copiée"}
        {state === "failed" && <span className="normal-case tracking-normal">{url}</span>}
      </span>
    </>
  );
}
