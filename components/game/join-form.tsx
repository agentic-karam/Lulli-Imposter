"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/client/api";
import type { GuestView } from "@/lib/game/types";
import { Mascot } from "./mascot";
import { Avatar } from "./shell";

const NAME_KEY = "lulli-name";
const savedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

/** Also used inside the room, by a host who hasn't taken a seat yet. */
export function JoinForm({ code, onJoined }: { code: string; onJoined: () => Promise<void> }) {
  const [name, setName] = useState(savedName);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/games/${code}/join`, { name });
      try {
        localStorage.setItem(NAME_KEY, name.trim());
      } catch {}
      await onJoined();
    } catch (e) {
      setError((e as ApiError).message);
      await onJoined();
    }
    setBusy(false);
  }
  return (
    <form onSubmit={join} className="flex flex-col gap-3">
      <Label htmlFor="name">Your name</Label>
      <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="given-name" enterKeyHint="go" placeholder="What everyone calls you" aria-invalid={!!error} />
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button size="lg" disabled={busy || !name.trim()}>{busy ? "Joining…" : "Join game"}</Button>
    </form>
  );
}

function SeatList({ code, seats, onJoined }: { code: string; seats: GuestView["seats"]; onJoined: () => Promise<void> }) {
  const [picked, setPicked] = useState<GuestView["seats"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function rejoin() {
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/games/${code}/rejoin`, { playerId: picked.id });
      await onJoined();
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Players in this game">
        {seats.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={picked?.id === s.id}
            onClick={() => setPicked(s)}
            className="flex min-h-14 items-center gap-2 rounded-lg border-2 border-transparent bg-muted px-3 text-left font-semibold aria-pressed:border-gold aria-pressed:bg-secondary"
          >
            <Avatar id={s.id} className="size-9" />
            <span className="min-w-0 break-words">{s.name}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button size="lg" onClick={rejoin} disabled={!picked || busy}>
        {busy ? "Getting your seat back…" : picked ? `I'm ${picked.name}, let me in` : "Tap your name"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Everyone is told when a seat moves to another phone, and the card for the current round stays hidden. So no sneaking a look at someone else&apos;s.
      </p>
    </div>
  );
}

export function JoinScreen({ game, onJoined, moved }: { game: GuestView; onJoined: () => Promise<void>; moved: boolean }) {
  const [returning, setReturning] = useState(false);
  const lobby = game.status === "lobby";
  const showSeats = !lobby || returning;
  return (
    <>
      <Mascot className="mx-auto h-36 w-auto origin-top animate-sway" />
      {moved && (
        <Alert>
          <AlertDescription className="text-foreground">Your seat was opened on another phone. Not you? Take it back below.</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{showSeats ? "Which one are you?" : "Join the party"}</CardTitle>
          <CardDescription>
            {showSeats
              ? lobby
                ? "Tap your name to get your seat back."
                : "The game has started. If you were playing, tap your name to jump back in."
              : `Game ${game.code}. One phone each, no peeking.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {showSeats ? <SeatList code={game.code} seats={game.seats} onJoined={onJoined} /> : <JoinForm code={game.code} onJoined={onJoined} />}
          {lobby && game.seats.length > 0 && (
            <Button variant="ghost" onClick={() => setReturning(!returning)}>
              {returning ? "I'm new here" : "I already joined"}
            </Button>
          )}
        </CardContent>
      </Card>
    </>
  );
}
