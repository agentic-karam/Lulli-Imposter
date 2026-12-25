"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mascot } from "@/components/game/mascot";
import { Page } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const ready = code.length === 5;
  return (
    <Page className="justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <Mascot className="h-44 w-auto origin-top animate-sway" />
        <h1 className="text-4xl">Someone here is faking it</h1>
        <p className="text-lg text-muted-foreground">Everyone gets the secret word, except one. Find them, or be them.</p>
      </div>
      <Card>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (ready) router.push(`/g/${code}`);
            }}
          >
            <Label htmlFor="code">Game code</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5))} placeholder="ABCDE" autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" className="text-center font-display text-2xl tracking-[0.3em]" />
            <Button size="lg" disabled={!ready}>Join game</Button>
          </form>
        </CardContent>
      </Card>
      <Button variant="ghost" asChild><Link href="/host">I&apos;m the host</Link></Button>
    </Page>
  );
}
