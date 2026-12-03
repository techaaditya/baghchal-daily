"""
Export 2,500+ ground-truth Bagh Chal positions from D:\\Downloads\\BagchalAI\\bagh_core
to tests/fixtures/diff_positions.json for Vitest differential verification.

Covers:
  - Opening & placement phase (goats_in_hand 1..20, captures 0..4)
  - Movement phase (goats_in_hand == 0, captures 0..4)
  - Terminal wins: 5 captures (Tiger), all 4 tigers trapped (Goat), stuck goats (Tiger)
  - Move generation, winner detection, and applyMove state transitions
"""
from __future__ import annotations

import json
import os
import random
import sys
from pathlib import Path
from typing import Any, Dict, List

DEFAULT_REPO = r"D:\Downloads\BagchalAI"
BAGCHAL_REPO = Path(os.environ.get("BAGCHAL_REPO", DEFAULT_REPO)).resolve()
sys.path.insert(0, str(BAGCHAL_REPO))

from bagh_core.board import N_POINTS  # noqa: E402
from bagh_core.moves import CAPTURE, PLACE, Move  # noqa: E402
from bagh_core.state import GOAT, TIGER, GameState  # noqa: E402

OUT_PATH = Path("tests/fixtures/diff_positions.json")


def encode_state_ts(state: GameState) -> str:
    chars: List[str] = []
    for p in range(N_POINTS):
        if (state.tigers >> p) & 1:
            chars.append("T")
        elif (state.goats >> p) & 1:
            chars.append("G")
        else:
            chars.append(".")
    return f"{''.join(chars)}|{state.goats_in_hand}|{state.goats_captured}|{state.turn}"


def encode_move_ts(m: Move) -> str:
    if m.kind == PLACE:
        return f"+{m.dst}"
    if m.kind == CAPTURE:
        return f"{m.src}>{m.dst}j"
    return f"{m.src}>{m.dst}"


def record_state(state: GameState, rng: random.Random) -> Dict[str, Any]:
    moves = state.legal_moves()
    encoded_moves = sorted(encode_move_ts(m) for m in moves)
    winner = state.winner()
    # Sample up to 3 transitions to cross-check applyMove() in TypeScript
    sample_moves = moves if len(moves) <= 3 else rng.sample(moves, 3)
    transitions = {
        encode_move_ts(m): encode_state_ts(state.apply(m))
        for m in sample_moves
    }
    return {
        "key": encode_state_ts(state),
        "moves": encoded_moves,
        "winner": winner,
        "transitions": transitions,
    }


def make_synthetic_terminals() -> List[GameState]:
    """Explicitly craft edge-case terminal positions to guarantee coverage."""
    out: List[GameState] = []

    # 1. Tigers trapped in corners during movement phase (Goats win on Tiger turn)
    # 4 tigers at corners {0, 4, 20, 24}; 19 goats surrounding them; 1 captured -> 4+19=23 occupied
    t_corners = (1 << 0) | (1 << 4) | (1 << 20) | (1 << 24)
    g_trap = ((1 << 25) - 1) & ~t_corners & ~(1 << 11) & ~(1 << 13)
    st_trap = GameState(t_corners, g_trap, TIGER, 0, 1)
    assert st_trap.sanity_ok() and st_trap.winner() == GOAT
    out.append(st_trap)

    # 2. Tigers trapped during placement phase (1 goat still in hand, 1 captured)
    # Remove goat at 7 (row 1, col 2) — not reachable by any corner tiger step or jump
    g_trap_place = g_trap & ~(1 << 7)
    st_trap_place = GameState(t_corners, g_trap_place, TIGER, 1, 1)
    assert st_trap_place.sanity_ok() and st_trap_place.winner() == GOAT
    out.append(st_trap_place)

    # 3. Goats stuck in movement phase (empty square 0 isolated behind tigers at 1,5,6 + 24)
    t_wall = (1 << 1) | (1 << 5) | (1 << 6) | (1 << 24)
    g_stuck = ((1 << 25) - 1) & ~t_wall & ~(1 << 0)
    st_stuck = GameState(t_wall, g_stuck, GOAT, 0, 0)
    assert st_stuck.sanity_ok() and st_stuck.winner() == TIGER
    out.append(st_stuck)

    # 4. 5 captures terminal state (Tiger wins on Goat turn)
    t_cap5 = t_corners
    g_cap5 = (1 << 6) | (1 << 8) | (1 << 12) | (1 << 16) | (1 << 18)
    st_cap5 = GameState(t_cap5, g_cap5, GOAT, 10, 5)
    assert st_cap5.sanity_ok() and st_cap5.winner() == TIGER
    out.append(st_cap5)

    return out


def export_fixtures(num_positions: int = 2500, seed: int = 2026) -> None:
    rng = random.Random(seed)
    seen: Dict[str, Dict[str, Any]] = {}

    def add(st: GameState) -> None:
        k = encode_state_ts(st)
        if k not in seen:
            seen[k] = record_state(st, rng)

    # Always include initial state and crafted edge-case terminals
    add(GameState.initial())
    for st in make_synthetic_terminals():
        add(st)

    # Play randomized games with varied policies (capture-heavy, placement-spread, deep movement)
    games_played = 0
    while len(seen) < num_positions and games_played < 5000:
        st = GameState.initial()
        # Mix policies across games so we hit both high-capture and long movement-phase positions
        avoid_captures = (games_played % 3 == 0)
        prefer_captures = (games_played % 3 == 1)
        games_played += 1

        for ply in range(140):
            if st.winner() is not None:
                add(st)
                break
            moves = st.legal_moves()
            if not moves:
                add(st)
                break

            # Sample evenly across phases, with extra weight on movement phase & captures
            if (
                len(seen) < num_positions
                and (ply < 4 or st.goats_in_hand == 0 or st.goats_captured >= 2 or rng.random() < 0.35)
            ):
                add(st)

            if st.turn == TIGER:
                caps = [m for m in moves if m.kind == CAPTURE]
                non_caps = [m for m in moves if m.kind != CAPTURE]
                if prefer_captures and caps and rng.random() < 0.85:
                    mv = rng.choice(caps)
                elif avoid_captures and non_caps and rng.random() < 0.85:
                    mv = rng.choice(non_caps)
                else:
                    mv = rng.choice(moves)
            else:
                mv = rng.choice(moves)

            st.make(mv)

    records = list(seen.values())
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(records, separators=(",", ":")), encoding="utf-8")

    # Summary breakdown
    placement = sum(1 for r in records if int(r["key"].split("|")[1]) > 0)
    movement = len(records) - placement
    win_t = sum(1 for r in records if r["winner"] == "T")
    win_g = sum(1 for r in records if r["winner"] == "G")
    print(
        f"Exported {len(records)} ground-truth positions to {OUT_PATH} "
        f"(placement={placement}, movement={movement}, win_T={win_t}, win_G={win_g})"
    )


if __name__ == "__main__":
    export_fixtures()
