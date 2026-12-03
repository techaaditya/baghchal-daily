import React, { useState } from 'react';
import { buildShareText } from '../../shared/share';
import type {
  HeatmapResponse,
  PublicPuzzleMeta,
  StreakState,
} from '../../shared/types';

interface ResultCardProps {
  puzzle: PublicPuzzleMeta;
  tries: number;
  streak: StreakState;
  heatmap: HeatmapResponse | null;
  showingHeatmap: boolean;
  onToggleHeatmap: () => void;
  onOpenArchive: () => void;
  onOpenComments?: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  puzzle,
  tries,
  streak,
  heatmap,
  showingHeatmap,
  onToggleHeatmap,
  onOpenArchive,
  onOpenComments,
}) => {
  const [copied, setCopied] = useState(false);

  const alphaBlundered = Boolean(
    heatmap?.entries.some((e) => !e.isOptimal && e.bots.includes('AlphaZero'))
  );

  const topTrap = heatmap?.entries.find(
    (e) => !e.isOptimal && (e.pct > 0 || e.bots.length > 0)
  );

  const handleCopy = async () => {
    const text = buildShareText({
      puzzleNumber: puzzle.number,
      kind: puzzle.kind,
      par: puzzle.par,
      tries,
      streak: streak.current,
      beatAlphaZero: alphaBlundered && tries === 1,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      style={{
        background: 'var(--bg-card)',
        border: '1.5px solid var(--accent-moss)',
        borderRadius: 14,
        padding: '12px 14px',
        boxShadow: 'var(--shadow-soft)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: '0.98rem', color: 'var(--accent-moss)' }}>
          Solved in {tries} {tries === 1 ? 'try' : 'tries'}
        </strong>
        <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>
          Streak: {streak.current} (Best {streak.best})
        </span>
      </div>

      {topTrap && (
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
          {topTrap.pct > 0 ? `${topTrap.pct}% of Redditors` : 'Our AI'}
          {topTrap.bots.length > 0 && topTrap.pct > 0
            ? ` — plus ${topTrap.bots.join(' & ')} —`
            : topTrap.bots.length > 0
            ? ` (${topTrap.bots.join(' & ')})`
            : ''}{' '}
          fell for the top trap on move 1.
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <button className="btn btn-indigo" onClick={onToggleHeatmap} style={{ flex: 1 }}>
          {showingHeatmap ? 'Hide Heatmap' : 'Crowd Heatmap'}
        </button>
        <button className="btn btn-primary" onClick={handleCopy} style={{ flex: 1 }}>
          {copied ? 'Copied!' : 'Copy Result'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6 }}>
        {onOpenComments && (
          <button className="btn" onClick={onOpenComments} style={{ flex: 1 }}>
            Discuss Thread
          </button>
        )}
        <button className="btn" onClick={onOpenArchive} style={{ flex: 1 }}>
          Play Archive
        </button>
      </div>
    </div>
  );
};
