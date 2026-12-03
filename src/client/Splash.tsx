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

  useEffect(() => {
    fetch('/api/init')
      .then((r) => r.json())
      .then((d: InitResponse) => setData(d))
      .catch(() => {});
  }, []);

  const previewState = data ? decodeState(data.puzzle.start) : null;

  return (
    <main className="app-shell" style={{ justifyContent: 'center', alignItems: 'center', gap: 14 }}>
      <div className="wordmark" style={{ fontSize: '1.35rem' }}>
        <span className="wordmark-ne" style={{ fontSize: '1.5rem' }}>बाघचाल</span>
        <span className="wordmark-en" style={{ fontSize: '1.35rem' }}>Bagh Chal Daily</span>
      </div>

      <div style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
        {data
          ? `Puzzle #${data.puzzle.number} · ${KIND_LABEL[data.puzzle.kind]} · ${data.puzzle.dayLabel}`
          : 'One solver-verified tiger puzzle a day'}
      </div>

      {previewState && (
        <div style={{ width: 190, height: 190, pointerEvents: 'none' }}>
          <BoardSVG
            state={previewState}
            legal={[]}
            selectedIndex={null}
            onPointClick={() => {}}
          />
        </div>
      )}

      {data && (
        <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
          {data.stats.solvers > 0
            ? `${data.stats.solvers} solved today · ${data.stats.firstTryRate}% first-try`
            : 'Be one of the first to solve today'}
          {data.user.streak.current > 0 ? ` · 🔥 ${data.user.streak.current} streak` : ''}
        </div>
      )}

      <button
        className="btn btn-primary"
        onClick={onLaunchGame}
        style={{ width: '100%', maxWidth: 260, minHeight: 46, fontSize: '1rem' }}
      >
        {data?.user.state.solved ? 'View Result & Heatmap' : 'Play Today’s Puzzle'}
      </button>
    </main>
  );
};
