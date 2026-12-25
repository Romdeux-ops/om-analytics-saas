"use client";

import { ErrorFallback } from "@/src/components/ui/ErrorFallback";

export default function RootError({ reset }: { reset: () => void }) {
  // Cette erreur remplace aussi la mise en page commune, donc son `main`.
  return (
    <main>
      <ErrorFallback reset={reset} />
    </main>
  );
}
