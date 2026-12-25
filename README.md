
# Remote Shell

A lightweight WebSocket-based remote terminal built with Node.js and TypeScript. The server creates a platform shell (`bash` on Linux/macOS or `PowerShell` on Windows), and the client provides an interactive terminal session over a WebSocket connection.

## Features

- Interactive remote shell
- Real-time terminal input and output
- Automatic terminal resize synchronization
- WebSocket heartbeat and reconnection
- Bearer-token authentication
- Executable builds for Windows, Linux, and Linux ARM64

## Requirements

- Node.js 20 or newer
- npm
- A C++ build environment may be required for native `node-pty` dependencies

## Installation

```bash
git clone https://github.com/AdeelAhmedHashmi/remote-shell.git
cd remote-shell
npm install
```

## Start the Server

Start the server on the default port (`8080`):

```bash
REMOTE_SHELL_PASSWORD='replace-with-a-strong-secret' npm run server
```

On PowerShell:

```bash
$env:REMOTE_SHELL_PASSWORD = "replace-with-a-strong-secret"
npm run server
```

`REMOTE_SHELL_PASSWORD` is required. To use another port, also set `PORT` (for example, `PORT=3000` before `npm run server` on Linux/macOS).

## Start the Client

Pass the server URL as the first argument:

```bash
npm run client -- ws://192.168.1.50:8080
```

Alternatively, start the client without a URL and enter it when prompted:

```bash
npm run client
```

The client prompts for:

1. Remote server URL
2. Server password

Example URL:

```text
ws://server-host:8080
```

## Authentication

Set the server's `REMOTE_SHELL_PASSWORD` environment variable before starting it. The server exits with an error if this variable is missing. The client asks for the password when it starts; enter the same value configured on the server.

The client sends the entered password as a bearer authorization header:

```text
Authorization: Bearer <password>
```

> **Security notice:** The default connection is unencrypted `ws://`. Do not expose this project directly to the public internet. Use TLS (`wss://`) through a reverse proxy before deployment.

## Precautions

- Do not run the server on a public network without firewall restrictions.
- The server currently grants shell access to authenticated clients. Treat every connection as a privileged remote session.
- Use a strong, unique password and keep it out of source control and logs.
- Use HTTPS/TLS and a secure reverse proxy so clients connect through `wss://` instead of plain `ws://`.
- Restrict the server port to trusted IP addresses or a private network/VPN.
- Keep the host system and npm dependencies updated.
- Avoid running the server as `root` or an administrator account.
- Do not expose environment variables, credentials, private keys, or host file contents through remote shell sessions.
- Stop the server immediately if unauthorized activity is detected.

## Controls

- Type normally to send commands to the remote shell.
- Terminal dimensions are synchronized when the client terminal is resized.
- Press `Ctrl+D` to disconnect the client.
- Press `Ctrl+C` in the server terminal to shut down the server.

## Connection Behavior

The client:

- Sends a WebSocket ping every 20 seconds
- Reconnects every 3 seconds after an unexpected disconnection
- Displays connection and authentication errors
- Repeatedly retries unauthorized or unavailable connections unless manually closed

## Build Executables

Build the bundled client and all configured executables:

```bash
npm run build
```

Or run an individual build:

```bash
npm run build:bundle
npm run build:win
npm run build:linux
npm run build:arm64
```

Generated files are written to `dist/`:

```text
dist/client.cjs
dist/shell.exe
dist/shell
dist/shell-arm64
```

## Project Files

| File | Description |
|---|---|
| `server.ts` | WebSocket server and remote shell process |
| `client.ts` | Interactive terminal client |
| `package.json` | npm scripts and dependencies |
| `dist/` | Generated bundles and executables |

## Usage Example

Start the server on the host machine:

```bash
REMOTE_SHELL_PASSWORD='replace-with-a-strong-secret' npm run server
```

Connect from another machine:

```bash
npm run client -- ws://192.168.1.50:8080
```

Enter the configured server password when prompted.

## License

MIT
