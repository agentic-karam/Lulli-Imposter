"use client";

import { Mascot } from "@/components/game/mascot";
import { Page } from "@/components/game/shell";
import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <Page className="justify-center text-center">
      <Mascot className="mx-auto h-32 w-auto" />
      <h1 className="text-3xl">Something fell off the tree</h1>
      <p className="text-muted-foreground">Your seat is safe. Reload to jump back in.</p>
      <Button size="lg" onClick={() => location.reload()}>Reload</Button>
    </Page>
  );
}
