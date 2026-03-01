import http from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = Number.parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const MAX_PLAYERS = 4;
const players = new Map();

function fallbackBoard() {
  return Array.from({ length: 20 }, () => Array(10).fill(0));
}

function sanitizeBoard(board) {
  if (!Array.isArray(board)) {
    return fallbackBoard();
  }

  const out = [];
  for (let y = 0; y < 20; y += 1) {
    const sourceRow = Array.isArray(board[y]) ? board[y] : [];
    const row = [];
    for (let x = 0; x < 10; x += 1) {
      const value = sourceRow[x];
      row.push(Number.isInteger(value) && value >= 0 && value <= 7 ? value : 0);
    }
    out.push(row);
  }

  return out;
}

function sanitizeState(payload) {
  const state = payload && typeof payload === "object" ? payload : {};
  return {
    board: sanitizeBoard(state.board),
    score: Number.isFinite(state.score) ? state.score : 0,
    lines: Number.isFinite(state.lines) ? state.lines : 0,
    level: Number.isFinite(state.level) ? state.level : 1,
    gameOver: Boolean(state.gameOver),
  };
}

function lobbySnapshot() {
  return Array.from(players.values()).map((player) => ({
    id: player.id,
    name: player.name,
    state: player.state,
  }));
}

await app.prepare();

const server = http.createServer((req, res) => handle(req, res));

const io = new Server(server, {
  path: "/socket.io",
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  socket.on("lobby:join", (payload) => {
    if (players.has(socket.id)) {
      return;
    }

    if (players.size >= MAX_PLAYERS) {
      socket.emit("lobby:full", { maxPlayers: MAX_PLAYERS });
      return;
    }

    const incomingName = payload && typeof payload.name === "string" ? payload.name.trim() : "";
    const name = incomingName || `Player-${socket.id.slice(0, 4)}`;

    players.set(socket.id, {
      id: socket.id,
      name,
      state: sanitizeState({}),
    });

    socket.emit("lobby:joined", { playerId: socket.id, maxPlayers: MAX_PLAYERS });
    io.emit("lobby:update", { players: lobbySnapshot(), maxPlayers: MAX_PLAYERS });
  });

  socket.on("player:state", (payload) => {
    const player = players.get(socket.id);
    if (!player) {
      return;
    }

    player.state = sanitizeState(payload);
    io.emit("lobby:update", { players: lobbySnapshot(), maxPlayers: MAX_PLAYERS });
  });

  socket.on("disconnect", () => {
    const removed = players.delete(socket.id);
    if (removed) {
      io.emit("lobby:update", { players: lobbySnapshot(), maxPlayers: MAX_PLAYERS });
    }
  });
});

server.once("error", (err) => {
  console.error(err);
  process.exit(1);
});

server.listen(port, () => {
  console.log(`> Ready on http://${hostname}:${port}`);
});
