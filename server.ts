import { WebSocketServer, WebSocket } from "ws";
import pty from "node-pty";

const PORT = Number(process.env.PORT) || 8080;
const PASSWORD = process.env.REMOTE_SHELL_PASSWORD;

if (!PASSWORD) {
  throw new Error("REMOTE_SHELL_PASSWORD must be set before starting the server");
}

const wss = new WebSocketServer({ port: PORT });

console.log(`[remote-shell] server listening on port ${PORT}`);

wss.on("connection", (ws: WebSocket, req) => {
  console.log("[remote-shell] client connected");
  const token = req.headers["authorization"]?.split(" ")[1]
  if (!token || token !== PASSWORD) {
    ws.send("unauthorized")
    ws.close()
    return;
  }

  const shell = process.platform === "win32" ? "powershell.exe" : "bash";

  const ptyProcess = pty.spawn(shell, [], {
    name: "xterm-256color",   // richer colour support than xterm-color
    cols: process.stdout.columns || 120,
    rows: process.stdout.rows || 40,
    cwd: process.env.HOME ?? process.cwd(),
    env: Object.fromEntries(
      Object.entries(process.env).filter(
        (entry): entry is [string, string] =>
          entry[0] !== "REMOTE_SHELL_PASSWORD" && entry[1] !== undefined
      )
    ),
  });

  const dataSub = ptyProcess.onData((data: string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  });

  ws.on("message", (raw: Buffer | string) => {
    const msg = typeof raw === "string" ? raw : raw.toString("utf8");

    try {
      const parsed = JSON.parse(msg);
      if (parsed.type === "resize" && parsed.cols && parsed.rows) {
        ptyProcess.resize(
          Math.max(1, Math.floor(parsed.cols)),
          Math.max(1, Math.floor(parsed.rows))
        );
      }
    } catch {
      ptyProcess.write(msg);
    }
  });

  ws.on("ping", () => {
    if (ws.readyState === WebSocket.OPEN) ws.pong();
  });

  ws.on("close", () => {
    console.log("[remote-shell] client disconnected");
    dataSub.dispose();
    try {
      ptyProcess.kill();
    } catch {
    }
  });

  ws.on("error", (err) => {
    console.error("[remote-shell] WebSocket error:", err.message);
    dataSub.dispose();
    try {
      ptyProcess.kill();
    } catch {
    }
  });
});

process.on("SIGINT", () => {
  console.log("\n[remote-shell] shutting down…");
  wss.close(() => process.exit(0));
});
