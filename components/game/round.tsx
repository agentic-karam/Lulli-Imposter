"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QUIPS } from "@/lib/client/funny";
import { votedOutPerVote } from "@/lib/game/limits";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { SecretCard } from "./secret-card";
import { Avatar } from "./shell";
import { useAction } from "./use-action";

type Live = NonNullable<GameState["live"]>;

export function Confirm(props: { trigger: React.ReactNode; title: string; text: string; action: string; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{props.trigger}</AlertDialogTrigger>
      <AlertDialogContent className="rounded-xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl">{props.title}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{props.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Go back</AlertDialogCancel>
          <AlertDialogAction onClick={props.onConfirm}>{props.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PlayerTile({ id, name, out, you, pressed, onClick }: { id: string; name: string; out: boolean; you: boolean; pressed?: boolean; onClick?: () => void }) {
  const className = cn(
    "flex min-h-14 w-full items-center gap-2 rounded-lg border-2 border-transparent bg-muted px-2 py-1 text-left",
    out && "opacity-55",
    pressed && "border-primary bg-secondary",
  );
  const inner = (
    <>
      <Avatar id={id} className={cn("size-9", out && "grayscale")} />
      <span className="min-w-0 flex-1 leading-tight font-semibold break-words">
        <span className={cn(out && "line-through")}>{name}</span>
        {you && <span className="font-medium text-muted-foreground"> (you)</span>}
        {out && <span className="block text-sm font-medium">Out</span>}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className={className} aria-pressed={pressed} disabled={out} onClick={onClick}>{inner}</button>
  ) : (
    <div className={className}>{inner}</div>
  );
}

function VotePanel({ state, live, refresh }: { state: GameState; live: Live; refresh: () => Promise<void> }) {
  const [picked, setPicked] = useState<string[]>([]);
  const { run, busy } = useAction(refresh);
  const needed = votedOutPerVote(state.players.length);
  const names = picked.map((id) => state.players.find((p) => p.id === id)?.name).join(" and ");
  const base = `/api/games/${state.game.code}`;
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-needed)));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Who got voted out?</CardTitle>
        <CardDescription>You&apos;re the host. {needed === 1 ? "Tap the player the room picked. You get one shot." : "Tap the two players the room picked."}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2" data-testid="vote">
          {state.players.map((p) => (
            <PlayerTile key={p.id} id={p.id} name={p.name} out={live.eliminatedIds.includes(p.id)} you={p.id === state.me?.id} pressed={picked.includes(p.id)} onClick={() => toggle(p.id)} />
          ))}
        </div>
        <Confirm
          trigger={<Button size="lg" disabled={picked.length !== needed || busy}>{busy ? "Saving…" : picked.length === needed ? "Vote them out" : `Tap ${needed - picked.length} ${needed - picked.length === 1 ? "player" : "players"}`}</Button>}
          title={`Vote out ${names}?`}
          text="This can't be undone."
          action="Vote them out"
          onConfirm={() => run(`${base}/eliminate`, { roundId: live.id, subRound: live.subRound, playerIds: picked })}
        />
        <Confirm
          trigger={<Button variant="ghost" disabled={busy}>Void this round</Button>}
          title="Void this round?"
          text="Nobody gets paid, and it's replayed with a new word and a different imposter."
          action="Void round"
          onConfirm={() => run(`${base}/void`, { roundId: live.id })}
        />
      </CardContent>
    </Card>
  );
}

export function LiveRound({ state, live, refresh }: { state: GameState; live: Live; refresh: () => Promise<void> }) {
  const remaining = state.players.length - live.eliminatedIds.length;
  const out = state.me && live.eliminatedIds.includes(state.me.id);
  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl">Round {live.number} of {state.game.totalRounds}</h1>
        <Badge variant="secondary" className="h-8 px-3 text-sm">{remaining} still in</Badge>
      </div>
      {out && <p className="rounded-lg bg-peach px-4 py-3 font-semibold text-night">You&apos;re out this round. No cash, but you may judge loudly. Back next round.</p>}
      {state.me && <SecretCard key={live.id} code={state.game.code} roundId={live.id} />}
      <p className="px-2 text-center text-muted-foreground">{QUIPS[(live.number * 7 + live.subRound) % QUIPS.length]}</p>
      {state.isHost ? (
        <VotePanel key={`${live.id}-${live.subRound}`} state={state} live={live} refresh={refresh} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Suspects</CardTitle>
            <CardDescription>Give your clues, then vote out loud. {votedOutPerVote(state.players.length) === 1 ? "You get one shot at it." : "Two go each time."}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {state.players.map((p) => (
              <PlayerTile key={p.id} id={p.id} name={p.name} out={live.eliminatedIds.includes(p.id)} you={p.id === state.me?.id} />
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
