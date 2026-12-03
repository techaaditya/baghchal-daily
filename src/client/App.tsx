import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { navigateTo } from '@devvit/web/client';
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
import { ArchiveDrawer } from './components/ArchiveDrawer';
import { BoardSVG, type LastMoveVisual } from './components/BoardSVG';
import { ResultCard } from './components/ResultCard';
import './styles/theme.css';

async function fetchWithTimeout(
  input: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export const App: React.FC = () => {
  const [puzzle, setPuzzle] = useState<PublicPuzzleMeta | null>(null);
  const [state, setState] = useState<BoardState | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<LastMoveVisual | null>(null);
  const [moveStep, setMoveStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'info' | 'success';
    text: string;
    canRetry?: boolean;
  } | null>(null);
  const [tries, setTries] = useState(0);
  const [solved, setSolved] = useState(false);
  const [streak, setStreak] = useState<StreakState>({ current: 0, best: 0, lastDay: 0 });
  const [postUrl, setPostUrl] = useState<string | undefined>(undefined);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [archive, setArchive] = useState<ArchiveEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [requestedPuzzleNo, setRequestedPuzzleNo] = useState<number | undefined>(undefined);
  const [reloadNonce, setReloadNonce] = useState(0);

  const replyTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!showRules && !archive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRules(false);
        setArchive(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRules, archive]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const fetchHeatmap = useCallback(async (puzzleNo: number): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`/api/heatmap/${puzzleNo}`);
      if (res.ok) {
        const hm = (await res.json()) as HeatmapResponse;
        setHeatmap(hm);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const url = requestedPuzzleNo
      ? `/api/init?puzzle=${requestedPuzzleNo}`
      : '/api/init';

    const run = async () => {
      try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) throw new Error('Failed to load puzzle');
        const data = (await res.json()) as InitResponse;
        if (cancelled) return;
        clearTimers();
        setPuzzle(data.puzzle);
        setState(decodeState(data.puzzle.start));
        setSelected(null);
        setLastMove(null);
        setMoveStep(1);
        setFeedback(null);
        setLoadError(false);
        setTries(data.user.state.tries);
        setSolved(data.user.state.solved);
        setStreak(data.user.streak);
        setPostUrl(data.postUrl);
        setHeatmap(null);
        setShowHeatmap(false);
        setBusy(false);

        if (data.user.state.solved) {
          const hmRes = await fetchWithTimeout(`/api/heatmap/${data.puzzle.number}`).catch(
            () => null
          );
          if (!cancelled && hmRes?.ok) {
            const hm = (await hmRes.json()) as HeatmapResponse;
            setHeatmap(hm);
          }
        }
      } catch {
        if (cancelled) return;
        setLoadError(true);
        setBusy(false);
        setFeedback({
          kind: 'error',
          text: 'Could not reach the board server. Tap Retry.',
          canRetry: true,
        });
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [requestedPuzzleNo, reloadNonce, clearTimers]);

  const selectPuzzle = useCallback((puzzleNo?: number) => {
    setBusy(true);
    setLoadError(false);
    setRequestedPuzzleNo(puzzleNo);
    setReloadNonce((n) => n + 1);
  }, []);

  const legal = useMemo(
    () => (state && !solved && !busy && !feedback?.canRetry ? legalMoves(state) : []),
    [state, solved, busy, feedback?.canRetry]
  );

  const resetToStart = useCallback(() => {
    if (!puzzle) return;
    clearTimers();
    setState(decodeState(puzzle.start));
    setSelected(null);
    setLastMove(null);
    setMoveStep(1);
    setFeedback(null);
    setBusy(false);
  }, [puzzle, clearTimers]);

  const submitMove = async (moveStr: string, beforeState: BoardState) => {
    if (!puzzle) return;
    const nodeKey = encodeState(beforeState);
    const decoded = decodeMove(moveStr);
    const optimistic = applyMove(beforeState, decoded);
    const prevLastMove = lastMove;

    setBusy(true);
    setSelected(null);
    setState(optimistic);
    setLastMove({
      from: decoded.from,
      to: decoded.to,
      isCapture: decoded.over !== undefined,
      isOpponent: false,
    });

    try {
      const res = await fetchWithTimeout('/api/move', {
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
        replyTimerRef.current = window.setTimeout(() => {
          const afterReply = applyMove(optimistic, replyMove);
          setState(afterReply);
          setLastMove({
            from: replyMove.from,
            to: replyMove.to,
            isCapture: replyMove.over !== undefined,
            isOpponent: true,
          });
          if (replyMove.over !== undefined) {
            setShaking(true);
            shakeTimerRef.current = window.setTimeout(() => setShaking(false), 300);
          }
          if (verdict.ok) {
            setMoveStep((s) => Math.min(puzzle.par, s + 1));
            setFeedback({
              kind: 'info',
              text: verdict.why ?? 'Sharp move — finish the line!',
              canRetry: false,
            });
          } else {
            setFeedback({
              kind: 'error',
              text: verdict.why ?? 'Refuted — try another move.',
              canRetry: true,
            });
          }
          setBusy(false);
        }, 350);
      } else {
        setFeedback({
          kind: verdict.ok ? 'info' : 'error',
          text: verdict.why ?? 'Try another move.',
          canRetry: !verdict.ok,
        });
        setBusy(false);
      }
    } catch {
      setState(beforeState);
      setLastMove(prevLastMove);
      setFeedback({
        kind: 'error',
        text: 'Connection hiccup — your board is safe, try that move again.',
        canRetry: false,
      });
      setBusy(false);
    }
  };

  const handlePointClick = (index: number) => {
    if (!state || busy || solved || showHeatmap) return;
    if (feedback?.canRetry) {
      resetToStart();
      return;
    }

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

  const handleToggleHeatmap = async () => {
    if (!puzzle) return;
    if (showHeatmap) {
      setShowHeatmap(false);
      return;
    }
    if (!heatmap) {
      const ok = await fetchHeatmap(puzzle.number);
      if (!ok) {
        setFeedback({
          kind: 'error',
          text: 'Could not load Crowd Heatmap right now. Tap again to retry.',
          canRetry: false,
        });
        return;
      }
    }
    setShowHeatmap(true);
  };

  const openArchive = async () => {
    try {
      const res = await fetchWithTimeout('/api/archive');
      if (res.ok) {
        const d = (await res.json()) as { puzzles: ArchiveEntry[] };
        setArchive(d.puzzles);
      } else {
        throw new Error('Archive unavailable');
      }
    } catch {
      setFeedback({
        kind: 'error',
        text: 'Could not load archive right now. Please try again.',
        canRetry: false,
      });
    }
  };

  const handleOpenComments = postUrl
    ? () => {
        void navigateTo(postUrl);
      }
    : undefined;

  if (!puzzle || !state) {
    return (
      <main
        className="app-shell"
        style={{ justifyContent: 'center', alignItems: 'center', gap: 12 }}
      >
        <div className="wordmark">
          <span className="wordmark-ne">बाघचाल</span>
          <span className="wordmark-en">Bagh Chal Daily</span>
        </div>
        <div style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
          {loadError ? 'Could not load today’s puzzle.' : 'Setting the board…'}
        </div>
        {loadError && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => selectPuzzle(requestedPuzzleNo)}
          >
            Retry
          </button>
        )}
      </main>
    );
  }

  const displayState = showHeatmap ? decodeState(puzzle.start) : state;

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="wordmark">
          <span className="wordmark-ne">बाघचाल</span>
          <span className="wordmark-en">
            #{puzzle.number} · {KIND_LABEL[puzzle.kind]}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {!solved && moveStep > 1 && (
            <button
              type="button"
              className="btn"
              onClick={resetToStart}
              aria-label="Restart puzzle"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setShowRules(true)}
            aria-label="How to play"
            aria-expanded={showRules}
          >
            ?
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void openArchive()}
            aria-expanded={Boolean(archive)}
          >
            Archive
          </button>
        </div>
      </header>

      <div className="goal-banner">
        <span className="goal-text">{puzzle.goal}</span>
        <span className="step-badge">
          {solved
            ? 'Solved ✓'
            : puzzle.par > 1
            ? `Move ${moveStep}/${puzzle.par}`
            : puzzle.dayLabel}
        </span>
      </div>

      <section className="board-stage">
        <BoardSVG
          state={displayState}
          legal={legal}
          selectedIndex={selected}
          lastMove={showHeatmap ? null : lastMove}
          shaking={shaking}
          solvedGlow={solved && puzzle.kind === 'trap'}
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
          onToggleHeatmap={() => void handleToggleHeatmap()}
          onOpenArchive={() => void openArchive()}
          onOpenComments={handleOpenComments}
        />
      ) : feedback ? (
        <div
          className={`feedback-pill ${feedback.kind}`}
          role="status"
          aria-live="polite"
        >
          <span>{feedback.text}</span>
          {feedback.canRetry && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={resetToStart}
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <div className="feedback-pill" role="status" aria-live="polite">
          <span>
            {state.turn === 'G'
              ? state.hand > 0
                ? `Goats to place (${state.hand} in hand)`
                : 'Tap a Goat, then a glowing point'
              : `Tap a Tiger to move (${state.captured}/5 captured)`}
          </span>
          <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
            Tries: {tries}
          </span>
        </div>
      )}

      {showRules && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="How to Play Bagh Chal"
          onClick={() => setShowRules(false)}
        >
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem' }}>
                How to Play Bagh Chal
              </strong>
              <button
                type="button"
                className="btn"
                onClick={() => setShowRules(false)}
              >
                Close
              </button>
            </div>
            <ul className="rules-list">
              <li className="rules-item">
                <svg className="rules-glyph" viewBox="-22 -22 44 44" aria-hidden="true">
                  <line x1="-16" y1="-16" x2="16" y2="16" stroke="var(--line-ink)" strokeWidth="2.5" />
                  <line x1="16" y1="-16" x2="-16" y2="16" stroke="var(--line-ink)" strokeWidth="2.5" />
                  <line x1="-16" y1="0" x2="16" y2="0" stroke="var(--line-ink)" strokeWidth="2.5" />
                  <circle r="4.5" fill="var(--accent-indigo)" />
                </svg>
                <span>
                  <strong>Follow the printed lines.</strong> Pieces only move along drawn ink lines (diagonals exist only where printed).
                </span>
              </li>
              <li className="rules-item">
                <svg className="rules-glyph" viewBox="-22 -22 44 44" aria-hidden="true">
                  <path d="M -6 -10 Q -10 -16 -12 -18 M 6 -10 Q 10 -16 12 -18" fill="none" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" />
                  <circle r="12" fill="var(--goat-fill)" stroke="var(--goat-stroke)" strokeWidth="2.4" />
                </svg>
                <span>
                  <strong>Goats</strong> place until all 20 are on the board, then slide 1 step. Goats win by trapping all 4 tigers.
                </span>
              </li>
              <li className="rules-item">
                <svg className="rules-glyph" viewBox="-22 -22 44 44" aria-hidden="true">
                  <path d="M 0 -16 L 15 12 Q 17 15 13 15 L -13 15 Q -17 15 -15 12 Z" fill="var(--tiger)" stroke="var(--ink)" strokeWidth="2" />
                  <line x1="-6" y1="3" x2="6" y2="3" stroke="#fffaf2" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="-8" y1="9" x2="8" y2="9" stroke="#fffaf2" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
                <span>
                  <strong>Tigers</strong> slide 1 step or jump over an adjacent goat in a straight line to capture it. 5 captures win.
                </span>
              </li>
            </ul>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowRules(false)}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {archive && (
        <ArchiveDrawer
          puzzles={archive}
          currentPuzzleNumber={puzzle.number}
          onSelect={(num) => {
            setArchive(null);
            selectPuzzle(num);
          }}
          onClose={() => setArchive(null)}
        />
      )}
    </main>
  );
};
