import { WebSocketServer, WebSocket } from "ws";
import pty from "node-pty";

const wss = new WebSocketServer({ port: 8080 });

wss.on("connection", (ws: WebSocket) => {
  const shell = process.platform === "win32" ? "powershell.exe" : "bash";

  const ptyProcess = pty.spawn(shell, [], {
    name: "xterm-color", // important for proper prompt rendering
    cols: 120,
    rows: 120,
    cwd: process.cwd(),
    env: process.env,
  });

  ptyProcess.onData((data) => ws.send(data));

  ws.on("message", (msg: any) => {
    try {
      const parsedData = JSON.parse(msg);
      if (parsedData.type === "resize") {
        ptyProcess.resize(parsedData.cols, parsedData.rows);
      }
    } catch (error) {
      ptyProcess.write(msg);
    }
  });

  ws.on("close", () => ptyProcess.kill());
});
