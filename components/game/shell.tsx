"use client";

import { Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { createContext, useContext } from "react";
import { Button } from "@/components/ui/button";
import { avatarAt } from "@/lib/client/funny";
import { cn } from "@/lib/utils";
import { Mascot } from "./mascot";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun className="hidden size-5 dark:block" />
      <Moon className="size-5 dark:hidden" />
    </Button>
  );
}

export function Page({ children, right, className }: { children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-[env(safe-area-inset-top)]">
      <header className="flex h-16 items-center justify-between">
        <Link href="/" className="flex h-12 items-center gap-2 font-display text-lg font-semibold">
          <Mascot className="h-9 w-auto" />
          Lulli Imposter
        </Link>
        <div className="flex items-center">
          {right}
          <ThemeToggle />
        </div>
      </header>
      <main className={cn("flex flex-1 flex-col gap-4 pb-8", className)}>{children}</main>
    </div>
  );
}

/** Player ids in join order. Gives everyone their own avatar. */
export const Seats = createContext<string[]>([]);

export function Avatar({ id, className }: { id: string; className?: string }) {
  const seat = useContext(Seats).indexOf(id);
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xl", className)}>
      {avatarAt(seat)}
    </span>
  );
}
