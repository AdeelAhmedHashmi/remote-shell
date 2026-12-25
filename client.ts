import WebSocket from "ws";
import readline from "node:readline/promises";
import process from "node:process";

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  // Prompt server URL
  let url = process.argv[2];
  if (!url) {
    url = await rl.question("Enter your remote server URL (e.g. ws://host:8080): ");
  }

  // Prompt password (hidden)
  const password = await rl.question("Enter server password: ");

  rl.close(); // close AFTER all prompts
  await new Promise((r) => setTimeout(r, 50)); // small delay

  // Enable raw input for real-time shell input
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");

  let ws: WebSocket;
  let heartbeatTimer: NodeJS.Timeout | null = null;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let intentionalClose = false;
  const RECONNECT_DELAY_MS = 3_000;
  const HEARTBEAT_INTERVAL_MS = 20_000;
  let missedPong = false;

  function clearHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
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
      ws.send(
        JSON.stringify({
          type: "resize",
          cols: process.stdout.columns,
          rows: process.stdout.rows,
        })
      );
    }
  }

  function connect() {
    process.stdout.write(`[remote-shell] connecting to ${url}…\r\n`);
    ws = new WebSocket(url, {
      headers: {
        authorization: "bearer " + password,
      },
    });

    ws.on("open", () => {
      process.stdout.write("[remote-shell] connected\r\n");
      sendResize();
      startHeartbeat(ws);
    });

    ws.on("pong", () => {
      missedPong = false;
    });

    ws.on("message", (data) => {
      if (data.toString() === "unauthorized") {
        process.stdout.write("unauthorized request!")
        process.exit(0)
      }
      process.stdout.write(data.toString());
    });

    ws.on("close", (code, reason) => {
      clearHeartbeat();
      if (intentionalClose) {
        process.stdout.write("\r\n[remote-shell] disconnected\r\n");
        process.exit(0);
      }
      const why = reason?.toString() || `code ${code}`;
      process.stdout.write(
        `\r\n[remote-shell] lost connection (${why}) — retrying in ${RECONNECT_DELAY_MS / 1000
        }s…\r\n`
      );
      reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
    });

    ws.on("error", (err: NodeJS.ErrnoException) => {
      const detail = err.message || err.code || err.syscall || String(err);
      process.stdout.write(`\r\n[remote-shell] error: ${detail}\r\n`);
    });
  }

  process.stdin.on("data", (key: string) => {
    if (key === "\u0004") {
      // Ctrl+D
      intentionalClose = true;
      clearHeartbeat();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      process.exit(0);
    }
    if (ws?.readyState === WebSocket.OPEN) ws.send(key);
  });

  process.stdout.on("resize", sendResize);

  connect();
}

main();