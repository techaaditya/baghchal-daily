import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  START_STATE,
  applyMove,
  decodeMove,
  decodeState,
  encodeMove,
  encodeState,
  legalMoves,
  winnerOf,
} from '../src/shared/rules';
import type { PuzzleRecord } from '../src/shared/types';
import samplePuzzles from '../src/server/puzzles.sample.json';

describe('Bagh Chal TypeScript Rules Engine', () => {
  it('has 21 legal opening placements for Goats', () => {
    expect(legalMoves(START_STATE).length).toBe(21);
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
    }>;

    expect(cases.length).toBeGreaterThanOrEqual(500);
    for (const tc of cases) {
      const state = decodeState(tc.key);
      const gotMoves = legalMoves(state).map(encodeMove).sort();
      const expMoves = [...tc.moves].sort();
      expect(gotMoves, `Move mismatch at ${tc.key}`).toEqual(expMoves);
      expect(winnerOf(state), `Winner mismatch at ${tc.key}`).toBe(tc.winner);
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
