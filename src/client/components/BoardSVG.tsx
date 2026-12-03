import React, { useMemo } from 'react';
import { boardEdges, colOf, rowOf } from '../../shared/rules';
import type { BoardState, HeatmapEntry, Move } from '../../shared/types';

interface BoardSVGProps {
  state: BoardState;
  legal: Move[];
  selectedIndex: number | null;
  lastMove?: { from: number | null; to: number } | null;
  shaking?: boolean;
  heatmap?: HeatmapEntry[] | null;
  onPointClick: (index: number) => void;
}

const PAD = 38;
const STEP = 76;
const VIEW = PAD * 2 + STEP * 4;

const ptX = (i: number) => PAD + colOf(i) * STEP;
const ptY = (i: number) => PAD + rowOf(i) * STEP;

export const BoardSVG: React.FC<BoardSVGProps> = ({
  state,
  legal,
  selectedIndex,
  lastMove,
  shaking = false,
  heatmap = null,
  onPointClick,
}) => {
  const edges = useMemo(() => boardEdges(), []);

  const legalTargets = useMemo(() => {
    const set = new Set<number>();
    for (const m of legal) {
      if (state.turn === 'G' && state.hand > 0) {
        set.add(m.to);
      } else if (selectedIndex !== null && m.from === selectedIndex) {
        set.add(m.to);
      }
    }
    return set;
  }, [legal, selectedIndex, state.turn, state.hand]);

  const heatmapByTarget = useMemo(() => {
    if (!heatmap) return new Map<number, HeatmapEntry>();
    const map = new Map<number, HeatmapEntry>();
    for (const entry of heatmap) {
      const target = entry.move.startsWith('+')
        ? Number(entry.move.slice(1))
        : Number(entry.move.replace('j', '').split('>')[1]);
      if (!Number.isNaN(target) && !map.has(target)) {
        map.set(target, entry);
      }
    }
    return map;
  }, [heatmap]);

  return (
    <svg
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      className={`board-svg ${shaking ? 'board-shake' : ''}`}
      role="grid"
      aria-label="Bagh Chal 5 by 5 board"
    >
      <rect
        x={12}
        y={12}
        width={VIEW - 24}
        height={VIEW - 24}
        rx={14}
        fill="var(--bg-card)"
        stroke="var(--line-ink)"
        strokeWidth={2}
        strokeOpacity={0.35}
      />

      {edges.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={ptX(a)}
          y1={ptY(a)}
          x2={ptX(b)}
          y2={ptY(b)}
          stroke="var(--line-ink)"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeOpacity={0.78}
        />
      ))}

      {state.cells.map((cell, i) => {
        const cx = ptX(i);
        const cy = ptY(i);
        const isSelected = selectedIndex === i;
        const isLegalTarget = legalTargets.has(i);
        const isLast = lastMove && (lastMove.to === i || lastMove.from === i);
        const heat = heatmapByTarget.get(i);
        const label = `Row ${rowOf(i) + 1} Column ${colOf(i) + 1}, ${
          cell === 'T' ? 'Tiger' : cell === 'G' ? 'Goat' : 'Empty'
        }`;

        return (
          <g
            key={i}
            transform={`translate(${cx}, ${cy})`}
            role="button"
            tabIndex={0}
            aria-label={label}
            onClick={() => onPointClick(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPointClick(i);
              }
            }}
            style={{ cursor: 'pointer' }}
          >
            <circle r={28} fill="transparent" />
            <circle r={4} fill="var(--line-ink)" opacity={0.65} />

            {isLast && (
              <circle
                r={22}
                fill="var(--accent-amber)"
                fillOpacity={0.2}
                stroke="var(--accent-amber)"
                strokeWidth={1.5}
              />
            )}

            {isSelected && (
              <circle
                r={24}
                fill="none"
                stroke="var(--accent-indigo)"
                strokeWidth={3}
              />
            )}

            {!heatmap && isLegalTarget && (
              <circle
                className="legal-pulse"
                r={11}
                fill="var(--accent-indigo)"
                fillOpacity={0.28}
                stroke="var(--accent-indigo)"
                strokeWidth={2.5}
              />
            )}

            {cell === 'T' && (
              <g className="piece-group">
                <path
                  d="M 0 -19 L 18 14 Q 20 18 15 18 L -15 18 Q -20 18 -18 14 Z"
                  fill="var(--tiger)"
                  stroke="var(--ink)"
                  strokeWidth={2}
                />
                <line x1={-6} y1={2} x2={6} y2={2} stroke="#fffaf2" strokeWidth={2.2} strokeLinecap="round" />
                <line x1={-9} y1={8} x2={9} y2={8} stroke="#fffaf2" strokeWidth={2.2} strokeLinecap="round" />
                <line x1={-4} y1={-4} x2={4} y2={-4} stroke="#fffaf2" strokeWidth={2} strokeLinecap="round" />
              </g>
            )}

            {cell === 'G' && (
              <g className="piece-group">
                <path
                  d="M -7 -13 L -11 -20 M 7 -13 L 11 -20"
                  stroke="var(--ink)"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                />
                <circle
                  r={14}
                  fill="var(--goat-fill)"
                  stroke="var(--goat-stroke)"
                  strokeWidth={2.4}
                />
                <circle r={4} fill="var(--ink)" opacity={0.25} />
              </g>
            )}

            {heat && (
              <g>
                <circle
                  r={22}
                  fill={heat.isOptimal ? 'var(--accent-moss)' : 'var(--tiger)'}
                  fillOpacity={Math.max(0.24, Math.min(0.75, heat.pct / 100 + 0.2))}
                  stroke={heat.isOptimal ? 'var(--accent-moss)' : 'var(--tiger)'}
                  strokeWidth={2.5}
                />
                <text y={4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff">
                  {heat.pct > 0 ? `${heat.pct}%` : heat.isOptimal ? '✓' : 'AI'}
                </text>
                {heat.bots.length > 0 && (
                  <g transform="translate(0, -24)">
                    <rect x={-26} y={-10} width={52} height={15} rx={6} fill="var(--ink)" />
                    <text y={1} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--bg-paper)">
                      {heat.bots[0]}
                    </text>
                  </g>
                )}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};
