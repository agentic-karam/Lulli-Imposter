import { randomInt } from "node:crypto";
import { IMPOSTER_WINS_AT } from "./limits";

export const POOL = 24;

/** Returns an integer in [0, max). */
export type Rand = (max: number) => number;
const secureRand: Rand = (max) => randomInt(max);

export function shuffle<T>(items: readonly T[], rand: Rand = secureRand): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A different imposter for each round, in random order. */
export function drawImposters(playerIds: readonly string[], rounds: number, rand?: Rand): string[] {
  if (!Number.isInteger(rounds) || rounds < 1) throw new RangeError("Rounds must be at least 1");
  if (rounds > playerIds.length) throw new RangeError("More rounds than players");
  return shuffle(playerIds, rand).slice(0, rounds);
}

export type Outcome = "caught" | "escaped";

/** What happens after an elimination. null means the round carries on. */
export function resolveOutcome(imposterEliminated: boolean, remaining: number): Outcome | null {
  if (imposterEliminated) return "caught";
  return remaining <= IMPOSTER_WINS_AT ? "escaped" : null;
}

/** One entry per player, eliminated players included at $0. Always totals POOL. */
export function computePayouts(
  input: { playerIds: readonly string[]; eliminatedIds: readonly string[]; imposterId: string; outcome: Outcome },
  rand?: Rand,
): Map<string, number> {
  const result = new Map(input.playerIds.map((id) => [id, 0]));
  if (input.outcome === "escaped") return result.set(input.imposterId, POOL);

  const out = new Set(input.eliminatedIds);
  const survivors = input.playerIds.filter((id) => !out.has(id) && id !== input.imposterId);
  if (!survivors.length) throw new Error("No survivors to pay");
  const share = Math.floor(POOL / survivors.length);
  const extra = POOL % survivors.length;
  shuffle(survivors, rand).forEach((id, i) => result.set(id, share + (i < extra ? 1 : 0)));
  return result;
}
