import { Client } from "@neondatabase/serverless";
import type { WebSocket } from "ws";
import { configureDriver } from "@/lib/db";
import { CHANNEL } from "@/lib/game/service";

/**
 * Live updates. Sockets carry one message, "changed", and each phone then re-fetches its
 * own authorised view over HTTP. No game data ever travels through here.
 *
 * Phones in one game can land on different server instances, so each instance LISTENs on
 * Postgres and every write NOTIFYs. The connection is dropped when the last phone leaves.
 */
const rooms = new Map<string, Set<WebSocket>>();
const alive = new WeakSet<WebSocket>();
let listener: Client | null = null;
let connecting = false;
let retryMs = 500;
let timer: ReturnType<typeof setInterval> | undefined;

const CHANGED = JSON.stringify({ type: "changed" });
const PONG = JSON.stringify({ type: "pong" });
const HEARTBEAT_MS = 25_000;

function send(ws: WebSocket, message: string) {
  if (ws.readyState === ws.OPEN) ws.send(message, () => {});
}
function broadcast(gameId?: string) {
  const targets = gameId ? [rooms.get(gameId) ?? []] : rooms.values();
  for (const room of targets) for (const ws of room) send(ws, CHANGED);
}

/** LISTEN needs a direct connection: a transaction pooler would drop the subscription. */
function directUrl() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL?.replace("-pooler.", ".");
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

async function listen() {
  if (listener || connecting || !rooms.size) return;
  connecting = true;
  configureDriver();
  const client = new Client(directUrl());
  let lost = false;
  const drop = () => {
    if (lost) return;
    lost = true;
    if (listener === client) listener = null;
    client.end().catch(() => {});
    if (rooms.size) setTimeout(() => void listen(), retryMs);
    retryMs = Math.min(retryMs * 2, 10_000);
  };
  client.on("error", drop);
  client.on("end", drop);
  client.on("notification", (n: { payload?: string }) => broadcast(n.payload));
  try {
    await client.connect();
    await client.query(`listen ${CHANNEL}`);
    if (lost) return;
    listener = client;
    retryMs = 500;
    broadcast(); // Anything sent while we were deaf is gone, so have everyone re-fetch.
  } catch (e) {
    console.error("listen failed", e instanceof Error ? e.message : e);
    drop();
  } finally {
    connecting = false;
    if (!rooms.size) shutdown();
  }
}

function shutdown() {
  clearInterval(timer);
  timer = undefined;
  const client = listener;
  listener = null;
  client?.end().catch(() => {});
}

function beat() {
  // Keeps Neon awake during the party and notices a dead listener.
  const client = listener;
  if (client)
    client.query("select 1").catch(() => {
      if (listener === client) listener = null;
      void listen();
    });
  else void listen();
  for (const room of rooms.values())
    for (const ws of room) {
      if (!alive.has(ws)) ws.terminate();
      else {
        alive.delete(ws);
        ws.ping();
      }
    }
}

export function attach(ws: WebSocket, gameId: string) {
  const room = rooms.get(gameId) ?? new Set();
  rooms.set(gameId, room.add(ws));
  alive.add(ws);
  ws.on("pong", () => alive.add(ws));
  ws.on("message", () => {
    alive.add(ws);
    send(ws, PONG);
  });
  ws.on("error", () => ws.terminate());
  ws.on("close", () => {
    room.delete(ws);
    if (!room.size && rooms.get(gameId) === room) rooms.delete(gameId);
    if (!rooms.size) shutdown();
  });
  timer ??= setInterval(beat, HEARTBEAT_MS);
  void listen();
  send(ws, CHANGED); // Covers whatever happened between the last fetch and this socket.
}
