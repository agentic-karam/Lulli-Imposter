import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { attachDatabasePool } from "@vercel/functions";
import ws from "ws";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function configureDriver() {
  neonConfig.webSocketConstructor = ws;
  // Local Postgres only, through scripts/ws-proxy.ts. Unset everywhere else.
  const proxy = process.env.LOCAL_WS_PROXY;
  if (proxy) {
    neonConfig.wsProxy = (host, port) => `${proxy}/?address=${host}:${port}`;
    neonConfig.useSecureWebSocket = false;
    neonConfig.pipelineTLS = false;
    neonConfig.pipelineConnect = false;
  }
}

/** The Neon WebSocket driver: unlike the HTTP one, it supports interactive transactions. */
export function connect(url: string) {
  configureDriver();
  const pool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 10_000 });
  pool.on("error", (e: Error) => console.error("db pool error", e.message));
  if (process.env.VERCEL) attachDatabasePool(pool);
  return { pool, db: drizzle({ client: pool, schema }) as Db };
}

let cached: Db | undefined;
export function getDb(): Db {
  if (!cached) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    cached = connect(url).db;
  }
  return cached;
}
