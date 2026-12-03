import React, { useMemo, useRef } from 'react';
import { SIZE, boardEdges, colOf, coordOf, indexOf, rowOf } from '../../shared/rules';
import type { BoardState, HeatmapEntry, Move } from '../../shared/types';

export interface LastMoveVisual {
  from: number | null;
  to: number;
  isCapture?: boolean;
  isOpponent?: boolean;
}

interface BoardSVGProps {
  state: BoardState;
  legal: Move[];
  selectedIndex: number | null;
  lastMove?: LastMoveVisual | null;
  shaking?: boolean;
  solvedGlow?: boolean;
  compact?: boolean;
  heatmap?: HeatmapEntry[] | null;
  onPointClick: (index: number) => void;
}

const PAD = 42;
const STEP = 74;
const VIEW = PAD * 2 + STEP * 4;
const COLS = ['A', 'B', 'C', 'D', 'E'];
const ROWS = ['1', '2', '3', '4', '5'];

const ptX = (i: number) => PAD + colOf(i) * STEP;
const ptY = (i: number) => PAD + rowOf(i) * STEP;

export const BoardSVG: React.FC<BoardSVGProps> = ({
  state,
  legal,
  selectedIndex,
  lastMove,
  shaking = false,
  solvedGlow = false,
  compact = false,
  heatmap = null,
  onPointClick,
}) => {
  const edges = useMemo(() => boardEdges(), []);
  const pointRefs = useRef<Array<SVGGElement | null>>([]);

  const handleArrowKey = (e: React.KeyboardEvent<SVGGElement>, i: number) => {
    const r = rowOf(i);
    const c = colOf(i);
    let nr = r;
    let nc = c;
    if (e.key === 'ArrowRight') nc = (c + 1) % SIZE;
    else if (e.key === 'ArrowLeft') nc = (c - 1 + SIZE) % SIZE;
    else if (e.key === 'ArrowDown') nr = (r + 1) % SIZE;
    else if (e.key === 'ArrowUp') nr = (r - 1 + SIZE) % SIZE;
    else return;
    e.preventDefault();
    const target = indexOf(nr, nc);
    pointRefs.current[target]?.focus();
  };

  const movableSources = useMemo(() => {
    const set = new Set<number>();
    if (state.turn === 'G' && state.hand > 0) return set;
    for (const m of legal) {
      if (m.from !== null) set.add(m.from);
    }
    return set;
  }, [legal, state.turn, state.hand]);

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

  const heatmapVisuals = useMemo(() => {
    if (!heatmap) return [];
    const visible = heatmap
      .filter((e) => e.isOptimal || e.pct > 0 || e.bots.length > 0)
      .slice(0, 6);

    const parsed = visible
      .map((entry) => {
        if (entry.move.startsWith('+')) {
          const to = Number(entry.move.slice(1));
          return { entry, from: null as number | null, to };
        }
        const [fromStr, toStr] = entry.move.replace('j', '').split('>');
        return { entry, from: Number(fromStr), to: Number(toStr) };
      })
      .filter((p) => !Number.isNaN(p.to) && (p.from === null || !Number.isNaN(p.from)));

    const toCounts = new Map<number, number>();
    const fromCounts = new Map<number, number>();
    for (const p of parsed) {
      toCounts.set(p.to, (toCounts.get(p.to) ?? 0) + 1);
      if (p.from !== null) {
        fromCounts.set(p.from, (fromCounts.get(p.from) ?? 0) + 1);
      }
    }

    const usedCoords = new Set<string>();
    return parsed.map((p) => {
      let bx = ptX(p.to);
      let by = ptY(p.to);

      if (p.from !== null) {
        const toCollides = (toCounts.get(p.to) ?? 0) > 1;
        const fromCollides = (fromCounts.get(p.from) ?? 0) > 1;
        if (toCollides && !fromCollides) {
          bx = ptX(p.from);
          by = ptY(p.from);
        } else if (toCollides && fromCollides) {
          bx = (ptX(p.from) + ptX(p.to)) / 2;
          by = (ptY(p.from) + ptY(p.to)) / 2;
        }
      }

      const key = `${Math.round(bx)},${Math.round(by)}`;
      if (usedCoords.has(key) && p.from !== null) {
        bx = (ptX(p.from) + ptX(p.to)) / 2;
        by = (ptY(p.from) + ptY(p.to)) / 2;
      }
      usedCoords.add(`${Math.round(bx)},${Math.round(by)}`);

      return { ...p, bx, by };
    });
  }, [heatmap]);

  return (
    <svg
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      className={`board-svg ${shaking ? 'board-shake' : ''}`}
      role="grid"
      aria-label="Bagh Chal 5 by 5 board"
    >
      <defs>
        <pattern
          id="lokta-weave"
          width="24"
          height="24"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 12 Q6 10 12 12 T24 12 M12 0 Q10 6 12 12 T12 24"
            fill="none"
            stroke="var(--line-ink)"
            strokeOpacity="0.04"
            strokeWidth="1"
          />
        </pattern>
        <marker
          id="arrow-opt"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-moss)" />
        </marker>
        <marker
          id="arrow-trap"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--tiger)" />
        </marker>
      </defs>

      {/* Lokta parchment frame */}
      <rect
        x={8}
        y={8}
        width={VIEW - 16}
        height={VIEW - 16}
        rx={16}
        fill="var(--bg-card)"
        stroke="var(--line-ink)"
        strokeWidth={2}
        strokeOpacity={0.38}
      />
      <rect
        x={12}
        y={12}
        width={VIEW - 24}
        height={VIEW - 24}
        rx={12}
        fill="url(#lokta-weave)"
        stroke="var(--line-ink)"
        strokeWidth={1}
        strokeOpacity={0.14}
      />

      {/* Coordinate labels A-E / 1-5 on full board */}
      {!compact &&
        COLS.map((c, idx) => (
          <text
            key={c}
            x={PAD + idx * STEP}
            y={23}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="700"
            fill="var(--ink-muted)"
            opacity={0.78}
          >
            {c}
          </text>
        ))}
      {!compact &&
        ROWS.map((r, idx) => (
          <text
            key={r}
            x={21}
            y={PAD + idx * STEP + 4}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="700"
            fill="var(--ink-muted)"
            opacity={0.78}
          >
            {r}
          </text>
        ))}

      {/* Printed ink lines (56 Bagh Chal edges) */}
      {edges.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={ptX(a)}
          y1={ptY(a)}
          x2={ptX(b)}
          y2={ptY(b)}
          stroke="var(--line-ink)"
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeOpacity={0.78}
        />
      ))}

      {/* Last move trajectory trail */}
      {!heatmap && lastMove && lastMove.from !== null && (
        <line
          x1={ptX(lastMove.from)}
          y1={ptY(lastMove.from)}
          x2={ptX(lastMove.to)}
          y2={ptY(lastMove.to)}
          stroke={lastMove.isCapture ? 'var(--tiger)' : 'var(--accent-amber)'}
          strokeWidth={lastMove.isCapture ? 6 : 4.5}
          strokeLinecap="round"
          strokeOpacity={0.55}
          strokeDasharray={lastMove.isCapture ? '8 5' : undefined}
        />
      )}

      {/* Heatmap directional arrows (drawn cleanly over edges) */}
      {heatmap &&
        heatmapVisuals.map(
          (v) =>
            v.from !== null && (
              <line
                key={`hm-arrow-${v.entry.move}`}
                x1={ptX(v.from)}
                y1={ptY(v.from)}
                x2={ptX(v.to)}
                y2={ptY(v.to)}
                stroke={v.entry.isOptimal ? 'var(--accent-moss)' : 'var(--tiger)'}
                strokeWidth={v.entry.isOptimal ? 4.5 : 3.5}
                strokeLinecap="round"
                strokeOpacity={v.entry.isOptimal ? 0.8 : 0.65}
                strokeDasharray={v.entry.isOptimal ? undefined : '6 4'}
                markerEnd={v.entry.isOptimal ? 'url(#arrow-opt)' : 'url(#arrow-trap)'}
              />
            )
        )}

      {/* 25 board intersections and pieces */}
      {state.cells.map((cell, i) => {
        const cx = ptX(i);
        const cy = ptY(i);
        const isSelected = selectedIndex === i;
        const isLegalTarget = legalTargets.has(i);
        const isMovable = !heatmap && selectedIndex === null && movableSources.has(i);
        const isLastTo = !heatmap && lastMove && lastMove.to === i;
        const isLastFrom = !heatmap && lastMove && lastMove.from === i;
        const coord = coordOf(i);
        const pieceDesc = cell === 'T' ? 'Tiger' : cell === 'G' ? 'Goat' : 'Empty';
        const actionHint = isLegalTarget
          ? ', legal destination'
          : isSelected
          ? ', selected'
          : isMovable
          ? ', selectable'
          : '';
        const label = `${coord} (Row ${rowOf(i) + 1} Col ${colOf(i) + 1}), ${pieceDesc}${actionHint}`;

        return (
          <g
            key={i}
            ref={(el) => {
              pointRefs.current[i] = el;
            }}
            transform={`translate(${cx}, ${cy})`}
            role={compact ? undefined : 'button'}
            tabIndex={compact ? undefined : 0}
            aria-label={compact ? undefined : label}
            aria-pressed={compact ? undefined : isSelected}
            onClick={compact ? undefined : () => onPointClick(i)}
            onKeyDown={
              compact
                ? undefined
                : (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onPointClick(i);
                    } else if (e.key.startsWith('Arrow')) {
                      handleArrowKey(e, i);
                    }
                  }
            }
            style={{ cursor: compact ? 'default' : 'pointer' }}
          >
            {/* Generous touch target */}
            <circle r={30} fill="transparent" />
            <circle r={4} fill="var(--line-ink)" opacity={0.68} />

            {/* Last move halo */}
            {(isLastTo || isLastFrom) && (
              <circle
                r={isLastTo ? 23 : 16}
                fill={lastMove?.isCapture ? 'var(--tiger)' : 'var(--accent-amber)'}
                fillOpacity={isLastTo ? 0.22 : 0.14}
                stroke={lastMove?.isCapture ? 'var(--tiger)' : 'var(--accent-amber)'}
                strokeWidth={1.6}
                strokeOpacity={0.75}
              />
            )}

            {/* Subtle selectable ring for active side's movable pieces */}
            {isMovable && (
              <circle
                r={21}
                fill="none"
                stroke="var(--accent-indigo)"
                strokeWidth={1.6}
                strokeDasharray="4 3"
                strokeOpacity={0.55}
              />
            )}

            {/* Selected piece ring */}
            {isSelected && (
              <circle
                r={25}
                fill="var(--accent-indigo)"
                fillOpacity={0.14}
                stroke="var(--accent-indigo)"
                strokeWidth={3}
              />
            )}

            {/* Pulsing legal destination dot */}
            {!heatmap && isLegalTarget && (
              <circle
                className="legal-pulse"
                r={11.5}
                fill="var(--accent-indigo)"
                fillOpacity={0.28}
                stroke="var(--accent-indigo)"
                strokeWidth={2.6}
              />
            )}

            {/* Moss victory lock ring around trapped tigers */}
            {!heatmap && solvedGlow && cell === 'T' && (
              <circle
                className="victory-ring"
                r={24}
                fill="var(--accent-moss)"
                fillOpacity={0.2}
                stroke="var(--accent-moss)"
                strokeWidth={2.5}
              />
            )}

            {/* Geometric colorblind-safe Tiger (vermilion triangle + 3 white stripes) */}
            {cell === 'T' && (
              <g className={`piece-group ${isLastTo ? 'piece-pop' : ''}`}>
                <path
                  d="M 0 -19 L 18 14 Q 20 18 15 18 L -15 18 Q -20 18 -18 14 Z"
                  fill="var(--tiger)"
                  stroke="var(--ink)"
                  strokeWidth={2}
                />
                <line x1={-4} y1={-4} x2={4} y2={-4} stroke="#fffaf2" strokeWidth={2} strokeLinecap="round" />
                <line x1={-6.5} y1={2} x2={6.5} y2={2} stroke="#fffaf2" strokeWidth={2.2} strokeLinecap="round" />
                <line x1={-9.5} y1={8.5} x2={9.5} y2={8.5} stroke="#fffaf2" strokeWidth={2.2} strokeLinecap="round" />
              </g>
            )}

            {/* Geometric colorblind-safe Goat (parchment circle + curved horns) */}
            {cell === 'G' && (
              <g className={`piece-group ${isLastTo ? 'piece-pop' : ''}`}>
                <path
                  d="M -6 -12 Q -10 -18 -13 -20 M 6 -12 Q 10 -18 13 -20"
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={2.5}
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

          </g>
        );
      })}

      {/* Collision-free Crowd Heatmap + Bot Blunder Pin layer (rendered above pieces) */}
      {heatmap &&
        heatmapVisuals.map((v) => {
          const { entry, bx, by } = v;
          const placeBelow = by < PAD + STEP * 0.7;
          const botLabel =
            entry.bots.length === 3
              ? 'All 3 AI'
              : entry.bots.length === 2
              ? `${entry.bots[0].slice(0, 2)}+${entry.bots[1].slice(0, 2)}`
              : entry.bots[0] ?? '';
          return (
            <g
              key={`hm-pin-${entry.move}`}
              transform={`translate(${bx}, ${by})`}
              style={{ pointerEvents: 'none' }}
            >
              <circle
                r={20}
                fill={entry.isOptimal ? 'var(--accent-moss)' : 'var(--tiger)'}
                fillOpacity={Math.max(0.72, Math.min(0.94, entry.pct / 100 + 0.52))}
                stroke="#fffaf2"
                strokeWidth={2.2}
              />
              <text
                y={4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="800"
                fill="#ffffff"
              >
                {entry.pct > 0 ? `${entry.pct}%` : entry.isOptimal ? '✓' : 'AI'}
              </text>
              {entry.bots.length > 0 && (
                <g transform={`translate(0, ${placeBelow ? 25 : -24})`}>
                  <rect
                    x={entry.bots.length > 1 ? -33 : -29}
                    y={-9}
                    width={entry.bots.length > 1 ? 66 : 58}
                    height={16}
                    rx={8}
                    fill="var(--ink)"
                    stroke="var(--bg-paper)"
                    strokeWidth={1.2}
                  />
                  <text
                    y={2.5}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="var(--bg-paper)"
                  >
                    {botLabel}
                  </text>
                </g>
              )}
            </g>
          );
        })}
    </svg>
  );
};
