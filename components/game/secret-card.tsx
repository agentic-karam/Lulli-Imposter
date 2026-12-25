"use client";

import { useCallback, useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/client/api";
import type { CardView } from "@/lib/game/types";
import { Mascot } from "./mascot";

/** Mount with a key per round. The word is only in the page while a finger is down. */
export function SecretCard({ code, roundId }: { code: string; roundId: string }) {
  const [card, setCard] = useState<CardView | null>(null);
  const [held, setHeld] = useState(false);
  const hide = useCallback(() => setHeld(false), []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const load = async () => {
      const got = await api<{ card: CardView | null }>(`/api/games/${code}/card`).catch(() => null);
      if (stopped) return;
      if (got?.card?.roundId === roundId) setCard(got.card);
      else timer = setTimeout(load, 1000);
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [code, roundId]);

  useEffect(() => {
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [hide]);

  if (!card) return <Skeleton className="h-64 rounded-xl" aria-label="Dealing your card" />;
  if (card.locked)
    return (
      <div className="glass flex h-64 flex-col items-center justify-center gap-2 rounded-xl p-6 text-center">
        <p className="font-display text-2xl font-semibold">Welcome back!</p>
        <p className="text-muted-foreground">You switched browsers, so this round&apos;s card stays hidden. You can still vote, and your next card works as normal.</p>
      </div>
    );

  // Both roles share one layout and colour, so a glance from across the table gives nothing away.
  const imposter = card.role === "imposter";
  return (
    <button
      type="button"
      data-testid="card"
      aria-label="Press and hold to see your card"
      className="hold relative flex h-64 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl bg-gold p-6 text-center text-night shadow-xl transition-transform active:scale-[0.98]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setHeld(true);
      }}
      onPointerUp={hide}
      onPointerCancel={hide}
      onLostPointerCapture={hide}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setHeld(true)}
      onKeyUp={hide}
      onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
    >
      {held ? (
        <>
          <span className="text-lg font-semibold">{imposter ? "You're the imposter" : "The secret word is"}</span>
          <span className="font-display text-4xl leading-tight font-semibold break-words" data-testid="secret">{card.content}</span>
          <span className="text-sm font-medium">{imposter ? "That's the category. Blend in." : "Hint at it. Don't say it."}</span>
        </>
      ) : (
        <>
          <Mascot className="h-28 w-auto [--cap:#1c1a24]" />
          <span className="font-display text-2xl font-semibold">Press and hold to peek</span>
          <span className="text-sm font-medium">Let go to hide it again</span>
        </>
      )}
    </button>
  );
}
