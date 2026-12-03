import type { BoardState, Cell, Move, Side } from './types';

export const SIZE = 5;

const ORTHO: ReadonlyArray<[number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAG: ReadonlyArray<[number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export const rowOf = (p: number): number => Math.floor(p / SIZE);
export const colOf = (p: number): number => p % SIZE;
export const indexOf = (r: number, c: number): number => r * SIZE + c;
export const inside = (r: number, c: number): boolean =>
  r >= 0 && r < SIZE && c >= 0 && c < SIZE;

export const hasDiagonals = (p: number): boolean =>
  (rowOf(p) + colOf(p)) % 2 === 0;

export const dirsAt = (p: number): ReadonlyArray<[number, number]> =>
  hasDiagonals(p) ? [...ORTHO, ...DIAG] : ORTHO;

export const START_STATE: BoardState = {
  cells: Array.from({ length: 25 }, (_, i): Cell =>
    i === 0 || i === 4 || i === 20 || i === 24 ? 'T' : '.'
  ),
  hand: 20,
  captured: 0,
  turn: 'G',
};

export function encodeState(s: BoardState): string {
  return `${s.cells.join('')}|${s.hand}|${s.captured}|${s.turn}`;
}

export function decodeState(key: string): BoardState {
  const [boardStr, handStr, capStr, turnStr] = key.split('|');
  if (!boardStr || boardStr.length !== 25) {
    throw new Error(`Invalid board key: ${key}`);
  }
  return {
    cells: boardStr.split('') as Cell[],
    hand: Number(handStr),
    captured: Number(capStr),
    turn: turnStr as Side,
  };
}

export function encodeMove(m: Move): string {
  if (m.from === null) return `+${m.to}`;
  return m.over !== undefined ? `${m.from}>${m.to}j` : `${m.from}>${m.to}`;
}

export function decodeMove(str: string): Move {
  if (str.startsWith('+')) {
    return { from: null, to: Number(str.slice(1)) };
  }
  const isJump = str.endsWith('j');
  const raw = isJump ? str.slice(0, -1) : str;
  const [fromStr, toStr] = raw.split('>');
  const from = Number(fromStr);
  const to = Number(toStr);
  if (!isJump) return { from, to };
  const over = indexOf(
    (rowOf(from) + rowOf(to)) / 2,
    (colOf(from) + colOf(to)) / 2
  );
  return { from, to, over };
}

export function legalMoves(s: BoardState): Move[] {
  const out: Move[] = [];

  if (s.turn === 'G') {
    if (s.hand > 0) {
      for (let i = 0; i < 25; i++) {
        if (s.cells[i] === '.') out.push({ from: null, to: i });
      }
      return out;
    }
    for (let i = 0; i < 25; i++) {
      if (s.cells[i] !== 'G') continue;
      const r0 = rowOf(i);
      const c0 = colOf(i);
      for (const [dr, dc] of dirsAt(i)) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (inside(r, c) && s.cells[indexOf(r, c)] === '.') {
          out.push({ from: i, to: indexOf(r, c) });
        }
      }
    }
    return out;
  }

  for (let i = 0; i < 25; i++) {
    if (s.cells[i] !== 'T') continue;
    const r0 = rowOf(i);
    const c0 = colOf(i);
    for (const [dr, dc] of dirsAt(i)) {
      const r1 = r0 + dr;
      const c1 = c0 + dc;
      if (!inside(r1, c1)) continue;
      const mid = indexOf(r1, c1);
      if (s.cells[mid] === '.') {
        out.push({ from: i, to: mid });
      } else if (s.cells[mid] === 'G') {
        const r2 = r1 + dr;
        const c2 = c1 + dc;
        if (inside(r2, c2) && s.cells[indexOf(r2, c2)] === '.') {
          out.push({ from: i, to: indexOf(r2, c2), over: mid });
        }
      }
    }
  }
  return out;
}

export function applyMove(s: BoardState, m: Move): BoardState {
  const cells = s.cells.slice();
  let { hand, captured } = s;

  if (m.from === null) {
    if (cells[m.to] !== '.' || hand <= 0) {
      throw new Error(`Illegal placement move: ${encodeMove(m)}`);
    }
    cells[m.to] = 'G';
    hand -= 1;
  } else {
    cells[m.to] = cells[m.from];
    cells[m.from] = '.';
    if (m.over !== undefined) {
      cells[m.over] = '.';
      captured += 1;
    }
  }

  return {
    cells,
    hand,
    captured,
    turn: s.turn === 'G' ? 'T' : 'G',
  };
}

export function winnerOf(s: BoardState): Side | null {
  if (s.captured >= 5) return 'T';
  if (s.turn === 'T' && legalMoves(s).length === 0) return 'G';
  if (s.turn === 'G') {
    const tigerProbe: BoardState = { ...s, turn: 'T' };
    if (legalMoves(tigerProbe).length === 0) return 'G';
  }
  return null;
}

export function boardEdges(): Array<[number, number]> {
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < 25; i++) {
    const r = rowOf(i);
    const c = colOf(i);
    for (const [dr, dc] of dirsAt(i)) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inside(nr, nc)) continue;
      const j = indexOf(nr, nc);
      if (j > i) edges.push([i, j]);
    }
  }
  return edges;
}
