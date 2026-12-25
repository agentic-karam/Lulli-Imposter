import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import type { Db } from "@/lib/db";
import { players } from "@/lib/db/schema";

// Hardcoded on purpose for a one-night party app. Host access never reveals live secrets.
const HOST_EMAIL = "admin123";
const HOST_PASSWORD = "admin123";
export const HOST_COOKIE = "lulli_host";
const HOST_MAX_AGE = 60 * 60 * 24 * 2;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return value;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");
const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

export const checkHostLogin = (email: string, password: string) =>
  [same(email, HOST_EMAIL), same(password, HOST_PASSWORD)].every(Boolean);

export function createHostToken(now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ role: "host", exp: now + HOST_MAX_AGE * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function isHostToken(token: string | undefined, now = Date.now()) {
  const [payload, signature, ...rest] = token?.split(".") ?? [];
  if (!payload || !signature || rest.length || !same(signature, sign(payload))) return false;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  return data.role === "host" && data.exp > now;
}

export const isHostRequest = (req: NextRequest) => isHostToken(req.cookies.get(HOST_COOKIE)?.value);

const cookieOptions = (req: NextRequest, maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol).startsWith("https"),
  path: "/",
  maxAge,
});

export const setHostCookie = (req: NextRequest, res: NextResponse) =>
  res.cookies.set(HOST_COOKIE, createHostToken(), cookieOptions(req, HOST_MAX_AGE));
export const clearHostCookie = (req: NextRequest, res: NextResponse) =>
  res.cookies.set(HOST_COOKIE, "", cookieOptions(req, 0));

export const playerCookie = (code: string) => `lulli_player_${code.toUpperCase()}`;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newPlayerToken = () => randomBytes(32).toString("base64url");
export const setPlayerCookie = (req: NextRequest, res: NextResponse, code: string, token: string) =>
  res.cookies.set(playerCookie(code), token, cookieOptions(req, 60 * 60 * 24 * 30));

export async function currentPlayer(db: Db, req: NextRequest, game: { id: string; code: string }) {
  const token = req.cookies.get(playerCookie(game.code))?.value;
  if (!token) return null;
  const [player] = await db
    .select()
    .from(players)
    .where(and(eq(players.gameId, game.id), eq(players.tokenHash, hashToken(token))));
  return player ?? null;
}
