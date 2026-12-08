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
  hold: PieceTemplate | null;
  canHold: boolean;
  score: number;
  lines: number;
  level: number;
  gameOver: boolean;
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
];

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

function templateById(id: number): PieceTemplate {
  const piece = TETROMINOES.find((t) => t.id === id) ?? TETROMINOES[0];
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
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    gameOver: false,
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

export function lockCurrentPiece(state: GameState): GameState {
  const merged = mergePiece(state.board, state.current);
  const { board, cleared } = clearCompletedLines(merged);

  const totalLines = state.lines + cleared;
  const level = Math.floor(totalLines / 10) + 1;
  const score = state.score + calcScore(cleared, state.level);

  const nextCurrent = createPieceFromTemplate(state.next);
  const newNext = randomTemplate();

  if (collides(board, nextCurrent)) {
    return {
      ...state,
      board,
      score,
      lines: totalLines,
      level,
      gameOver: true,
    };
  }

  return {
    ...state,
    board,
    current: nextCurrent,
    next: newNext,
    canHold: true,
    score,
    lines: totalLines,
    level,
  };
}

export function getGhostY(board: Matrix, piece: Piece): number {
  let y = piece.y;
  while (!collides(board, { ...piece, y }, 0, 1)) {
    y += 1;
  }
  return y;
}

// Swap the falling piece with the held one (or with the next piece if nothing is held).
// Allowed once per piece; the held piece always comes back in its spawn rotation.
export function holdCurrentPiece(state: GameState): GameState {
  if (!state.canHold || state.gameOver) {
    return state;
  }

  const held = templateById(state.current.id);
  const incoming = state.hold ?? state.next;
  const nextCurrent = createPieceFromTemplate(incoming);

  if (collides(state.board, nextCurrent)) {
    return state;
  }

  return {
    ...state,
    current: nextCurrent,
    hold: held,
    next: state.hold ? state.next : randomTemplate(),
    canHold: false,
  };
}

// Ghost cells are written as negative piece ids so the board can draw them as outlines.
export function getDisplayBoard(board: Matrix, current: Piece, showGhost = false): Matrix {
  const view = board.map((row) => [...row]);

  if (showGhost) {
    const ghostY = getGhostY(board, current);
    current.shape.forEach((row, y) => {
      row.forEach((value, x) => {
        const boardY = ghostY + y;
        const boardX = current.x + x;
        if (value !== 0 && boardY >= 0 && boardY < ROWS && view[boardY][boardX] === 0) {
          view[boardY][boardX] = -value;
        }
      });
    });
  }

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
