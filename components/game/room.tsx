"use client";

import { Gamepad2, History as HistoryIcon, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LiveGame, type Snapshot } from "@/lib/client/live-game";
import type { GameState } from "@/lib/game/types";
import { JoinForm, JoinScreen } from "./join-form";
import { Lobby } from "./lobby";
import { Mascot } from "./mascot";
import { History, Leaderboard, NewGameButton, RoundOver } from "./results";
import { LiveRound } from "./round";
import { Page, Seats } from "./shell";

const EMPTY: Snapshot = { view: null, notFound: false, link: "catching-up" };

const LINK = {
  live: { dot: "bg-mint", text: "Live" },
  "catching-up": { dot: "bg-gold", text: "Syncing" },
  offline: { dot: "bg-primary", text: "Offline" },
};
function LinkStatus({ link }: { link: Snapshot["link"] }) {
  return (
    <span className="flex items-center gap-2 px-2 text-sm font-medium" role="status" data-testid="link" data-link={link}>
      <span className={`size-2.5 rounded-full ${LINK[link].dot}`} />
      {LINK[link].text}
    </span>
  );
}

/** Says so when somebody's seat moves to a new browser. */
function useSeatMoves(state: GameState | null) {
  const seen = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!state) return;
    for (const p of state.players) {
      const before = seen.current?.get(p.id);
      if (before !== undefined && p.seatMoves > before && p.id !== state.me?.id) toast(`${p.name} is back, on a different browser.`, { duration: 8000 });
    }
    seen.current = new Map(state.players.map((p) => [p.id, p.seatMoves]));
  }, [state]);
}

function Play({ state, refresh }: { state: GameState; refresh: () => Promise<void> }) {
  if (state.game.status === "lobby")
    return (
      <>
        {!state.me && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Take your own seat</CardTitle>
              <CardDescription>You&apos;re hosting and playing, so join like everyone else.</CardDescription>
            </CardHeader>
            <CardContent><JoinForm code={state.game.code} onJoined={refresh} /></CardContent>
          </Card>
        )}
        <Lobby state={state} refresh={refresh} />
      </>
    );
  if (!state.live) return <RoundOver state={state} refresh={refresh} />;
  return (
    <>
      <LiveRound state={state} live={state.live} refresh={refresh} />
      {state.isHost && <NewGameButton state={state} quiet />}
    </>
  );
}

export function Room({ code }: { code: string }) {
  const [game] = useState(() => new LiveGame(code));
  const { view, notFound, link } = useSyncExternalStore(game.subscribe, game.getSnapshot, () => EMPTY);
  const state = view?.access === "member" ? view.state : null;
  const [hadSeat, setHadSeat] = useState(false);
  if (state?.me && !hadSeat) setHadSeat(true);
  useSeatMoves(state);
  // A new round or result starts at the top, wherever the thumb had scrolled to.
  const phase = state && `${state.lastSeq}-${state.live ? "live" : "over"}`;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  if (notFound)
    return (
      <Page className="justify-center text-center">
        <Mascot className="mx-auto h-32 w-auto" />
        <h1 className="text-3xl">No party here</h1>
        <p className="text-muted-foreground">There&apos;s no game with the code {code}. Check it with your host.</p>
        <Button size="lg" asChild><Link href="/">Enter another code</Link></Button>
      </Page>
    );
  if (!view)
    return (
      <Page right={<LinkStatus link={link} />}>
        {link === "offline" && <p role="alert" className="glass rounded-lg p-4">Can&apos;t reach the game. Trying again…</p>}
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </Page>
    );
  if (!state && view.access === "guest")
    return (
      <Page>
        <Seats value={view.game.seats.map((s) => s.id)}><JoinScreen game={view.game} onJoined={game.refresh} moved={hadSeat} /></Seats>
      </Page>
    );
  if (!state) return null;

  return (
    <Seats value={state.players.map((p) => p.id)}>
    <Page right={<LinkStatus link={link} />} className="pb-[calc(7rem+env(safe-area-inset-bottom))]">
      {link === "offline" && <p role="alert" className="glass rounded-lg p-4 font-medium">You&apos;re offline. Your seat is safe, and this catches up by itself.</p>}
      <Tabs defaultValue="play">
        <TabsContent value="play" className="flex flex-col gap-4"><Play state={state} refresh={game.refresh} /></TabsContent>
        <TabsContent value="leaders"><Leaderboard state={state} /></TabsContent>
        <TabsContent value="history"><History state={state} /></TabsContent>
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <TabsList className="glass h-16! w-full bg-popover/85! p-1.5">
            {[
              { value: "play", label: "Play", Icon: Gamepad2 },
              { value: "leaders", label: "Leaders", Icon: Trophy },
              { value: "history", label: "History", Icon: HistoryIcon },
            ].map(({ value, label, Icon }) => (
              <TabsTrigger key={value} value={value} className="h-full flex-col gap-0.5 text-sm">
                <Icon className="size-5" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
    </Page>
    </Seats>
  );
}
