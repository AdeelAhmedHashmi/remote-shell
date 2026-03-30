import WebSocket from "ws";
import readline from "node:readline/promises";

async function main() {
  // ── 1. Get server URL ───────────────────────────────────────────────────────
  // Prefer CLI arg to avoid readline/stdin interference entirely.
  // Usage:  remote-shell.exe ws://shell.suffah.buzz
  let url = process.argv[2];

  if (!url) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    url = await rl.question("Enter your remote server URL (e.g. ws://host:8080): ");
    rl.close();
    // Give readline one tick to finish internal cleanup before we seize stdin.
    await new Promise((r) => setTimeout(r, 50));
  }

  // ── 2. Raw mode AFTER readline is fully gone ────────────────────────────────
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");

  // ── 3. Connection state ─────────────────────────────────────────────────────
  let ws: WebSocket;
  let heartbeatTimer: NodeJS.Timeout | null = null;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let intentionalClose = false;
  const RECONNECT_DELAY_MS = 3_000;
  const HEARTBEAT_INTERVAL_MS = 20_000;
  let missedPong = false;

  function clearHeartbeat() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  }

  function startHeartbeat(socket: WebSocket) {
    clearHeartbeat();
    missedPong = false;
    heartbeatTimer = setInterval(() => {
      if (missedPong) {
        process.stdout.write("\r\n[remote-shell] heartbeat timeout, reconnecting…\r\n");
        socket.terminate();
        return;
      }
      missedPong = true;
      socket.ping();
    }, HEARTBEAT_INTERVAL_MS);
  }

  function sendResize() {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "resize",
        cols: process.stdout.columns,
        rows: process.stdout.rows,
      }));
    }
  }

  // ── 4. Connect / reconnect ──────────────────────────────────────────────────
  function connect() {
    process.stdout.write(`[remote-shell] connecting to ${url}…\r\n`);
    ws = new WebSocket(url);

    ws.on("open", () => {
      process.stdout.write("[remote-shell] connected\r\n");
      sendResize();
      startHeartbeat(ws);
    });

    ws.on("pong", () => { missedPong = false; });

    ws.on("message", (data) => {
      process.stdout.write(data.toString());
    });

    ws.on("close", (code, reason) => {
      clearHeartbeat();
      if (intentionalClose) {
        process.stdout.write("\r\n[remote-shell] disconnected\r\n");
        process.exit(0);
      }
      const why = reason?.toString() || `code ${code}`;
      process.stdout.write(`\r\n[remote-shell] lost connection (${why}) — retrying in ${RECONNECT_DELAY_MS / 1000}s…\r\n`);
      reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
    });

    ws.on("error", (err: NodeJS.ErrnoException) => {
      const detail = err.message || err.code || err.syscall || String(err);
      process.stdout.write(`\r\n[remote-shell] error: ${detail}\r\n`);
    });
  }

  // ── 5. stdin → WebSocket ────────────────────────────────────────────────────
  process.stdin.on("data", (key: string) => {
    if (key === "\u0003") {
      intentionalClose = true;
      clearHeartbeat();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      process.exit(0);
    }
    if (ws?.readyState === WebSocket.OPEN) ws.send(key);
  });

  // ── 6. Terminal resize → WebSocket ─────────────────────────────────────────
  process.stdout.on("resize", sendResize);

  // ── 7. Go ───────────────────────────────────────────────────────────────────
  connect();
}

main();
