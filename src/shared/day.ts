export const EPOCH_UTC = Date.UTC(2026, 11, 8, 0, 0, 0);

export function currentDayNumber(nowMs: number = Date.now()): number {
  const diff = Math.floor((nowMs - EPOCH_UTC) / 86_400_000) + 1;
  return Math.max(1, diff);
}

export function resolvePuzzleIndex(dayNo: number, totalPuzzles: number): number {
  if (totalPuzzles <= 0) return 0;
  return ((dayNo - 1) % totalPuzzles + totalPuzzles) % totalPuzzles;
}

export const KIND_LABEL: Record<string, string> = {
  trap: 'Trap',
  strike: 'Strike',
  hold: 'Hold',
};
