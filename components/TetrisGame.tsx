"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import {
  buildInitialState,
  collides,
  dropInterval,
  getDisplayBoard,
  lockCurrentPiece,
  rotateClockwise,
  toBroadcastState,
  type BroadcastState,
  type GameState,
  type GarbageAttack,
} from "@/lib/tetris";
import { TetrisBoard } from "@/components/TetrisBoard";

export type TetrisGameHandle = {
  /** Queue garbage; it rises from the bottom when the current piece locks. */
  addGarbage: (attack: GarbageAttack) => void;
};

type TetrisGameProps = {
  enabled: boolean;
  onStateChange?: (state: BroadcastState) => void;
  /** Called once per line clear with how many lines were cleared at once (1-4). */
  onLinesCleared?: (cleared: number) => void;
  /** Multiplayer turns this off: a match can't be restarted by one player. */
  allowRestart?: boolean;
  /** Shown on top of the board, e.g. a countdown or the match result. */
  overlay?: ReactNode;
  ref?: Ref<TetrisGameHandle>;
};

export function TetrisGame({ enabled, onStateChange, onLinesCleared, allowRestart = true, overlay, ref }: TetrisGameProps) {
  const [game, setGame] = useState<GameState>(() => buildInitialState());
  const reportedClears = useRef(0);

  useImperativeHandle(ref, () => ({
    addGarbage: (attack: GarbageAttack) => {
      setGame((prev) => {
        if (prev.gameOver) {
          return prev;
        }
        return { ...prev, pendingGarbage: [...prev.pendingGarbage, attack] };
      });
    },
  }), []);

  const restart = useCallback(() => {
    if (!allowRestart) {
      return;
    }
    reportedClears.current = 0;
    setGame(buildInitialState());
  }, [allowRestart]);

  const move = useCallback((dx: number) => {
    setGame((prev) => {
      if (!enabled || prev.gameOver || collides(prev.board, prev.current, dx, 0)) {
        return prev;
      }

      return {
        ...prev,
        current: { ...prev.current, x: prev.current.x + dx },
      };
    });
  }, [enabled]);

  const rotate = useCallback(() => {
    setGame((prev) => {
      if (!enabled || prev.gameOver) {
        return prev;
      }

      const rotated = rotateClockwise(prev.current.shape);

      if (!collides(prev.board, prev.current, 0, 0, rotated)) {
        return { ...prev, current: { ...prev.current, shape: rotated } };
      }

      if (!collides(prev.board, prev.current, -1, 0, rotated)) {
        return {
          ...prev,
          current: { ...prev.current, x: prev.current.x - 1, shape: rotated },
        };
      }

      if (!collides(prev.board, prev.current, 1, 0, rotated)) {
        return {
          ...prev,
          current: { ...prev.current, x: prev.current.x + 1, shape: rotated },
        };
      }

      return prev;
    });
  }, [enabled]);

  const softDrop = useCallback(() => {
    setGame((prev) => {
      if (!enabled || prev.gameOver) {
        return prev;
      }

      if (collides(prev.board, prev.current, 0, 1)) {
        return lockCurrentPiece(prev);
      }

      return { ...prev, current: { ...prev.current, y: prev.current.y + 1 } };
    });
  }, [enabled]);

  const hardDrop = useCallback(() => {
    setGame((prev) => {
      if (!enabled || prev.gameOver) {
        return prev;
      }

      let y = prev.current.y;
      while (!collides(prev.board, { ...prev.current, y }, 0, 1)) {
        y += 1;
      }

      return lockCurrentPiece({ ...prev, current: { ...prev.current, y } });
    });
  }, [enabled]);

  useEffect(() => {
    if (game.gameOver || !enabled) {
      return undefined;
    }

    const timer = setInterval(() => {
      softDrop();
    }, dropInterval(game.level));

    return () => clearInterval(timer);
  }, [enabled, game.gameOver, game.level, softDrop]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!enabled) {
        return;
      }

      if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(event.key)) {
        event.preventDefault();
      }

      switch (event.key) {
        case "ArrowLeft":
          move(-1);
          break;
        case "ArrowRight":
          move(1);
          break;
        case "ArrowDown":
          softDrop();
          break;
        case "ArrowUp":
          rotate();
          break;
        case " ":
          hardDrop();
          break;
        case "r":
        case "R":
          restart();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, hardDrop, move, restart, rotate, softDrop]);

  const displayBoard = getDisplayBoard(game.board, game.current);
  const incomingGarbage = game.pendingGarbage.reduce((sum, attack) => sum + attack.rows, 0);

  useEffect(() => {
    if (game.clearLog.length < reportedClears.current) {
      reportedClears.current = 0;
    }
    if (!onLinesCleared) {
      reportedClears.current = game.clearLog.length;
      return;
    }
    for (let i = reportedClears.current; i < game.clearLog.length; i += 1) {
      onLinesCleared(game.clearLog[i]);
    }
    reportedClears.current = game.clearLog.length;
  }, [game.clearLog, onLinesCleared]);

  useEffect(() => {
    if (!onStateChange || !enabled) {
      return;
    }

    onStateChange(toBroadcastState(game));
  }, [enabled, game, onStateChange]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 lg:flex-row lg:items-start lg:justify-center">
      <section className="glass relative rounded-xl p-3">
        <TetrisBoard board={displayBoard} />
        {overlay ? (
          <div className="absolute inset-3 flex items-center justify-center rounded-md bg-slate-950/70 text-center">{overlay}</div>
        ) : null}
      </section>

      <aside className="glass w-full rounded-xl p-5 lg:max-w-xs">
        <h1 className="text-2xl font-bold tracking-tight">Tetris</h1>
        <p className="mt-1 text-sm text-slate-200">
          Arrow keys move. Up rotates. Space hard-drops.{allowRestart ? " R restarts." : ""}
          <br />
          Сум: хөдөлнө. Дээш: эргүүлнэ. Space: шууд унагана.{allowRestart ? " R: дахин эхлүүлнэ." : ""}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-md bg-slate-900/80 p-3">
            <div className="text-slate-400">Score | Оноо</div>
            <div className="mt-1 text-xl font-semibold">{game.score}</div>
          </div>
          <div className="rounded-md bg-slate-900/80 p-3">
            <div className="text-slate-400">Lines | Мөр</div>
            <div className="mt-1 text-xl font-semibold">{game.lines}</div>
          </div>
          <div className="rounded-md bg-slate-900/80 p-3">
            <div className="text-slate-400">Level | Түвшин</div>
            <div className="mt-1 text-xl font-semibold">{game.level}</div>
          </div>
        </div>

        {incomingGarbage > 0 && !game.gameOver ? (
          <p className="mt-4 rounded-md border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
            Incoming: {incomingGarbage} garbage row{incomingGarbage === 1 ? "" : "s"} | Хог мөр ирж байна: {incomingGarbage}
          </p>
        ) : null}

        {game.gameOver ? (
          <p className="mt-4 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {allowRestart ? "Game over. Press R or Restart." : "You are out."} | Тоглоом дууслаа.
          </p>
        ) : null}

        <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
          <button type="button" onClick={() => move(-1)} className="btn-soft rounded-md bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600">
            Left | Зүүн
          </button>
          <button type="button" onClick={rotate} className="btn-soft rounded-md bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600">
            Rotate | Эргүүлэх
          </button>
          <button type="button" onClick={() => move(1)} className="btn-soft rounded-md bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600">
            Right | Баруун
          </button>
          <button type="button" onClick={softDrop} className="btn-soft rounded-md bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600">
            Down | Доош
          </button>
          <button type="button" onClick={hardDrop} className="btn-soft rounded-md bg-cyan-400 px-3 py-2 font-medium text-slate-950 hover:bg-cyan-300">
            Hard Drop | Шууд
          </button>
          {allowRestart ? (
            <button type="button" onClick={restart} className="btn-soft rounded-md bg-emerald-400 px-3 py-2 font-medium text-slate-950 hover:bg-emerald-300">
              Restart | Дахин
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
