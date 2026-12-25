/**
 * Local server for development and tests. Vercel performs the WebSocket upgrade in
 * production (app/api/games/[code]/ws); plain Next.js can't, so this does it locally
 * with the same authorisation and the same hub.
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";

const port = Number(process.env.PORT ?? 3000);
// Next.js adds its own "upgrade" listener to httpServer and closes sockets it doesn't know.
// Giving it an idle server leaves the real one to the handler below.
const app = next({ dev: process.env.NODE_ENV !== "production", port, httpServer: createServer() });

async function main() {
  await app.prepare();
  // Loaded late: next/server needs globals that prepare() sets up.
  const { NextRequest } = await import("next/server");
  const { authorizeSocket } = await import("./lib/realtime/authorize");
  const { attach } = await import("./lib/realtime/hub");
  const handle = app.getRequestHandler();
  const nextUpgrade = app.getUpgradeHandler();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const server = createServer((req, res) => void handle(req, res));
  server.on("upgrade", async (req, socket, head) => {
    const code = /^\/api\/games\/([A-Za-z]+)\/ws$/.exec(req.url ?? "")?.[1];
    if (!code) return void nextUpgrade(req, socket, head);
    try {
      const headers = new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)] as [string, string]));
      const gameId = await authorizeSocket(new NextRequest(`http://${req.headers.host}${req.url}`, { headers }), code);
      wss.handleUpgrade(req, socket, head, (ws) => attach(ws, gameId));
    } catch {
      socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    }
  });
  server.listen(port, () => console.log(`Ready on http://localhost:${port}`));
}
void main();
