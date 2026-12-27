/**
 * Rejoue de vrais matchs avec une politique simulée : vrais onze, vrais bancs, vrai score minute par minute.
 * Seuls les changements sont tirés. Utilisé par l'étude pour comparer réel et simulé à situation égale.
 */
import { Rng } from "../rng";
import type { SubstitutionPolicy } from "../substitutions";
import type { SimPlayer } from "../types";
import { leadBefore, type StudiedChange, type StudiedMatch } from "./estimate";

export function replay(match: StudiedMatch, policyFor: (rng: Rng) => SubstitutionPolicy, seed: number): StudiedChange[] {
  const policy = policyFor(new Rng(seed));
  let onPitch: SimPlayer[] = match.starters;
  let bench: SimPlayer[] = match.bench;
  const enteredIds = new Set<string>();
  const changes: StudiedChange[] = [];
  for (const minute of [...policy.minutes].sort((a, b) => a - b)) {
    const lead = leadBefore(match, minute);
    for (const { out, incoming } of policy.decide({ onPitch, bench, enteredIds, minute, lead })) {
      enteredIds.add(incoming.id);
      onPitch = onPitch.map((p) => (p.id === out.id ? incoming : p));
      bench = bench.filter((p) => p.id !== incoming.id);
      changes.push({ minute, lead, out: out.id, in: incoming.id, injury: false });
    }
  }
  return changes;
}
