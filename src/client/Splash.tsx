import React, { useEffect, useState } from 'react';
import { KIND_LABEL } from '../shared/day';
import { decodeState } from '../shared/rules';
import type { InitResponse } from '../shared/types';
import { BoardSVG } from './components/BoardSVG';
import './styles/theme.css';

interface SplashProps {
  onLaunchGame: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export const Splash: React.FC<SplashProps> = ({ onLaunchGame }) => {
  const [data, setData] = useState<InitResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    fetch('/api/init', { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Init failed');
        return r.json();
      })
      .then((d: InitResponse) => {
        if (active) setData(d);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const previewState = data ? decodeState(data.puzzle.start) : null;

  return (
    <main className="splash-shell">
      <div className="wordmark" style={{ fontSize: '1.35rem' }}>
        <span className="wordmark-ne" style={{ fontSize: '1.5rem' }}>
          बाघचाल
        </span>
        <span className="wordmark-en" style={{ fontSize: '1.32rem' }}>
          Bagh Chal Daily
        </span>
      </div>

      {data ? (
        <div className="badge-row">
          <span className="meta-pill">Puzzle #{data.puzzle.number}</span>
          <span className={`meta-pill kind-${data.puzzle.kind}`}>
            {data.puzzle.dayLabel} · {KIND_LABEL[data.puzzle.kind]}
          </span>
          <span className="meta-pill" style={{ textTransform: 'capitalize' }}>
            {data.puzzle.difficulty}
          </span>
        </div>
      ) : (
        <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
          {loadFailed
            ? 'One solver-verified tiger puzzle a day'
            : 'Loading today’s verified tiger puzzle…'}
        </div>
      )}

      {previewState && (
        <div className="splash-board-wrap">
          <BoardSVG
            state={previewState}
            legal={[]}
            selectedIndex={null}
            compact
            onPointClick={() => {}}
          />
        </div>
      )}

      {data && (
        <div
          style={{
            fontSize: '0.88rem',
            fontWeight: 700,
            textAlign: 'center',
            maxWidth: 340,
            lineHeight: 1.25,
          }}
        >
          {data.puzzle.goal}
        </div>
      )}

      {data && (
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
          {data.stats.solvers > 0
            ? `${data.stats.solvers} solved today · ${data.stats.firstTryRate}% first-try`
            : 'Be one of the first to solve today'}
          {data.user.streak.current > 0 ? ` · 🔥 ${data.user.streak.current} streak` : ''}
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary"
        onClick={onLaunchGame}
        style={{ width: '100%', maxWidth: 268, minHeight: 46, fontSize: '0.98rem' }}
      >
        {data?.user.state.solved ? 'View Result & Heatmap' : 'Play Today’s Puzzle'}
      </button>
    </main>
  );
};
