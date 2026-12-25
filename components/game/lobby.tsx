"use client";

import { Check, Copy, Minus, Plus, Share2, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { titleAt } from "@/lib/client/funny";
import { MAX_ROUNDS, maxRounds, MIN_PLAYERS } from "@/lib/game/limits";
import type { GameState } from "@/lib/game/types";
import { Avatar } from "./shell";
import { useAction } from "./use-action";


function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/g/${code}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Press and hold the link instead.");
    }
  }
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl bg-gold p-5 text-night" aria-label="Invite">
      <div className="rounded-lg bg-white p-3">
        <QRCodeSVG value={url} size={184} title={`Join game ${code}`} />
      </div>
      <p className="font-display text-4xl font-semibold tracking-[0.2em]" data-testid="code">{code}</p>
      <p className="text-center text-sm break-all select-text">{url}</p>
      <div className="flex w-full gap-2">
        <Button className="flex-1 bg-night text-white hover:bg-night/90" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        {"share" in navigator && (
          <Button className="flex-1 bg-night text-white hover:bg-night/90" onClick={() => navigator.share({ title: "Lulli Imposter", url }).catch(() => {})}>
            <Share2 /> Share
          </Button>
        )}
      </div>
    </section>
  );
}

function StartControls({ state, refresh }: { state: GameState; refresh: () => Promise<void> }) {
  const count = state.players.length;
  const [wanted, setWanted] = useState(MAX_ROUNDS);
  const max = Math.max(1, maxRounds(count));
  const rounds = Math.min(wanted, max);
  const { run, busy } = useAction(refresh);
  const missing = MIN_PLAYERS - count;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Rounds</CardTitle>
        <CardDescription>Someone different is the imposter every round, so it&apos;s up to one round per player, and 8 at most.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Button variant="secondary" size="icon" aria-label="Fewer rounds" disabled={rounds <= 1} onClick={() => setWanted(rounds - 1)}><Minus /></Button>
          <output className="font-display text-5xl font-semibold tabular-nums" aria-label="Number of rounds">{rounds}</output>
          <Button variant="secondary" size="icon" aria-label="More rounds" disabled={rounds >= max} onClick={() => setWanted(rounds + 1)}><Plus /></Button>
        </div>
        <Button size="lg" disabled={busy || missing > 0} onClick={() => run(`/api/games/${state.game.code}/start`, { totalRounds: rounds })}>
          {busy ? "Dealing…" : missing > 0 ? `Need ${missing} more player${missing > 1 ? "s" : ""}` : "Start game"}
        </Button>
        <p className="text-sm text-muted-foreground">Starting locks the lobby, so check everyone is in.</p>
      </CardContent>
    </Card>
  );
}

export function Lobby({ state, refresh }: { state: GameState; refresh: () => Promise<void> }) {
  const { run, busy } = useAction(refresh);
  return (
    <>
      <Invite code={state.game.code} />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{state.players.length === 0 ? "Nobody here yet" : `${state.players.length} in the room`}</CardTitle>
          {!state.isHost && <CardDescription>The host starts the game when everyone is in.</CardDescription>}
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2" data-testid="players">
            {state.players.map((p, seat) => (
              <li key={p.id} className="flex min-h-14 animate-pop items-center gap-3 rounded-lg bg-muted py-1 pr-1 pl-3">
                <Avatar id={p.id} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">
                    {p.name}
                    {p.id === state.me?.id && " (you)"}
                    {p.isHost && <span className="ml-2 text-sm font-medium text-muted-foreground">Host</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{titleAt(seat)}</p>
                </div>
                {state.isHost && p.id !== state.me?.id && (
                  <Button variant="ghost" size="icon" aria-label={`Remove ${p.name}`} disabled={busy} onClick={() => run(`/api/games/${state.game.code}/remove`, { playerId: p.id })}>
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      {state.isHost && <StartControls state={state} refresh={refresh} />}
    </>
  );
}
