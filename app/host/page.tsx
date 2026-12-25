"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Mascot } from "@/components/game/mascot";
import { Page } from "@/components/game/shell";
import { useAction } from "@/components/game/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/client/api";

type SavedGame = { code: string; status: "lobby" | "active" | "finished"; createdAt: string; players: number };
type View = { is: "loading" } | { is: "login" } | { is: "error"; message: string } | { is: "ready"; games: SavedGame[] };
const STATUS = { lobby: "In the lobby", active: "Being played", finished: "Finished" };

function Login({ onDone }: { onDone: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Mascot className="mx-auto h-32 w-auto" />
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Host sign in</CardTitle>
          <CardDescription>You run the rounds. You don&apos;t get to see the secrets.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await api("/api/host/login", { email, password });
                await onDone();
              } catch (e) {
                setError((e as ApiError).message);
              }
              setBusy(false);
            }}
          >
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
            <Button size="lg" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}

function Games({ games, reload }: { games: SavedGame[]; reload: () => Promise<void> }) {
  const router = useRouter();
  const [requestId] = useState(() => crypto.randomUUID());
  const { run, busy } = useAction(async () => {});
  return (
    <>
      <h1 className="text-3xl">Your games</h1>
      <Button
        size="lg"
        disabled={busy}
        onClick={async () => {
          const game = await run<{ code: string }>("/api/host/games", { requestId });
          if (game) router.push(`/g/${game.code}`);
        }}
      >
        {busy ? "Setting up…" : "Create a game"}
      </Button>
      {games.length === 0 ? (
        <p className="glass rounded-xl p-6 text-center text-muted-foreground">No games yet. Create one, then share the code.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {games.map((g) => (
            <li key={g.code}>
              <Link href={`/g/${g.code}`} className="glass flex min-h-16 items-center gap-3 rounded-xl px-5 py-2">
                <span className="flex-1">
                  <span className="block font-display text-lg font-semibold tracking-widest">{g.code}</span>
                  <span className="block text-sm text-muted-foreground">
                    {STATUS[g.status]}, {g.players} player{g.players === 1 ? "" : "s"}, {new Date(g.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                </span>
                <ChevronRight className="size-5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Button variant="ghost" onClick={() => run("/api/host/logout", {}).then(reload)}>Sign out</Button>
    </>
  );
}

export default function HostPage() {
  const [view, setView] = useState<View>({ is: "loading" });
  const load = useCallback(
    () =>
      api<{ games: SavedGame[] }>("/api/host/games").then(
        ({ games }) => setView({ is: "ready", games }),
        (e: ApiError) => setView(e.status === 401 ? { is: "login" } : { is: "error", message: e.message }),
      ),
    [],
  );
  useEffect(() => void load(), [load]);
  return (
    <Page>
      {view.is === "loading" && <Skeleton className="h-64 rounded-xl" />}
      {view.is === "login" && <Login onDone={load} />}
      {view.is === "ready" && <Games games={view.games} reload={load} />}
      {view.is === "error" && (
        <div className="glass flex flex-col gap-3 rounded-xl p-6 text-center">
          <p role="alert">{view.message}</p>
          <Button onClick={load}>Try again</Button>
        </div>
      )}
    </Page>
  );
}
