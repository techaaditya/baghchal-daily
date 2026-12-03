import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KIND_LABEL } from '../shared/day';
import {
  applyMove,
  decodeMove,
  decodeState,
  encodeMove,
  encodeState,
  legalMoves,
} from '../shared/rules';
import type {
  ArchiveEntry,
  BoardState,
  HeatmapResponse,
  InitResponse,
  MoveResponse,
  PublicPuzzleMeta,
  StreakState,
} from '../shared/types';
import { BoardSVG } from './components/BoardSVG';
import { ResultCard } from './components/ResultCard';
import './styles/theme.css';

export const App: React.FC = () => {
  const [puzzle, setPuzzle] = useState<PublicPuzzleMeta | null>(null);
  const [state, setState] = useState<BoardState | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<{ from: number | null; to: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [tries, setTries] = useState(0);
  const [solved, setSolved] = useState(false);
  const [streak, setStreak] = useState<StreakState>({ current: 0, best: 0, lastDay: 0 });
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [archive, setArchive] = useState<ArchiveEntry[] | null>(null);

  const loadPuzzle = useCallback(async (puzzleNo?: number) => {
    setBusy(true);
    setFeedback(null);
    setSelected(null);
    setLastMove(null);
    setHeatmap(null);
    setShowHeatmap(false);
    try {
      const url = puzzleNo ? `/api/init?puzzle=${puzzleNo}` : '/api/init';
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to load puzzle');
      const data = (await res.json()) as InitResponse;
      setPuzzle(data.puzzle);
      setState(decodeState(data.puzzle.start));
      setTries(data.user.state.tries);
      setSolved(data.user.state.solved);
      setStreak(data.user.streak);
    } catch {
      setFeedback({ kind: 'error', text: 'Could not load puzzle. Tap Retry.' });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadPuzzle();
  }, [loadPuzzle]);

  const legal = useMemo(() => (state && !solved && !busy ? legalMoves(state) : []), [state, solved, busy]);

  const resetToStart = () => {
    if (!puzzle) return;
    setState(decodeState(puzzle.start));
    setSelected(null);
    setLastMove(null);
    setFeedback(null);
  };

  const fetchHeatmap = useCallback(async (puzzleNo: number) => {
    const res = await fetch(`/api/heatmap/${puzzleNo}`);
    if (res.ok) {
      const hm = (await res.json()) as HeatmapResponse;
      setHeatmap(hm);
    }
  }, []);

  useEffect(() => {
    if (solved && puzzle && !heatmap) {
      void fetchHeatmap(puzzle.number);
    }
  }, [solved, puzzle, heatmap, fetchHeatmap]);

  const submitMove = async (moveStr: string, beforeState: BoardState) => {
    if (!puzzle) return;
    const nodeKey = encodeState(beforeState);
    const decoded = decodeMove(moveStr);
    const optimistic = applyMove(beforeState, decoded);

    setBusy(true);
    setSelected(null);
    setState(optimistic);
    setLastMove({ from: decoded.from, to: decoded.to });

    try {
      const res = await fetch('/api/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ puzzleNo: puzzle.number, nodeKey, move: moveStr }),
      });
      if (!res.ok) throw new Error('Network error');
      const verdict = (await res.json()) as MoveResponse;
      setTries(verdict.tries);
      if (verdict.streak) setStreak(verdict.streak);

      if (verdict.solved) {
        setSolved(true);
        setFeedback({ kind: 'success', text: verdict.why ?? 'Puzzle solved!' });
        void fetchHeatmap(puzzle.number);
        setBusy(false);
        return;
      }

      if (verdict.reply) {
        const replyMove = decodeMove(verdict.reply);
        setTimeout(() => {
          const afterReply = applyMove(optimistic, replyMove);
          setState(afterReply);
          setLastMove({ from: replyMove.from, to: replyMove.to });
          if (replyMove.over !== undefined) {
            setShaking(true);
            setTimeout(() => setShaking(false), 300);
          }
          setFeedback({
            kind: verdict.ok ? 'info' : 'error',
            text: verdict.why ?? (verdict.ok ? 'Good move — keep going!' : 'Refuted — try again.'),
          });
          setBusy(false);
        }, 350);
      } else {
        setFeedback({
          kind: verdict.ok ? 'info' : 'error',
          text: verdict.why ?? 'Try another move.',
        });
        setBusy(false);
      }
    } catch {
      setState(beforeState);
      setFeedback({ kind: 'error', text: 'Connection hiccup — your board is safe, try again.' });
      setBusy(false);
    }
  };

  const handlePointClick = (index: number) => {
    if (!state || busy || solved || showHeatmap) return;

    if (state.turn === 'G' && state.hand > 0) {
      const m = legal.find((lm) => lm.from === null && lm.to === index);
      if (m) void submitMove(encodeMove(m), state);
      return;
    }

    if (selected !== null) {
      const m = legal.find((lm) => lm.from === selected && lm.to === index);
      if (m) {
        void submitMove(encodeMove(m), state);
        return;
      }
    }

    if (state.cells[index] === state.turn) {
      setSelected(selected === index ? null : index);
    } else {
      setSelected(null);
    }
  };

  const openArchive = async () => {
    const res = await fetch('/api/archive');
    if (res.ok) {
      const d = (await res.json()) as { puzzles: ArchiveEntry[] };
      setArchive(d.puzzles);
    }
  };

  if (!puzzle || !state) {
    return (
      <main className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div>Loading Bagh Chal Daily…</div>
      </main>
    );
  }

  const displayState = showHeatmap ? decodeState(puzzle.start) : state;

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="wordmark">
          <span className="wordmark-ne">बाघचाल</span>
          <span className="wordmark-en">#{puzzle.number} · {KIND_LABEL[puzzle.kind]}</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn" onClick={() => setShowRules(true)} aria-label="How to play">
            ?
          </button>
          <button className="btn" onClick={() => void openArchive()}>
            Archive
          </button>
        </div>
      </header>

      <div className="goal-banner">{puzzle.goal}</div>

      <section className="board-stage">
        <BoardSVG
          state={displayState}
          legal={legal}
          selectedIndex={selected}
          lastMove={showHeatmap ? null : lastMove}
          shaking={shaking}
          heatmap={showHeatmap ? heatmap?.entries ?? null : null}
          onPointClick={handlePointClick}
        />
      </section>

      {solved ? (
        <ResultCard
          puzzle={puzzle}
          tries={Math.max(1, tries)}
          streak={streak}
          heatmap={heatmap}
          showingHeatmap={showHeatmap}
          onToggleHeatmap={() => setShowHeatmap((s) => !s)}
          onOpenArchive={() => void openArchive()}
        />
      ) : feedback ? (
        <div className={`feedback-pill ${feedback.kind === 'error' ? 'error' : ''}`}>
          <span>{feedback.text}</span>
          {feedback.kind === 'error' && (
            <button className="btn btn-primary" onClick={resetToStart}>
              Try again
            </button>
          )}
        </div>
      ) : (
        <div className="feedback-pill">
          <span>
            {state.turn === 'G'
              ? state.hand > 0
                ? `Goats to place (${state.hand} in hand)`
                : 'Goats to move'
              : `Tigers to move (${state.captured}/5 captured)`}
          </span>
          <span style={{ fontWeight: 700 }}>Tries: {tries}</span>
        </div>
      )}

      {showRules && (
        <div className="drawer-backdrop" onClick={() => setShowRules(false)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <strong>How to Play Bagh Chal</strong>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.9rem', lineHeight: 1.45 }}>
              <li>Follow the printed ink lines (diagonals only exist where lines are drawn).</li>
              <li><strong>Goats</strong> place until all 20 are on the board, then slide 1 step. Goats win by trapping all 4 tigers.</li>
              <li><strong>Tigers</strong> slide 1 step or jump over an adjacent goat in a straight line to capture it. 5 captures win.</li>
            </ul>
            <button className="btn btn-primary" onClick={() => setShowRules(false)}>
              Got it
            </button>
          </div>
        </div>
      )}

      {archive && (
        <div className="drawer-backdrop" onClick={() => setArchive(null)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Weekly Puzzle Archive</strong>
              <button className="btn" onClick={() => setArchive(null)}>Close</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
              {archive.map((item) => (
                <button
                  key={item.id}
                  className="btn"
                  style={{
                    height: 'auto',
                    padding: '10px',
                    textAlign: 'left',
                    borderColor: item.solved ? 'var(--accent-moss)' : undefined,
                  }}
                  onClick={() => {
                    setArchive(null);
                    void loadPuzzle(item.number);
                  }}
                >
                  <div>#{item.number} · {item.dayLabel}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    {KIND_LABEL[item.kind]} {item.solved ? '✓' : ''}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
