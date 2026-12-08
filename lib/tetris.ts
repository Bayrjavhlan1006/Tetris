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
  /** Remaining piece ids in the current randomizer bag. */
  bag: number[];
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

// Index = piece id. 0 is the empty cell colour.
export const PIECE_COLORS = [
  "#0f172a",
  // classic 7
  "#38bdf8", // 1 I
  "#2563eb", // 2 J
  "#f97316", // 3 L
  "#facc15", // 4 O
  "#22c55e", // 5 S
  "#a855f7", // 6 T
  "#ef4444", // 7 Z
  // extra shapes
  "#ec4899", // 8 plus
  "#14b8a6", // 9 U
  "#84cc16", // 10 short bar
  "#f59e0b", // 11 corner
  "#6366f1", // 12 long bar
  "#d946ef", // 13 big T
  "#fb7185", // 14 P
  "#94a3b8", // 15 W
];

type ShapeDef = PieceTemplate & {
  name: string;
  /**
   * How many copies of this shape go into each bag. Higher = shows up more often.
   * Every shape with weight > 0 is guaranteed to appear at least once per bag,
   * so no shape can go missing for long. Set to 0 to turn a shape off.
   */
  weight: number;
};

// Tune the mix here.
const SHAPES: ShapeDef[] = [
  // Classic tetrominoes
  { id: 1, name: "I", weight: 2, shape: [[1, 1, 1, 1]] },
  { id: 2, name: "J", weight: 2, shape: [[2, 0, 0], [2, 2, 2]] },
  { id: 3, name: "L", weight: 2, shape: [[0, 0, 3], [3, 3, 3]] },
  { id: 4, name: "O", weight: 2, shape: [[4, 4], [4, 4]] },
  { id: 5, name: "S", weight: 2, shape: [[0, 5, 5], [5, 5, 0]] },
  { id: 6, name: "T", weight: 2, shape: [[0, 6, 0], [6, 6, 6]] },
  { id: 7, name: "Z", weight: 2, shape: [[7, 7, 0], [0, 7, 7]] },
  // Extra shapes
  { id: 8, name: "Plus", weight: 1, shape: [[0, 8, 0], [8, 8, 8], [0, 8, 0]] },
  { id: 9, name: "U", weight: 1, shape: [[9, 0, 9], [9, 9, 9]] },
  { id: 10, name: "Short bar", weight: 1, shape: [[10, 10, 10]] },
  { id: 11, name: "Corner", weight: 1, shape: [[11, 0], [11, 11]] },
  { id: 12, name: "Long bar", weight: 1, shape: [[12, 12, 12, 12, 12]] },
  { id: 13, name: "Big T", weight: 1, shape: [[13, 13, 13], [0, 13, 0], [0, 13, 0]] },
  { id: 14, name: "P", weight: 1, shape: [[14, 14], [14, 14], [14, 0]] },
  { id: 15, name: "W", weight: 1, shape: [[15, 0, 0], [15, 15, 0], [0, 15, 15]] },
];

/** Largest width/height of any shape, so previews can size themselves. */
export const MAX_SHAPE_SIZE = Math.max(
  ...SHAPES.flatMap((s) => [s.shape.length, s.shape[0].length]),
);

export function cloneMatrix(matrix: Matrix): Matrix {
  return matrix.map((row) => [...row]);
}

export function createEmptyBoard(): Matrix {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function templateById(id: number): PieceTemplate {
  const piece = SHAPES.find((t) => t.id === id) ?? SHAPES[0];
  return { id: piece.id, shape: cloneMatrix(piece.shape) };
}

// Weighted bag randomizer: put `weight` copies of every shape in a bag, shuffle,
// deal them out, refill when empty. Keeps the mix varied without long droughts.
function newBag(): number[] {
  const bag = SHAPES.flatMap((s) => Array<number>(Math.max(0, s.weight)).fill(s.id));
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function drawFromBag(bag: number[]): { template: PieceTemplate; bag: number[] } {
  const source = bag.length > 0 ? bag : newBag();
  const [id, ...rest] = source;
  return { template: templateById(id), bag: rest };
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
  const a = drawFromBag([]);
  const b = drawFromBag(a.bag);

  return {
    board: createEmptyBoard(),
    current: createPieceFromTemplate(a.template),
    next: b.template,
    bag: b.bag,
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
  // 5 lines is possible with the long bar.
  const points = [0, 100, 300, 500, 800, 1200];
  return (points[cleared] ?? points[points.length - 1]) * level;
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
  const drawn = drawFromBag(state.bag);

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
    next: drawn.template,
    bag: drawn.bag,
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
  const drawn = state.hold ? null : drawFromBag(state.bag);

  if (collides(state.board, nextCurrent)) {
    return state;
  }

  return {
    ...state,
    current: nextCurrent,
    hold: held,
    next: drawn ? drawn.template : state.next,
    bag: drawn ? drawn.bag : state.bag,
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
