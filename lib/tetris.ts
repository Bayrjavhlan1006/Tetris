export type Matrix = number[][];

export type Piece = {
  id: number;
  shape: Matrix;
  x: number;
  y: number;
};

export type PieceTemplate = {
  id: number;
  shape: Matrix;
};

export type GameState = {
  board: Matrix;
  current: Piece;
  next: PieceTemplate;
  score: number;
  lines: number;
  level: number;
  gameOver: boolean;
  /** Every line clear this game (1-4 lines each), in order. Multiplayer reports these as attacks. */
  clearLog: number[];
  /** Garbage waiting to rise from the bottom when the next piece locks. */
  pendingGarbage: GarbageAttack[];
};

export type GarbageAttack = {
  rows: number;
  hole: number;
};

export type BroadcastState = {
  board: Matrix;
  score: number;
  lines: number;
  level: number;
  gameOver: boolean;
};

export const ROWS = 20;
export const COLS = 10;

export const PIECE_COLORS = [
  "#0f172a",
  "#38bdf8",
  "#2563eb",
  "#f97316",
  "#facc15",
  "#22c55e",
  "#a855f7",
  "#ef4444",
  "#64748b",
];

export const GARBAGE_CELL = 8;

const TETROMINOES: PieceTemplate[] = [
  { id: 1, shape: [[1, 1, 1, 1]] },
  {
    id: 2,
    shape: [
      [2, 0, 0],
      [2, 2, 2],
    ],
  },
  {
    id: 3,
    shape: [
      [0, 0, 3],
      [3, 3, 3],
    ],
  },
  {
    id: 4,
    shape: [
      [4, 4],
      [4, 4],
    ],
  },
  {
    id: 5,
    shape: [
      [0, 5, 5],
      [5, 5, 0],
    ],
  },
  {
    id: 6,
    shape: [
      [0, 6, 0],
      [6, 6, 6],
    ],
  },
  {
    id: 7,
    shape: [
      [7, 7, 0],
      [0, 7, 7],
    ],
  },
];

export function cloneMatrix(matrix: Matrix): Matrix {
  return matrix.map((row) => [...row]);
}

export function createEmptyBoard(): Matrix {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function randomTemplate(): PieceTemplate {
  const idx = Math.floor(Math.random() * TETROMINOES.length);
  const piece = TETROMINOES[idx];
  return { id: piece.id, shape: cloneMatrix(piece.shape) };
}

function createPieceFromTemplate(template: PieceTemplate): Piece {
  const x = Math.floor(COLS / 2) - Math.ceil(template.shape[0].length / 2);
  return {
    id: template.id,
    shape: cloneMatrix(template.shape),
    x,
    y: 0,
  };
}

export function buildInitialState(): GameState {
  const first = randomTemplate();
  const next = randomTemplate();

  return {
    board: createEmptyBoard(),
    current: createPieceFromTemplate(first),
    next,
    score: 0,
    lines: 0,
    level: 1,
    gameOver: false,
    clearLog: [],
    pendingGarbage: [],
  };
}

export function collides(
  board: Matrix,
  piece: Piece,
  xOffset = 0,
  yOffset = 0,
  shape = piece.shape,
): boolean {
  for (let y = 0; y < shape.length; y += 1) {
    for (let x = 0; x < shape[y].length; x += 1) {
      if (shape[y][x] === 0) {
        continue;
      }

      const nextX = piece.x + x + xOffset;
      const nextY = piece.y + y + yOffset;

      if (nextX < 0 || nextX >= COLS || nextY >= ROWS) {
        return true;
      }

      if (nextY >= 0 && board[nextY][nextX] !== 0) {
        return true;
      }
    }
  }

  return false;
}

function mergePiece(board: Matrix, piece: Piece): Matrix {
  const merged = board.map((row) => [...row]);

  piece.shape.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value !== 0) {
        const boardY = piece.y + y;
        if (boardY >= 0) {
          merged[boardY][piece.x + x] = value;
        }
      }
    });
  });

  return merged;
}

export function rotateClockwise(shape: Matrix): Matrix {
  return shape[0].map((_, x) => shape.map((row) => row[x]).reverse());
}

function clearCompletedLines(board: Matrix): { board: Matrix; cleared: number } {
  const remaining = board.filter((row) => row.some((cell) => cell === 0));
  const cleared = ROWS - remaining.length;

  if (cleared === 0) {
    return { board, cleared: 0 };
  }

  const lines = Array.from({ length: cleared }, () => Array(COLS).fill(0));
  return { board: [...lines, ...remaining], cleared };
}

function calcScore(cleared: number, level: number): number {
  const points = [0, 100, 300, 500, 800];
  return points[cleared] * level;
}

export function dropInterval(level: number): number {
  return Math.max(90, 700 - (level - 1) * 55);
}

/**
 * Pushes garbage rows up from the bottom. Each row is full except for one hole.
 * Returns toppedOut=true if any filled cell was pushed off the top.
 */
export function addGarbageRows(board: Matrix, attacks: GarbageAttack[]): { board: Matrix; toppedOut: boolean } {
  let next = board;
  let toppedOut = false;

  for (const attack of attacks) {
    const rows = Math.max(0, Math.min(ROWS, Math.floor(attack.rows)));
    if (rows === 0) {
      continue;
    }
    const hole = Math.max(0, Math.min(COLS - 1, Math.floor(attack.hole)));
    const removed = next.slice(0, rows);
    if (removed.some((row) => row.some((cell) => cell !== 0))) {
      toppedOut = true;
    }
    const garbage = Array.from({ length: rows }, () =>
      Array.from({ length: COLS }, (_, x) => (x === hole ? 0 : GARBAGE_CELL)),
    );
    next = [...next.slice(rows), ...garbage];
  }

  return { board: next, toppedOut };
}

export function lockCurrentPiece(state: GameState): GameState {
  const merged = mergePiece(state.board, state.current);
  const clearedResult = clearCompletedLines(merged);
  const cleared = clearedResult.cleared;
  const garbageResult = addGarbageRows(clearedResult.board, state.pendingGarbage);
  const board = garbageResult.board;
  const clearLog = cleared > 0 ? [...state.clearLog, cleared] : state.clearLog;

  const totalLines = state.lines + cleared;
  const level = Math.floor(totalLines / 10) + 1;
  const score = state.score + calcScore(cleared, state.level);

  const nextCurrent = createPieceFromTemplate(state.next);
  const newNext = randomTemplate();

  if (garbageResult.toppedOut || collides(board, nextCurrent)) {
    return {
      ...state,
      board,
      score,
      lines: totalLines,
      level,
      gameOver: true,
      clearLog,
      pendingGarbage: [],
    };
  }

  return {
    ...state,
    board,
    current: nextCurrent,
    next: newNext,
    score,
    lines: totalLines,
    level,
    clearLog,
    pendingGarbage: [],
  };
}

export function getDisplayBoard(board: Matrix, current: Piece): Matrix {
  const view = board.map((row) => [...row]);

  current.shape.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value === 0) {
        return;
      }

      const boardY = current.y + y;
      const boardX = current.x + x;
      if (boardY >= 0 && boardY < ROWS && boardX >= 0 && boardX < COLS) {
        view[boardY][boardX] = value;
      }
    });
  });

  return view;
}

export function toBroadcastState(state: GameState): BroadcastState {
  return {
    board: getDisplayBoard(state.board, state.current),
    score: state.score,
    lines: state.lines,
    level: state.level,
    gameOver: state.gameOver,
  };
}
