"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { titleAt } from "@/lib/client/funny";
import type { GameState, RoundResult } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { Confirm } from "./round";
import { Avatar } from "./shell";
import { useAction } from "./use-action";

const nameOf = (state: GameState, id: string) => state.players.find((p) => p.id === id)?.name ?? "Someone";

const PIECES = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 6) * 0.35}s`,
  duration: `${3.2 + (i % 5) * 0.5}s`,
  color: ["#f6c453", "#9fdcc4", "#b8a4ed", "#ffb084", "#d3264a"][i % 5],
}));
export function Confetti() {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden" aria-hidden>
      {PIECES.map((p, i) => (
        <i key={i} className="absolute -top-4 h-4 w-2.5 animate-fall rounded-sm" style={{ left: p.left, background: p.color, animationDelay: p.delay, animationDuration: p.duration, animationIterationCount: 2, }} />
      ))}
    </div>
  );
}

function Payouts({ state, result }: { state: GameState; result: RoundResult }) {
  const rows = [...result.payouts].sort((a, b) => b.amount - a.amount);
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((p) => (
        <li key={p.playerId} className={cn("flex min-h-11 items-center gap-3 rounded-md px-2", p.playerId === state.me?.id && "bg-secondary")}>
          <Avatar id={p.playerId} className="size-8 text-base" />
          <span className="min-w-0 flex-1 font-semibold break-words">
            {nameOf(state, p.playerId)}
            {p.playerId === result.imposterId && <span className="ml-2 text-sm font-medium text-muted-foreground">Imposter</span>}
          </span>
          <span className={cn("font-display text-lg font-semibold tabular-nums", p.amount === 0 && "text-muted-foreground")}>${p.amount}</span>
        </li>
      ))}
    </ul>
  );
}

export function NewGameButton({ state, quiet }: { state: GameState; quiet?: boolean }) {
  const router = useRouter();
  const [requestId] = useState(() => crypto.randomUUID());
  const { run, busy } = useAction(async () => {});
  return (
    <Confirm
      trigger={<Button variant={quiet ? "ghost" : "default"} size={quiet ? "default" : "lg"} disabled={busy}>{busy ? "Setting up…" : "Start a new game"}</Button>}
      title="Start a new game?"
      text={state.game.status === "finished" ? "Everyone gets a button to join it. This game stays in your saved games." : "This ends the current game, and a round in progress is voided. The results so far stay saved."}
      action="New game"
      onConfirm={async () => {
        const next = await run<{ code: string }>("/api/host/games", { requestId, previousCode: state.game.code });
        if (next) router.push(`/g/${next.code}`);
      }}
    />
  );
}

export function RoundOver({ state, refresh }: { state: GameState; refresh: () => Promise<void> }) {
  const latest = state.history[0];
  const { run, busy } = useAction(refresh);
  const done = state.game.status === "finished";
  const nextNumber = state.finishedRounds + 1;
  const result = latest?.status === "finished" ? latest.result : null;
  const mine = result?.payouts.find((p) => p.playerId === state.me?.id)?.amount;
  const caught = result?.outcome === "caught";
  const top = Math.max(0, ...state.players.map((p) => p.total));
  const winners = state.players.filter((p) => p.total === top && top > 0);
  return (
    <>
      {done && winners.length > 0 && (
        <section className="animate-pop rounded-xl bg-gold p-6 text-center text-night">
          <p className="font-semibold">That&apos;s the game!</p>
          <h1 className="mt-1 text-3xl break-words">{winners.map((w) => w.name).join(" and ")} {winners.length > 1 ? "win" : "wins"} with ${top}</h1>
          <p className="mt-2 text-sm font-medium">Next round of snacks is on them.</p>
        </section>
      )}
      {result ? (
        <>
          <Confetti key={result.id} />
          <section key={result.id} data-testid="result" className={cn("animate-pop rounded-xl p-6 text-center text-night", caught ? "bg-mint" : "bg-lavender")}>
            <p className="font-semibold">Round {result.number}</p>
            <h2 className="mt-1 text-4xl">{caught ? "Busted!" : "Fooled you all!"}</h2>
            <p className="mt-3 text-lg break-words"><b>{nameOf(state, result.imposterId)}</b> was the imposter{caught ? "." : ", and takes all $24."}</p>
            <div className="mt-4 rounded-lg bg-white/45 p-3">
              <p className="text-sm font-medium">The word was</p>
              <p className="font-display text-2xl font-semibold break-words">{result.word}</p>
              <p className="text-sm font-medium">{result.category}</p>
            </div>
            {mine !== undefined && <p className="mt-4 font-display text-xl font-semibold">{mine > 0 ? `You made $${mine}` : "You made $0. Character building."}</p>}
          </section>
          <Card>
            <CardHeader><CardTitle className="text-xl">Payouts</CardTitle></CardHeader>
            <CardContent><Payouts state={state} result={result} /></CardContent>
          </Card>
        </>
      ) : latest ? (
        <section className="glass rounded-xl p-6 text-center">
          <h1 className="text-2xl">Round {latest.status === "void" && latest.number} was voided</h1>
          <p className="mt-2 text-muted-foreground">Nobody was paid. {done ? "" : "It gets replayed with a new word."}</p>
        </section>
      ) : null}
      {state.game.nextCode ? (
        <Button size="lg" asChild><a href={`/g/${state.game.nextCode}`}>Join the next game</a></Button>
      ) : state.isHost ? (
        <Card>
          <CardHeader><CardTitle className="text-xl">Host controls</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {!done && (
              <Button size="lg" disabled={busy} onClick={() => run(`/api/games/${state.game.code}/rounds`, { afterSeq: state.lastSeq })}>
                {busy ? "Dealing…" : `Start round ${nextNumber}`}
              </Button>
            )}
            <NewGameButton state={state} quiet={!done} />
          </CardContent>
        </Card>
      ) : (
        <p className="text-center text-muted-foreground">{done ? "Thanks for playing. Settle up before anyone leaves." : `Waiting for the host to start round ${nextNumber}…`}</p>
      )}
    </>
  );
}

export function Leaderboard({ state }: { state: GameState }) {
  const rows = [...state.players].sort((a, b) => b.total - a.total);
  const leaders = rows.filter((p) => p.total > 0 && p.total === rows[0].total);
  const gold = (p: (typeof rows)[number]) => leaders.length <= 2 && leaders.includes(p);
  return (
    <Card>
      <CardHeader><CardTitle className="text-2xl">Leaderboard</CardTitle></CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2" data-testid="leaderboard">
          {rows.map((p) => {
            const rank = rows.findIndex((r) => r.total === p.total) + 1;
            return (
              <li key={p.id} className={cn("flex min-h-14 items-center gap-3 rounded-lg bg-muted px-3 py-1", gold(p) && "bg-gold text-night")}>
                <span className="w-6 text-center font-display text-lg font-semibold tabular-nums">{rank}</span>
                <Avatar id={p.id} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{p.name}{p.id === state.me?.id && " (you)"}</span>
                  <span className={cn("block text-sm", gold(p) ? "" : "text-muted-foreground")}>{titleAt(state.players.indexOf(p))}</span>
                </span>
                <span className="font-display text-2xl font-semibold tabular-nums" data-testid="total">${p.total}</span>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}

export function History({ state }: { state: GameState }) {
  if (!state.history.length)
    return (
      <div className="glass rounded-xl p-8 text-center">
        <h1 className="text-2xl">No history yet</h1>
        <p className="mt-2 text-muted-foreground">Finished rounds show up here, evidence included.</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3" data-testid="history">
      <h1 className="text-2xl">Past rounds</h1>
      {state.history.map((h) =>
        h.status === "void" ? (
          <p key={h.id} className="glass rounded-xl px-5 py-4 text-muted-foreground">Round {h.number} was voided. No payouts.</p>
        ) : (
          <details key={h.result.id} className="glass group rounded-xl px-5">
            <summary className="flex min-h-20 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-semibold break-words">Round {h.result.number}: {h.result.word}</span>
                <span className="block text-sm text-muted-foreground">{nameOf(state, h.result.imposterId)} {h.result.outcome === "caught" ? "got caught" : "got away with it"}</span>
              </span>
              <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-4"><Payouts state={state} result={h.result} /></div>
          </details>
        ),
      )}
    </div>
  );
}
