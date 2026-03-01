"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "@/lib/tetris";
import { TetrisBoard } from "@/components/TetrisBoard";

type TetrisGameProps = {
  enabled: boolean;
  onStateChange?: (state: BroadcastState) => void;
};

export function TetrisGame({ enabled, onStateChange }: TetrisGameProps) {
  const [game, setGame] = useState<GameState>(() => buildInitialState());

  const restart = useCallback(() => {
    setGame(buildInitialState());
  }, []);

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

  useEffect(() => {
    if (!onStateChange || !enabled) {
      return;
    }

    onStateChange(toBroadcastState(game));
  }, [enabled, game, onStateChange]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 lg:flex-row lg:items-start lg:justify-center">
      <section className="glass rounded-xl p-3">
        <TetrisBoard board={displayBoard} />
      </section>

      <aside className="glass w-full rounded-xl p-5 lg:max-w-xs">
        <h1 className="text-2xl font-bold tracking-tight">Tetris</h1>
        <p className="mt-1 text-sm text-slate-200">
          Arrow keys move. Up rotates. Space hard-drops. R restarts.
          <br />
          Сум: хөдөлнө. Дээш: эргүүлнэ. Space: шууд унагана. R: дахин эхлүүлнэ.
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

        {game.gameOver ? (
          <p className="mt-4 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            Game over. Press R or Restart. | Тоглоом дууслаа.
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
          <button type="button" onClick={restart} className="btn-soft rounded-md bg-emerald-400 px-3 py-2 font-medium text-slate-950 hover:bg-emerald-300">
            Restart | Дахин
          </button>
        </div>
      </aside>
    </div>
  );
}
