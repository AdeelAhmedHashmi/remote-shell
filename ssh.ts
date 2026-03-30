import { WebSocketServer, WebSocket } from "ws";
import pty from "node-pty";

const PORT = Number(process.env.PORT) || 8080;
const wss = new WebSocketServer({ port: PORT });

console.log(`[remote-shell] server listening on port ${PORT}`);

wss.on("connection", (ws: WebSocket) => {
  console.log("[remote-shell] client connected");

  // ── Spawn a dedicated pty per client ───────────────────────────────────────
  const shell = process.platform === "win32" ? "powershell.exe" : "bash";

  const ptyProcess = pty.spawn(shell, [], {
    name: "xterm-256color",   // richer colour support than xterm-color
    cols: process.stdout.columns || 120,
    rows: process.stdout.rows || 40,
    cwd: process.env.HOME ?? process.cwd(),
    env: process.env as Record<string, string>,
  });

  // ── pty output → WebSocket ─────────────────────────────────────────────────
  const dataSub = ptyProcess.onData((data: string) => {
    // Only send if the socket is still open
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  });

  // ── WebSocket messages → pty input ────────────────────────────────────────
  ws.on("message", (raw: Buffer | string) => {
    // node-pty.write() strictly requires a *string*.
    // When ws receives binary frames it gives us a Buffer; always coerce.
    const msg = typeof raw === "string" ? raw : raw.toString("utf8");

    try {
      const parsed = JSON.parse(msg);
      if (parsed.type === "resize" && parsed.cols && parsed.rows) {
        ptyProcess.resize(
          Math.max(1, Math.floor(parsed.cols)),
          Math.max(1, Math.floor(parsed.rows))
        );
      }
      // Ignore any other structured messages (e.g. future control frames)
    } catch {
      // Not JSON → treat as raw terminal input
      ptyProcess.write(msg);
    }
  });

  // ── Heartbeat: respond to pings so the client knows we're alive ───────────
  ws.on("ping", () => {
    if (ws.readyState === WebSocket.OPEN) ws.pong();
  });

  // ── Cleanup on disconnect ─────────────────────────────────────────────────
  ws.on("close", () => {
    console.log("[remote-shell] client disconnected");
    dataSub.dispose();
    try {
      ptyProcess.kill();
    } catch {
      // already dead — ignore
    }
  });

  ws.on("error", (err) => {
    console.error("[remote-shell] WebSocket error:", err.message);
    dataSub.dispose();
    try {
      ptyProcess.kill();
    } catch {
      // already dead — ignore
    }
  });
});

// ── Graceful server shutdown ───────────────────────────────────────────────
process.on("SIGINT", () => {
  console.log("\n[remote-shell] shutting down…");
  wss.close(() => process.exit(0));
});
