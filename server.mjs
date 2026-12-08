import http from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = Number.parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const MAX_PLAYERS = 4;
const MIN_PLAYERS_TO_START = 2;
const COUNTDOWN_SECONDS = 3;
const RESULTS_SECONDS = 5;
const ROWS = 20;
const COLS = 10;
const MAX_CELL = 8; // 1-7 are pieces, 8 is garbage
// Lines cleared at once -> garbage rows sent to an opponent.
const ATTACK_TABLE = [0, 0, 1, 2, 4];

/**
 * rooms: Map<roomCode, Room>
 * Room = {
 *   code, hostId,
 *   phase: "waiting" | "countdown" | "playing" | "finished",
 *   matchId, countdown, winnerId,
 *   players: Map<socketId, Player>,
 *   queue: Array<{ id, name }>,     // sockets waiting for a free slot
 *   timer: NodeJS.Timeout | null,
 * }
 * Player = { id, name, inMatch, alive, place, state }
 */
const rooms = new Map();
// socketId -> roomCode (for players and queued sockets)
const socketRoom = new Map();

function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function sanitizeBoard(board) {
  if (!Array.isArray(board)) {
    return emptyBoard();
  }

  const out = [];
  for (let y = 0; y < ROWS; y += 1) {
    const sourceRow = Array.isArray(board[y]) ? board[y] : [];
    const row = [];
    for (let x = 0; x < COLS; x += 1) {
      const value = sourceRow[x];
      row.push(Number.isInteger(value) && value >= 0 && value <= MAX_CELL ? value : 0);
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

function normalizeRoomCode(raw) {
  const code = typeof raw === "string" ? raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  return code.slice(0, 12) || "PUBLIC";
}

function normalizeName(raw, socketId) {
  const name = typeof raw === "string" ? raw.trim().slice(0, 24) : "";
  return name || `Player-${socketId.slice(0, 4)}`;
}

function getOrCreateRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      hostId: null,
      phase: "waiting",
      matchId: 0,
      countdown: 0,
      winnerId: null,
      players: new Map(),
      queue: [],
      timer: null,
    };
    rooms.set(code, room);
  }
  return room;
}

function clearRoomTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function roomSnapshot(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    matchId: room.matchId,
    countdown: room.countdown,
    winnerId: room.winnerId,
    maxPlayers: MAX_PLAYERS,
    minPlayers: MIN_PLAYERS_TO_START,
    queueLength: room.queue.length,
    players: Array.from(room.players.values()).map((player) => ({
      id: player.id,
      name: player.name,
      inMatch: player.inMatch,
      alive: player.alive,
      place: player.place,
      state: player.state,
    })),
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit("room:update", roomSnapshot(room));
  room.queue.forEach((entry, index) => {
    io.to(entry.id).emit("room:queued", {
      code: room.code,
      position: index + 1,
      maxPlayers: MAX_PLAYERS,
    });
  });
}

function admit(room, socket, name) {
  room.players.set(socket.id, {
    id: socket.id,
    name,
    // Players who arrive mid-match watch until the next round.
    inMatch: false,
    alive: false,
    place: null,
    state: sanitizeState({}),
  });
  if (!room.hostId) {
    room.hostId = socket.id;
  }
  socket.join(room.code);
  socketRoom.set(socket.id, room.code);
  socket.emit("room:joined", { playerId: socket.id, code: room.code, maxPlayers: MAX_PLAYERS });
}

function admitFromQueue(room) {
  while (room.players.size < MAX_PLAYERS && room.queue.length > 0) {
    const entry = room.queue.shift();
    const queuedSocket = io.sockets.sockets.get(entry.id);
    if (queuedSocket) {
      admit(room, queuedSocket, entry.name);
    } else {
      socketRoom.delete(entry.id);
    }
  }
}

function aliveMatchPlayers(room) {
  return Array.from(room.players.values()).filter((player) => player.inMatch && player.alive);
}

function startCountdown(room) {
  clearRoomTimer(room);
  room.matchId += 1;
  room.phase = "countdown";
  room.countdown = COUNTDOWN_SECONDS;
  room.winnerId = null;
  for (const player of room.players.values()) {
    player.inMatch = true;
    player.alive = true;
    player.place = null;
    player.state = sanitizeState({});
  }
  broadcastRoom(room);

  const tick = () => {
    room.countdown -= 1;
    if (room.countdown <= 0) {
      room.timer = null;
      room.phase = "playing";
      room.countdown = 0;
      broadcastRoom(room);
      return;
    }
    broadcastRoom(room);
    room.timer = setTimeout(tick, 1000);
  };
  room.timer = setTimeout(tick, 1000);
}

function finishMatch(room, winner) {
  clearRoomTimer(room);
  room.phase = "finished";
  room.winnerId = winner ? winner.id : null;
  if (winner) {
    winner.place = 1;
  }
  broadcastRoom(room);

  room.timer = setTimeout(() => {
    room.timer = null;
    room.phase = "waiting";
    for (const player of room.players.values()) {
      player.inMatch = false;
      player.alive = false;
    }
    broadcastRoom(room);
  }, RESULTS_SECONDS * 1000);
}

function eliminate(room, player) {
  if (!player.inMatch || !player.alive) {
    return;
  }
  player.alive = false;
  player.place = aliveMatchPlayers(room).length + 1;
}

/** Ends the match if one or zero players are left standing. */
function checkForWinner(room) {
  if (room.phase !== "playing" && room.phase !== "countdown") {
    return;
  }
  const alive = aliveMatchPlayers(room);
  if (alive.length <= 1) {
    finishMatch(room, alive[0] ?? null);
  }
}

function leaveRoom(socket) {
  const code = socketRoom.get(socket.id);
  if (!code) {
    return;
  }
  socketRoom.delete(socket.id);
  const room = rooms.get(code);
  if (!room) {
    return;
  }

  room.queue = room.queue.filter((entry) => entry.id !== socket.id);

  const player = room.players.get(socket.id);
  if (player) {
    eliminate(room, player);
    room.players.delete(socket.id);
    socket.leave(code);
    if (room.hostId === socket.id) {
      room.hostId = room.players.keys().next().value ?? null;
    }
    admitFromQueue(room);
    checkForWinner(room);
  }

  if (room.players.size === 0 && room.queue.length === 0) {
    clearRoomTimer(room);
    rooms.delete(code);
    return;
  }

  broadcastRoom(room);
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
  socket.on("room:join", (payload) => {
    if (socketRoom.has(socket.id)) {
      leaveRoom(socket);
    }

    const room = getOrCreateRoom(normalizeRoomCode(payload?.code));
    const name = normalizeName(payload?.name, socket.id);

    if (room.players.size >= MAX_PLAYERS) {
      room.queue.push({ id: socket.id, name });
      socketRoom.set(socket.id, room.code);
    } else {
      admit(room, socket, name);
    }
    broadcastRoom(room);
  });

  socket.on("room:leave", () => {
    leaveRoom(socket);
    socket.emit("room:left");
  });

  socket.on("match:start", () => {
    const room = rooms.get(socketRoom.get(socket.id));
    if (!room || room.hostId !== socket.id || room.phase !== "waiting") {
      return;
    }
    if (room.players.size < MIN_PLAYERS_TO_START) {
      return;
    }
    startCountdown(room);
  });

  socket.on("player:state", (payload) => {
    const room = rooms.get(socketRoom.get(socket.id));
    const player = room?.players.get(socket.id);
    if (!room || !player || !player.inMatch || room.phase !== "playing") {
      return;
    }

    player.state = sanitizeState(payload);
    if (player.state.gameOver && player.alive) {
      eliminate(room, player);
      checkForWinner(room);
    }
    if (room.phase === "playing") {
      broadcastRoom(room);
    }
  });

  socket.on("player:attack", (payload) => {
    const room = rooms.get(socketRoom.get(socket.id));
    const player = room?.players.get(socket.id);
    if (!room || !player || room.phase !== "playing" || !player.alive) {
      return;
    }

    const cleared = Number.isInteger(payload?.cleared) ? payload.cleared : 0;
    const rows = ATTACK_TABLE[Math.max(0, Math.min(4, cleared))] ?? 0;
    if (rows <= 0) {
      return;
    }

    const targets = aliveMatchPlayers(room).filter((other) => other.id !== socket.id);
    if (targets.length === 0) {
      return;
    }
    const target = targets[Math.floor(Math.random() * targets.length)];
    io.to(target.id).emit("match:garbage", {
      rows,
      hole: Math.floor(Math.random() * COLS),
      fromName: player.name,
    });
  });

  socket.on("disconnect", () => {
    leaveRoom(socket);
  });
});

server.once("error", (err) => {
  console.error(err);
  process.exit(1);
});

server.listen(port, () => {
  console.log(`> Ready on http://${hostname}:${port}`);
});
