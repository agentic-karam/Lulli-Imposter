import { describe, expect, it } from "vitest";
import { WORD_ROWS, WORDS } from "@/lib/db/words";
import { computePayouts, drawImposters, POOL, resolveOutcome } from "@/lib/game/rules";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const count = (list: number[]) => list.reduce<Record<number, number>>((m, n) => ({ ...m, [n]: (m[n] ?? 0) + 1 }), {});

describe("imposter draw", () => {
  it("never repeats an imposter across 8 rounds", () => {
    for (let i = 0; i < 500; i++) expect(new Set(drawImposters(ids(12), 8)).size).toBe(8);
  });
  it("rejects more rounds than players", () => {
    expect(() => drawImposters(ids(5), 6)).toThrow("More rounds than players");
    expect(drawImposters(ids(5), 5).sort()).toEqual(ids(5));
  });
  it("gives everyone a fair chance of going first", () => {
    const first = count(Array.from({ length: 6000 }, () => Number(drawImposters(ids(6), 1)[0].slice(1))));
    for (const n of Object.values(first)) expect(n).toBeGreaterThan(800);
  });
});

describe("payouts with 12 players", () => {
  const players = ids(12);
  const pay = (eliminated: number, outcome: "caught" | "escaped") => {
    const imposterId = "p0";
    const eliminatedIds = outcome === "caught" ? players.slice(0, eliminated) : players.slice(1, eliminated + 1);
    return { eliminatedIds, money: computePayouts({ playerIds: players, eliminatedIds, imposterId, outcome }) };
  };
  it.each([
    [1, 2, { 0: 2, 2: 6, 3: 4 }],
    [2, 4, { 0: 4, 3: 8 }],
    [3, 6, { 0: 6, 4: 6 }],
    [4, 8, { 0: 8, 6: 4 }],
  ])("caught in sub-round %i pays the survivors exactly $24", (_sub, eliminated, expected) => {
    const { money, eliminatedIds } = pay(eliminated, "caught");
    expect([...money.values()].reduce((a, b) => a + b)).toBe(POOL);
    expect(count([...money.values()])).toEqual(expected);
    for (const id of eliminatedIds) expect(money.get(id)).toBe(0);
  });
  it("pays an escaped imposter all $24", () => {
    const { money } = pay(8, "escaped");
    expect(money.get("p0")).toBe(24);
    expect([...money.values()].reduce((a, b) => a + b)).toBe(24);
  });
  it("spreads the leftover dollars at random", () => {
    const lucky = new Set<string>();
    for (let i = 0; i < 200; i++) for (const [id, n] of pay(2, "caught").money) if (n === 3) lucky.add(id);
    expect(lucky.size).toBe(10);
  });
});

it("ends a round at the right moment", () => {
  expect(resolveOutcome(false, 6)).toBeNull();
  expect(resolveOutcome(false, 5)).toBeNull();
  expect(resolveOutcome(false, 4)).toBe("escaped");
  expect(resolveOutcome(false, 3)).toBe("escaped");
  expect(resolveOutcome(true, 4)).toBe("caught");
});

it("seeds enough unique words", () => {
  expect(WORD_ROWS.length).toBeGreaterThanOrEqual(100);
  expect(new Set(WORD_ROWS.map((w) => w.word.toLowerCase())).size).toBe(WORD_ROWS.length);
  expect(Object.keys(WORDS).length).toBeGreaterThanOrEqual(8);
  expect(Object.keys(WORDS)).toEqual(expect.arrayContaining(["Christmas", "Food", "Bollywood"]));
  for (const { word, category } of WORD_ROWS) expect(word.toLowerCase()).not.toContain(category.toLowerCase());
});
