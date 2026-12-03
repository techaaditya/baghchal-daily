import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  START_STATE,
  applyMove,
  boardEdges,
  coordOf,
  decodeMove,
  decodeState,
  dirsAt,
  encodeMove,
  encodeState,
  formatMoveHuman,
  legalMoves,
  winnerOf,
} from '../src/shared/rules';
import { EPOCH_UTC, currentDayNumber, resolvePuzzleIndex } from '../src/shared/day';
import { buildShareText } from '../src/shared/share';
import type { PuzzleRecord } from '../src/shared/types';
import samplePuzzles from '../src/server/puzzles.sample.json';

describe('Bagh Chal TypeScript Rules Engine', () => {
  it('matches rules.md §1 board geometry (56 edges & exact vertex degrees)', () => {
    const edges = boardEdges();
    expect(edges.length).toBe(56);

    const deg = Array.from({ length: 25 }, () => 0);
    for (const [a, b] of edges) {
      deg[a] += 1;
      deg[b] += 1;
    }
    for (const star of [6, 8, 12, 16, 18]) expect(deg[star]).toBe(8);
    for (const mid of [2, 10, 14, 22]) expect(deg[mid]).toBe(5);
    for (const inner of [7, 11, 13, 17]) expect(deg[inner]).toBe(4);
    for (const deg3 of [0, 4, 20, 24, 1, 3, 5, 9, 15, 19, 21, 23]) {
      expect(deg[deg3]).toBe(3);
    }
  });

  it('has 21 legal opening placements for Goats and valid coordinates', () => {
    expect(legalMoves(START_STATE).length).toBe(21);
    expect(coordOf(0)).toBe('A1');
    expect(coordOf(4)).toBe('E1');
    expect(coordOf(12)).toBe('C3');
    expect(coordOf(24)).toBe('E5');
    expect(formatMoveHuman('+12')).toBe('Place C3');
    expect(formatMoveHuman('0>6')).toBe('A1 → B2');
    expect(formatMoveHuman('0>12j')).toBe('A1 × C3');
    expect(dirsAt(1).length).toBe(4);
    expect(dirsAt(0).length).toBe(8);
  });

  it('enforces exact terminal rules (5 captures, tiger trapped, goat stuck = loss)', () => {
    const tigerWinByCap = decodeState('T...T...............T...T|15|5|G');
    expect(winnerOf(tigerWinByCap)).toBe('T');

    const goatWinByTrap = decodeState('TGGGTGGGGGG.G.GGGGGGTGGGT|0|1|T');
    expect(legalMoves(goatWinByTrap).length).toBe(0);
    expect(winnerOf(goatWinByTrap)).toBe('G');

    // Movement phase: goats completely surrounded by tigers/goats with no empty neighbor -> Tiger wins
    const goatStuck = decodeState('TGGGTGGGGGGGGGGGGGGGTGGGT|0|0|G');
    // Only 21 cells can hold G+T (4T+20G=24, 1 empty). Create a stuck goat position with 4T + 20G?
    // Actually with 1 empty point isolated behind tigers, goats cannot reach it.
    // Put empty at corner 0, tigers blocking 1, 5, 6 and 4th tiger at 24; all other 20 squares are G!
    // No goat is adjacent to 0, so goats have 0 legal moves in movement phase -> Tiger wins!
    const stuckBoard = Array.from({ length: 25 }, (_, i) => {
      if (i === 0) return '.';
      if (i === 1 || i === 5 || i === 6 || i === 24) return 'T';
      return 'G';
    }).join('');
    const stuckState = decodeState(`${stuckBoard}|0|0|G`);
    expect(legalMoves(stuckState).length).toBe(0);
    expect(winnerOf(stuckState)).toBe('T');
    expect(goatStuck.cells.length).toBe(25);
  });

  it('round-trips state and move codecs and validates day/share helpers', () => {
    const key = encodeState(START_STATE);
    expect(encodeState(decodeState(key))).toBe(key);

    for (const mv of ['+12', '0>6', '0>12j']) {
      expect(encodeMove(decodeMove(mv))).toBe(mv);
    }

    expect(currentDayNumber(EPOCH_UTC)).toBe(1);
    expect(currentDayNumber(EPOCH_UTC + 86_400_000 * 6)).toBe(7);
    expect(resolvePuzzleIndex(1, 21)).toBe(0);
    expect(resolvePuzzleIndex(22, 21)).toBe(0);

    const share = buildShareText({
      puzzleNumber: 1,
      kind: 'trap',
      par: 2,
      tries: 2,
      streak: 3,
      beatAlphaZero: true,
    });
    expect(share).toContain('बाघचाल Daily #1');
    expect(share).toContain('🟥🟩');
    expect(share).toContain('Outsmarted AlphaZero');
  });

  it('matches Python bagh_core differential fixture dump when present', () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/diff_positions.json');
    if (!fs.existsSync(fixturePath)) {
      console.warn('Skipping differential check — run tools/export_diff_fixtures.py first');
      return;
    }
    const cases = JSON.parse(fs.readFileSync(fixturePath, 'utf-8')) as Array<{
      key: string;
      moves: string[];
      winner: 'T' | 'G' | null;
      transitions?: Record<string, string>;
    }>;

    expect(cases.length).toBeGreaterThanOrEqual(2000);
    for (const tc of cases) {
      const state = decodeState(tc.key);
      const gotMoves = legalMoves(state).map(encodeMove).sort();
      const expMoves = [...tc.moves].sort();
      expect(gotMoves, `Move mismatch at ${tc.key}`).toEqual(expMoves);
      expect(winnerOf(state), `Winner mismatch at ${tc.key}`).toBe(tc.winner);
      if (tc.transitions) {
        for (const [mvStr, expectedNext] of Object.entries(tc.transitions)) {
          const nextState = applyMove(state, decodeMove(mvStr));
          expect(
            encodeState(nextState),
            `Transition mismatch at ${tc.key} via ${mvStr}`
          ).toBe(expectedNext);
        }
      }
    }
  });

  it('validates every move, reply, and terminal state in puzzles dataset', () => {
    const prodPath = path.resolve(__dirname, '../src/server/puzzles.json');
    const puzzles: PuzzleRecord[] = fs.existsSync(prodPath)
      ? JSON.parse(fs.readFileSync(prodPath, 'utf-8'))
      : (samplePuzzles as unknown as PuzzleRecord[]);

    for (const p of puzzles) {
      const startState = decodeState(p.start);
      expect(startState.turn).toBe(p.side);
      const rootNode = p.nodes[p.start];
      expect(rootNode, `Missing root node for ${p.id}`).toBeDefined();

      const okMoves = Object.entries(rootNode.moves).filter(([, o]) => o.ok);
      expect(okMoves.length, `${p.id} must have unique winning first move`).toBe(1);

      for (const [nodeKey, node] of Object.entries(p.nodes)) {
        const st = decodeState(nodeKey);
        const legalSet = new Set(legalMoves(st).map(encodeMove));

        for (const [mvStr, outcome] of Object.entries(node.moves)) {
          expect(legalSet.has(mvStr), `Illegal move ${mvStr} in ${p.id}`).toBe(true);
          const afterPlayer = applyMove(st, decodeMove(mvStr));

          if (outcome.reply) {
            const oppLegal = new Set(legalMoves(afterPlayer).map(encodeMove));
            expect(
              oppLegal.has(outcome.reply),
              `Illegal reply ${outcome.reply} after ${mvStr} in ${p.id}`
            ).toBe(true);
            const afterOpp = applyMove(afterPlayer, decodeMove(outcome.reply));
            if (outcome.next) {
              expect(encodeState(afterOpp)).toBe(outcome.next);
              expect(p.nodes[outcome.next]).toBeDefined();
            }
          }

          if (outcome.solved && p.kind !== 'hold') {
            const expectedWinner = p.kind === 'trap' ? 'G' : 'T';
            expect(winnerOf(afterPlayer)).toBe(expectedWinner);
          }
        }
      }
    }
  });
});
