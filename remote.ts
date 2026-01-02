import WebSocket from "ws";
import readline from "node:readline/promises";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const url = await rl.question("enter your remote server url: ");
const ws = new WebSocket(url);

process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding("utf8");

process.stdin.on("data", (key) => {
  ws.send(key);
  if (key === "\u0003") process.exit();
});

process.stdout.on("resize", () => {
  ws.send(
    JSON.stringify({
      type: "resize",
      cols: process.stdout.columns,
      rows: process.stdout.rows,
    }),
  );
});

ws.on("message", (data) => {
  process.stdout.write(data.toString());
});

ws.on("open", () => {
  console.log("Connected to remote shell\n");
});

ws.on("close", () => {
  console.log("\nDisconnected from server");
  process.exit(0);
});

ws.on("error", (err) => {
  console.error("WebSocket error:", err.message);
});
