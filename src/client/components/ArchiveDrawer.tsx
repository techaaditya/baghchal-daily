import React from 'react';
import { KIND_LABEL } from '../../shared/day';
import type { ArchiveEntry } from '../../shared/types';

interface ArchiveDrawerProps {
  puzzles: ArchiveEntry[];
  currentPuzzleNumber: number;
  onSelect: (puzzleNumber: number) => void;
  onClose: () => void;
}

export const ArchiveDrawer: React.FC<ArchiveDrawerProps> = ({
  puzzles,
  currentPuzzleNumber,
  onSelect,
  onClose,
}) => {
  const solvedCount = puzzles.filter((p) => p.solved).length;

  // Group into 7-day Mon-Sun weeks
  const weeks: ArchiveEntry[][] = [];
  for (let i = 0; i < puzzles.length; i += 7) {
    weeks.push(puzzles.slice(i, i + 7));
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Weekly Puzzle Archive"
      onClick={onClose}
    >
      <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem' }}>
              Puzzle Archive
            </strong>
            <span className="meta-pill">
              {solvedCount}/{puzzles.length} solved
            </span>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="archive-weeks">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="archive-week-block">
              <div className="archive-week-title">Week {wIdx + 1}</div>
              <div className="archive-cal-grid">
                {week.map((item) => {
                  const isCurrent = item.number === currentPuzzleNumber;
                  const isBoss = item.difficulty === 'boss';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`archive-day-btn ${item.solved ? 'is-solved' : ''} ${
                        isCurrent ? 'is-current' : ''
                      } kind-${item.kind}`}
                      onClick={() => onSelect(item.number)}
                      aria-label={`Puzzle ${item.number}, ${item.dayLabel}, ${
                        KIND_LABEL[item.kind]
                      }, ${item.difficulty}${item.solved ? ', solved' : ''}`}
                    >
                      <span className="archive-day-label">
                        {item.dayLabel}
                        {isBoss ? ' ★' : ''}
                      </span>
                      <span className="archive-day-num">#{item.number}</span>
                      <span className="archive-day-kind">
                        {item.solved ? '✓' : KIND_LABEL[item.kind].slice(0, 4)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
