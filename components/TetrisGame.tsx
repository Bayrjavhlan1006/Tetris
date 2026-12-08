"use client";

import { useCallback, useEffect, useState } from "react";
import {
  buildInitialState,
  collides,
  dropInterval,
  getDisplayBoard,
  holdCurrentPiece,
  lockCurrentPiece,
  rotateClockwise,
  toBroadcastState,
  type BroadcastState,
  type GameState,
} from "@/lib/tetris";
import { PiecePreview } from "@/components/PiecePreview";
import { TetrisBoard } from "@/components/TetrisBoard";

type TetrisGameProps = {
  enabled: boolean;
  onStateChange?: (state: BroadcastState) => void;
  /** Next-piece preview, ghost piece and hold. Off by default so multiplayer is unchanged. */
  extras?: boolean;
  /** Allow pausing with P / Esc. */
  pausable?: boolean;
};

export function TetrisGame({ enabled: enabledProp, onStateChange, extras = false, pausable = false }: TetrisGameProps) {
  const [game, setGame] = useState<GameState>(() => buildInitialState());
  const [paused, setPaused] = useState(false);
  const enabled = enabledProp && !paused;

  const restart = useCallback(() => {
    setGame(buildInitialState());
    setPaused(false);
  }, []);

  const togglePause = useCallback(() => {
    if (!pausable || !enabledProp || game.gameOver) {
      return;
    }
    setPaused((p) => !p);
  }, [pausable, enabledProp, game.gameOver]);

  const hold = useCallback(() => {
    setGame((prev) => {
      if (!extras || !enabled) {
        return prev;
      }
      return holdCurrentPiece(prev);
    });
  }, [extras, enabled]);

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
      if (pausable && enabledProp && ["p", "P", "Escape"].includes(event.key)) {
        event.preventDefault();
        togglePause();
        return;
      }

      if (paused && (event.key === "r" || event.key === "R")) {
        restart();
        return;
      }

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
        case "c":
        case "C":
        case "Shift":
          hold();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, enabledProp, hardDrop, hold, move, pausable, paused, restart, rotate, softDrop, togglePause]);

  const displayBoard = getDisplayBoard(game.board, game.current, extras && !game.gameOver);

  useEffect(() => {
    if (!onStateChange || !enabledProp) {
      return;
    }

    onStateChange(toBroadcastState(game));
  }, [enabledProp, game, onStateChange]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 lg:flex-row lg:items-start lg:justify-center">
      {extras ? (
        <aside className="hidden w-28 flex-col gap-3 lg:flex">
          <PiecePreview label="Hold | Хадгалах" piece={game.hold} dimmed={!game.canHold} />
        </aside>
      ) : null}

      <section className="glass relative rounded-xl p-3">
        <TetrisBoard board={displayBoard} />
        {paused ? (
          <div className="absolute inset-3 flex flex-col items-center justify-center gap-2 rounded-md bg-slate-950/75 text-center">
            <div className="text-3xl font-bold tracking-tight">Paused</div>
            <div className="text-sm text-slate-300">Түр зогссон</div>
            <div className="mt-2 text-xs text-slate-400">P / Esc to resume | P / Esc үргэлжлүүлэх</div>
          </div>
        ) : null}
      </section>

      <aside className="glass w-full rounded-xl p-5 lg:max-w-xs">
        <h1 className="text-2xl font-bold tracking-tight">Tetris</h1>
        <p className="mt-1 text-sm text-slate-200">
          Arrow keys move. Up rotates. Space hard-drops. R restarts.
          {extras ? " C or Shift holds." : ""}
          {pausable ? " P or Esc pauses." : ""}
          <br />
          Сум: хөдөлнө. Дээш: эргүүлнэ. Space: шууд унагана. R: дахин эхлүүлнэ.
          {extras ? " C эсвэл Shift: хадгална." : ""}
          {pausable ? " P эсвэл Esc: түр зогсооно." : ""}
        </p>

        {extras ? (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-1">
            <PiecePreview label="Next | Дараах" piece={game.next} />
            <div className="lg:hidden">
              <PiecePreview label="Hold | Хадгалах" piece={game.hold} dimmed={!game.canHold} />
            </div>
          </div>
        ) : null}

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
          {extras ? (
            <button type="button" onClick={hold} className="btn-soft rounded-md bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600">
              Hold | Хадгалах
            </button>
          ) : null}
          {pausable ? (
            <button type="button" onClick={togglePause} disabled={game.gameOver} className="btn-soft rounded-md bg-amber-400 px-3 py-2 font-medium text-slate-950 hover:bg-amber-300 disabled:opacity-50">
              {paused ? "Resume | Үргэлжлүүлэх" : "Pause | Зогсоох"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
