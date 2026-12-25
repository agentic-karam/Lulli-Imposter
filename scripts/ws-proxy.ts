/** Dev only: lets the Neon WebSocket driver talk to a local Postgres. */
import net from "node:net";
import { WebSocketServer } from "ws";

const port = Number(process.env.PORT ?? 5488);
new WebSocketServer({ port, host: "127.0.0.1" }).on("connection", (socket) => {
  const pg = net.connect(5432, "127.0.0.1");
  socket.on("message", (data) => pg.write(data as Buffer));
  pg.on("data", (data) => socket.send(data));
  socket.on("close", () => pg.destroy());
  pg.on("close", () => socket.close());
  pg.on("error", () => socket.close());
});
console.log(`ws proxy on ${port}`);
