"use client";

import type { Matrix } from "@/lib/tetris";
import { PIECE_COLORS } from "@/lib/tetris";

type TetrisBoardProps = {
  board: Matrix;
  className?: string;
  compact?: boolean;
};

export function TetrisBoard({ board, className = "", compact = false }: TetrisBoardProps) {
  const cols = board[0]?.length ?? 10;
  const rows = board.length || 20;

  return (
    <div
      className={`grid gap-[2px] rounded-md bg-slate-800 p-[2px] ${className}`}
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        width: compact ? "100%" : "min(92vw, 360px)",
        aspectRatio: `${cols} / ${rows}`,
      }}
    >
      {board.flatMap((row, y) =>
        row.map((cell, x) => {
          const ghost = cell < 0;
          const color = PIECE_COLORS[Math.abs(cell)] ?? PIECE_COLORS[0];
          return (
            <div
              key={`${x}-${y}`}
              className="rounded-sm"
              style={{
                backgroundColor: ghost ? `${color}26` : color,
                boxShadow: ghost
                  ? `inset 0 0 0 1px ${color}b3`
                  : cell
                    ? "inset 0 0 0 1px rgba(255,255,255,0.18)"
                    : "inset 0 0 0 1px rgba(148,163,184,0.12)",
              }}
            />
          );
        }),
      )}
    </div>
  );
}
