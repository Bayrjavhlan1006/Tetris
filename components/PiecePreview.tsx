"use client";

import { MAX_SHAPE_SIZE, PIECE_COLORS, type PieceTemplate } from "@/lib/tetris";

type PiecePreviewProps = {
  label: string;
  piece: PieceTemplate | null;
  dimmed?: boolean;
};

// Big enough for the largest shape (the 5-long bar).
const SIZE = Math.max(4, MAX_SHAPE_SIZE);

export function PiecePreview({ label, piece, dimmed = false }: PiecePreviewProps) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

  if (piece) {
    const h = piece.shape.length;
    const w = piece.shape[0].length;
    const top = Math.floor((SIZE - h) / 2);
    const left = Math.floor((SIZE - w) / 2);
    piece.shape.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          grid[top + y][left + x] = value;
        }
      });
    });
  }

  return (
    <div className="rounded-md bg-slate-900/80 p-3">
      <div className="text-sm text-slate-400">{label}</div>
      <div
        className="mx-auto mt-2 grid w-24 gap-[2px]"
        style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`, opacity: dimmed ? 0.4 : 1 }}
      >
        {grid.flatMap((row, y) =>
          row.map((cell, x) => (
            <div
              key={`${x}-${y}`}
              className="aspect-square rounded-sm"
              style={{
                backgroundColor: cell ? PIECE_COLORS[cell] : "transparent",
                boxShadow: cell ? "inset 0 0 0 1px rgba(255,255,255,0.18)" : "none",
              }}
            />
          )),
        )}
      </div>
    </div>
  );
}
