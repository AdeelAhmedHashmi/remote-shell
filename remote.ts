import WebSocket from "ws";

// const ws = new WebSocket("ws://192.168.1.20:8080");
const ws = new WebSocket("ws://192.168.1.14:8080");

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
    })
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
