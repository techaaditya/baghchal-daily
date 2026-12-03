import React, { useState } from 'react';
import { formatMoveHuman } from '../../shared/rules';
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

function copyFallback(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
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
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');

  const alphaBlundered = Boolean(
    heatmap?.entries.some((e) => !e.isOptimal && e.bots.includes('AlphaZero'))
  );

  const topTrap = heatmap?.entries.find(
    (e) => !e.isOptimal && (e.pct > 0 || e.bots.length > 0)
  );

  const legendEntries = heatmap
    ? heatmap.entries
        .filter((e) => e.isOptimal || e.pct > 0 || e.bots.length > 0)
        .slice(0, 3)
    : [];

  const handleCopy = async () => {
    const text = buildShareText({
      puzzleNumber: puzzle.number,
      kind: puzzle.kind,
      par: puzzle.par,
      tries,
      streak: streak.current,
      beatAlphaZero: alphaBlundered && tries === 1,
    });
    let ok: boolean;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      } else {
        ok = copyFallback(text);
      }
    } catch {
      ok = copyFallback(text);
    }
    setCopied(ok ? 'copied' : 'failed');
    window.setTimeout(() => setCopied('idle'), 1900);
  };

  return (
    <section className="result-card" aria-label="Puzzle solved summary">
      <div className="result-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '0.94rem', color: 'var(--accent-moss)' }}>
            Solved in {tries} {tries === 1 ? 'try' : 'tries'}
          </strong>
          {alphaBlundered && tries === 1 && (
            <span className="meta-pill kind-trap" style={{ fontSize: '0.7rem' }}>
              Outsmarted AlphaZero
            </span>
          )}
        </div>
        <span style={{ fontSize: '0.82rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
          🔥 {streak.current} (Best {streak.best})
        </span>
      </div>

      {showingHeatmap && legendEntries.length > 0 ? (
        <div className="heatmap-legend" aria-label="Move distribution legend">
          {legendEntries.map((entry) => (
            <span
              key={entry.move}
              className={`legend-chip ${entry.isOptimal ? 'is-opt' : 'is-trap'}`}
            >
              <span>{entry.isOptimal ? '✓' : '✕'}</span>
              <span>{formatMoveHuman(entry.move)}</span>
              {entry.pct > 0 && <span>{entry.pct}%</span>}
              {entry.bots.length > 0 && (
                <span className="legend-bot">
                  {entry.bots.length === 3 ? 'All 3 AI' : entry.bots.join('+')}
                </span>
              )}
            </span>
          ))}
        </div>
      ) : (
        topTrap && (
          <div style={{ fontSize: '0.79rem', color: 'var(--ink-muted)', lineHeight: 1.3 }}>
            {topTrap.pct > 0 ? `${topTrap.pct}% of Redditors` : ''}
            {topTrap.pct > 0 && topTrap.bots.length > 0
              ? ` — plus ${topTrap.bots.join(', ')} —`
              : topTrap.bots.length > 0
              ? `${topTrap.bots.join(', ')}`
              : ''}{' '}
            fell for <strong>{formatMoveHuman(topTrap.move)}</strong> on move 1.
          </div>
        )
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className="btn btn-indigo"
          onClick={onToggleHeatmap}
          aria-pressed={showingHeatmap}
          style={{ flex: 1.15 }}
        >
          {showingHeatmap ? 'Hide Heatmap' : 'Crowd Heatmap'}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void handleCopy()}
          style={{ flex: 1 }}
        >
          {copied === 'copied'
            ? 'Copied!'
            : copied === 'failed'
            ? 'Copy Failed'
            : 'Copy Result'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6 }}>
        {onOpenComments && (
          <button
            type="button"
            className="btn"
            onClick={onOpenComments}
            style={{ flex: 1 }}
          >
            Discuss Thread
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={onOpenArchive}
          style={{ flex: 1 }}
        >
          Archive (21)
        </button>
      </div>
    </section>
  );
};
