import type { PuzzleKind } from './types';
import { KIND_LABEL } from './day';

export function buildShareText(opts: {
  puzzleNumber: number;
  kind: PuzzleKind;
  par: number;
  tries: number;
  streak: number;
  beatAlphaZero?: boolean;
}): string {
  const misses = Math.max(0, Math.min(opts.tries - 1, 5));
  const squares = `${'🟥'.repeat(misses)}🟩`;
  const kindStr =
    opts.kind === 'hold'
      ? 'Hold the Draw'
      : `${KIND_LABEL[opts.kind]} in ${opts.par}`;
  const bonus = opts.beatAlphaZero ? ' · Outsmarted AlphaZero' : '';
  return [
    `बाघचाल Daily #${opts.puzzleNumber} · ${kindStr}`,
    `${squares}  ${opts.tries} ${opts.tries === 1 ? 'try' : 'tries'} · 🔥 ${opts.streak}${bonus}`,
    `r/BaghChalDaily`,
  ].join('\n');
}
