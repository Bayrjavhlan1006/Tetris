"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { TetrisBoard } from "@/components/TetrisBoard";
import { TetrisGame } from "@/components/TetrisGame";
import { getSessionUser, logoutUser, type SessionUser } from "@/lib/auth";
import { createEmptyBoard, type BroadcastState, type Matrix } from "@/lib/tetris";

type LobbyPlayer = {
  id: string;
  name: string;
  state: BroadcastState;
};

type LobbyUpdate = {
  players: LobbyPlayer[];
  maxPlayers: number;
};

const EMPTY_REMOTE: BroadcastState = {
  board: createEmptyBoard(),
  score: 0,
  lines: 0,
  level: 1,
  gameOver: false,
};

function normalizeBoard(board: Matrix | undefined): Matrix {
  if (!Array.isArray(board) || board.length === 0) {
    return createEmptyBoard();
  }
  return board;
}

export default function MultiplayerPage() {
  const router = useRouter();
  const [user] = useState<SessionUser | null>(() => getSessionUser());
  const [status, setStatus] = useState("Connecting... | Холбогдож байна...");
  const [roomFull, setRoomFull] = useState(false);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [myId, setMyId] = useState<string>("");
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }

    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => {
      setStatus("Joining multiplayer lobby... | Лоббид нэвтэрч байна...");
      socket.emit("lobby:join", { name: user.name });
    });

    socket.on("lobby:joined", (payload: { playerId: string; maxPlayers: number }) => {
      setMyId(payload.playerId);
      setRoomFull(false);
      setStatus(`Connected (${payload.maxPlayers} player max). | Холбогдлоо.`);
    });

    socket.on("lobby:update", (payload: LobbyUpdate) => {
      setPlayers(payload.players);
    });

    socket.on("lobby:full", () => {
      setRoomFull(true);
      setStatus("Lobby is full. Maximum 4 players. | Лобби дүүрсэн.");
    });

    socket.on("disconnect", () => {
      setStatus("Disconnected from server. | Серверээс саллаа.");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [router, user]);

  const sendState = useCallback((state: BroadcastState) => {
    socketRef.current?.emit("player:state", state);
  }, []);

  if (!user) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">Loading...</main>;
  }

  const meJoined = Boolean(myId) && !roomFull;
  const others = players.filter((player) => player.id !== myId);

  return (
    <main className="min-h-screen px-4 py-8 text-slate-100">
      <div className="mx-auto mb-4 flex w-full max-w-6xl items-center justify-between">
        <div className="text-sm text-slate-200">Player: {user.name} | Multiplayer | Олуулаа</div>
        <div className="flex gap-2">
          <Link href="/game" className="btn-soft rounded-md border border-cyan-200/30 bg-cyan-500/10 px-3 py-1 text-sm text-cyan-100">
            Modes | Горим
          </Link>
          <button
            type="button"
            onClick={() => {
              logoutUser();
              router.push("/");
            }}
            className="btn-soft rounded-md bg-rose-500 px-3 py-1 text-sm font-medium text-white"
          >
            Logout | Гарах
          </button>
        </div>
      </div>

      <p className="glass mx-auto mb-4 w-full max-w-6xl rounded-md px-3 py-2 text-sm text-slate-200">
        {status} | Players in lobby: {players.length}/4 | Лобби: {players.length}/4
      </p>

      <div className="mx-auto grid w-full max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {roomFull ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-rose-200">
              This lobby is full (4/4). Wait for a slot. | Лобби дүүрсэн, сул орон зай хүлээнэ үү.
            </div>
          ) : (
            <TetrisGame enabled={meJoined} onStateChange={sendState} />
          )}
        </div>

        <aside className="glass rounded-xl p-4">
          <h2 className="text-lg font-semibold">Other Players | Бусад тоглогч</h2>
          <div className="mt-3 grid gap-4">
            {others.length === 0 ? <p className="text-sm text-slate-300">No other players connected yet. | Өөр тоглогч алга.</p> : null}
            {others.map((player) => (
              <div key={player.id} className="rounded-md border border-slate-700 bg-slate-950/70 p-3">
                <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                  <span>{player.name}</span>
                  <span>
                    S:{player.state?.score ?? 0} L:{player.state?.level ?? 1}
                  </span>
                </div>
                <TetrisBoard board={normalizeBoard(player.state?.board ?? EMPTY_REMOTE.board)} compact className="max-w-[180px]" />
                <div className="mt-1 text-xs text-slate-400">
                  Lines: {player.state?.lines ?? 0} {player.state?.gameOver ? "| Game Over | Дууссан" : ""}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </main>
  );
}
