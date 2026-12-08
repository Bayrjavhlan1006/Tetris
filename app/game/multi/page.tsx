"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { TetrisBoard } from "@/components/TetrisBoard";
import { TetrisGame, type TetrisGameHandle } from "@/components/TetrisGame";
import { getSessionUser, logoutUser, type SessionUser } from "@/lib/auth";
import { createEmptyBoard, type BroadcastState, type GarbageAttack, type Matrix } from "@/lib/tetris";

type MatchPhase = "waiting" | "countdown" | "playing" | "finished";

type RoomPlayer = {
  id: string;
  name: string;
  inMatch: boolean;
  alive: boolean;
  place: number | null;
  state: BroadcastState;
};

type RoomSnapshot = {
  code: string;
  hostId: string | null;
  phase: MatchPhase;
  matchId: number;
  countdown: number;
  winnerId: string | null;
  maxPlayers: number;
  minPlayers: number;
  queueLength: number;
  players: RoomPlayer[];
};

type Connection =
  | { kind: "connecting" }
  | { kind: "picking" }
  | { kind: "queued"; code: string; position: number }
  | { kind: "joined"; code: string }
  | { kind: "disconnected" };

function normalizeBoard(board: Matrix | undefined): Matrix {
  if (!Array.isArray(board) || board.length === 0) {
    return createEmptyBoard();
  }
  return board;
}

function cleanCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

function randomCode(): string {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

function roomFromUrl(): string {
  if (typeof window === "undefined") {
    return "";
  }
  return cleanCode(new URLSearchParams(window.location.search).get("room") ?? "");
}

function setRoomInUrl(code: string | null) {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set("room", code);
  } else {
    url.searchParams.delete("room");
  }
  window.history.replaceState(null, "", url.toString());
}

export default function MultiplayerPage() {
  const router = useRouter();
  const [user] = useState<SessionUser | null>(() => getSessionUser());
  const [connection, setConnection] = useState<Connection>({ kind: "connecting" });
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [myId, setMyId] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [lastHit, setLastHit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const gameRef = useRef<TetrisGameHandle | null>(null);

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }

    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => {
      const fromUrl = roomFromUrl();
      if (fromUrl) {
        socket.emit("room:join", { code: fromUrl, name: user.name });
      } else {
        setConnection({ kind: "picking" });
      }
    });

    socket.on("room:joined", (payload: { playerId: string; code: string }) => {
      setMyId(payload.playerId);
      setConnection({ kind: "joined", code: payload.code });
      setRoomInUrl(payload.code);
    });

    socket.on("room:queued", (payload: { code: string; position: number }) => {
      setConnection({ kind: "queued", code: payload.code, position: payload.position });
      setRoomInUrl(payload.code);
    });

    socket.on("room:update", (payload: RoomSnapshot) => {
      setRoom(payload);
    });

    socket.on("room:left", () => {
      setRoom(null);
      setConnection({ kind: "picking" });
      setRoomInUrl(null);
    });

    socket.on("match:garbage", (payload: GarbageAttack & { fromName: string }) => {
      gameRef.current?.addGarbage({ rows: payload.rows, hole: payload.hole });
      setLastHit(`${payload.fromName} sent ${payload.rows} row${payload.rows === 1 ? "" : "s"} | ${payload.fromName}: +${payload.rows} мөр`);
    });

    socket.on("disconnect", () => {
      setRoom(null);
      setConnection({ kind: "disconnected" });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [router, user]);

  const joinRoom = useCallback(
    (code: string) => {
      if (!user) {
        return;
      }
      setRoom(null);
      setLastHit(null);
      socketRef.current?.emit("room:join", { code: cleanCode(code) || "PUBLIC", name: user.name });
    },
    [user],
  );

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit("room:leave");
  }, []);

  const startMatch = useCallback(() => {
    socketRef.current?.emit("match:start");
  }, []);

  const sendState = useCallback((state: BroadcastState) => {
    socketRef.current?.emit("player:state", state);
  }, []);

  const sendAttack = useCallback((cleared: number) => {
    socketRef.current?.emit("player:attack", { cleared });
  }, []);

  if (!user) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">Loading...</main>;
  }

  const me = room?.players.find((player) => player.id === myId) ?? null;
  const others = room?.players.filter((player) => player.id !== myId) ?? [];
  const isHost = Boolean(room && room.hostId === myId);
  const phase = room?.phase ?? "waiting";
  const canPlay = phase === "playing" && Boolean(me?.inMatch && me.alive);
  const winner = room?.players.find((player) => player.id === room.winnerId) ?? null;

  let overlay: ReactNode = null;
  if (connection.kind === "joined" && room) {
    if (phase === "waiting") {
      overlay = (
        <div className="px-4">
          <p className="text-lg font-semibold">Waiting for the host | Эзнийг хүлээж байна</p>
          <p className="mt-2 text-sm text-slate-300">
            {room.players.length}/{room.maxPlayers} players. Needs {room.minPlayers}+ to start. | Эхлэхэд {room.minPlayers}+ тоглогч
          </p>
        </div>
      );
    } else if (phase === "countdown") {
      overlay = <p className="text-7xl font-black text-cyan-200">{room.countdown}</p>;
    } else if (phase === "playing" && me && !me.inMatch) {
      overlay = <p className="px-4 text-base">Match in progress. You join next round. | Дараагийн тоглолтод орно.</p>;
    } else if (phase === "playing" && me && !me.alive && me.place) {
      overlay = <p className="px-4 text-xl font-semibold">You placed #{me.place} | Та #{me.place} байр</p>;
    } else if (phase === "finished") {
      overlay = (
        <div className="px-4">
          <p className="text-2xl font-bold text-amber-200">
            {winner ? (winner.id === myId ? "You win! | Та яллаа!" : `${winner.name} wins! | ${winner.name} яллаа!`) : "Draw | Тэнцээ"}
          </p>
          <p className="mt-2 text-sm text-slate-300">Back to the room in a few seconds. | Удахгүй өрөө рүү буцна.</p>
        </div>
      );
    }
  }

  const statusText = (() => {
    switch (connection.kind) {
      case "connecting":
        return "Connecting... | Холбогдож байна...";
      case "picking":
        return "Pick a room. | Өрөө сонгоно уу.";
      case "queued":
        return `Room ${connection.code} is full. You are #${connection.position} in line and will join automatically. | Дараалалд #${connection.position}`;
      case "joined":
        return `Room ${connection.code} | Өрөө ${connection.code}`;
      case "disconnected":
        return "Disconnected from server. | Серверээс саллаа.";
    }
  })();

  const onSubmitCode = (event: FormEvent) => {
    event.preventDefault();
    joinRoom(codeInput);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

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

      <div className="glass mx-auto mb-4 flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-slate-200">
        <span>
          {statusText}
          {room ? ` | Players: ${room.players.length}/${room.maxPlayers}` : ""}
          {room && room.queueLength > 0 ? ` | Waiting: ${room.queueLength}` : ""}
        </span>
        {connection.kind === "joined" || connection.kind === "queued" ? (
          <span className="flex gap-2">
            <button type="button" onClick={copyLink} className="btn-soft rounded-md bg-slate-700 px-3 py-1 hover:bg-slate-600">
              {copied ? "Copied | Хуулсан" : "Copy invite link | Холбоос хуулах"}
            </button>
            <button type="button" onClick={leaveRoom} className="btn-soft rounded-md bg-slate-700 px-3 py-1 hover:bg-slate-600">
              Leave room | Гарах
            </button>
          </span>
        ) : null}
      </div>

      {connection.kind === "picking" ? (
        <div className="glass mx-auto w-full max-w-md rounded-xl p-6">
          <h1 className="text-xl font-semibold">Join a match | Тоглолтод нэгдэх</h1>
          <button
            type="button"
            onClick={() => joinRoom("PUBLIC")}
            className="btn-soft mt-4 w-full rounded-md bg-cyan-400 px-3 py-2 font-medium text-slate-950 hover:bg-cyan-300"
          >
            Quick play (public room) | Нийтийн өрөө
          </button>
          <button
            type="button"
            onClick={() => joinRoom(randomCode())}
            className="btn-soft mt-2 w-full rounded-md bg-emerald-400 px-3 py-2 font-medium text-slate-950 hover:bg-emerald-300"
          >
            Create private room | Хувийн өрөө үүсгэх
          </button>
          <form onSubmit={onSubmitCode} className="mt-4 flex gap-2">
            <input
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value)}
              placeholder="Room code | Өрөөний код"
              className="min-w-0 flex-1 rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm uppercase"
              maxLength={12}
            />
            <button type="submit" className="btn-soft rounded-md bg-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-600">
              Join | Нэгдэх
            </button>
          </form>
        </div>
      ) : null}

      {connection.kind === "queued" ? (
        <div className="mx-auto w-full max-w-6xl rounded-xl border border-amber-400/40 bg-amber-400/10 p-6 text-amber-100">
          Room {connection.code} is full (4/4). You are #{connection.position} in line and will be let in as soon as a slot frees up. |
          Өрөө дүүрсэн. Сул орон гармагц автоматаар орно.
        </div>
      ) : null}

      {connection.kind === "joined" && room ? (
        <div className="mx-auto grid w-full max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            {phase === "waiting" ? (
              <div className="mb-4 flex justify-center">
                {isHost ? (
                  <button
                    type="button"
                    onClick={startMatch}
                    disabled={room.players.length < room.minPlayers}
                    className="btn-soft rounded-md bg-cyan-400 px-5 py-2 font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Start match | Эхлүүлэх
                  </button>
                ) : (
                  <p className="text-sm text-slate-300">The host starts the match. | Эзэн тоглолтыг эхлүүлнэ.</p>
                )}
              </div>
            ) : null}
            {lastHit && phase === "playing" ? <p className="mb-2 text-center text-sm text-amber-200">{lastHit}</p> : null}
            <TetrisGame
              key={`${room.code}-${room.matchId}`}
              ref={gameRef}
              enabled={canPlay}
              allowRestart={false}
              onStateChange={sendState}
              onLinesCleared={sendAttack}
              overlay={overlay}
            />
          </div>

          <aside className="glass rounded-xl p-4">
            <h2 className="text-lg font-semibold">Opponents | Өрсөлдөгчид</h2>
            <div className="mt-3 grid gap-4">
              {others.length === 0 ? <p className="text-sm text-slate-300">Nobody else here yet. Share the invite link. | Өөр тоглогч алга.</p> : null}
              {others.map((player) => (
                <div key={player.id} className="rounded-md border border-slate-700 bg-slate-950/70 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                    <span>
                      {player.name}
                      {room.hostId === player.id ? " (host)" : ""}
                    </span>
                    <span>
                      S:{player.state?.score ?? 0} L:{player.state?.level ?? 1}
                    </span>
                  </div>
                  <TetrisBoard board={normalizeBoard(player.state?.board)} compact className="max-w-[180px]" />
                  <div className="mt-1 text-xs text-slate-400">
                    Lines: {player.state?.lines ?? 0}
                    {!player.inMatch && phase !== "waiting" ? " | Watching | Үзэж байна" : ""}
                    {player.inMatch && !player.alive && player.place ? ` | Out (#${player.place}) | Хасагдсан` : ""}
                    {room.winnerId === player.id ? " | Winner | Ялагч" : ""}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : null}
    </main>
  );
}
