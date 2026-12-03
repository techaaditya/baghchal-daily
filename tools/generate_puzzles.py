"""
Offline Puzzle Pipeline for Bagh Chal Daily.

Reads D:\\Downloads\\BagchalAI (Rust 8.9 GB exact tablebase + Venom + Greedy + Phantom + AlphaZero ONNX)
and exports 21 verified, D4-canonicalized daily puzzles to src/server/puzzles.json.

Read-only with respect to D:\\Downloads\\BagchalAI. Zero external runtime dependencies.
"""
from __future__ import annotations

import json
import os
import random
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import onnxruntime as ort

DEFAULT_REPO = r"D:\Downloads\BagchalAI"
BAGCHAL_REPO = Path(os.environ.get("BAGCHAL_REPO", DEFAULT_REPO)).resolve()
sys.path.insert(0, str(BAGCHAL_REPO))

from bagh_core.board import N_POINTS, rc  # noqa: E402
from bagh_core.moves import CAPTURE, PLACE, Move, coord  # noqa: E402
from bagh_core.obx import parse_state  # noqa: E402
from bagh_core.state import GOAT, TIGER, GameState  # noqa: E402
from bagh_core.symmetry import canonical_key  # noqa: E402
from bagh_engine.greedy import GreedyEngine  # noqa: E402
from bagh_engine.pvs import PVSEngine  # noqa: E402
from bagh_solve.densetb import DenseTablebase  # noqa: E402
from bagh_solve.retrograde import DRAW, LOSS, WIN  # noqa: E402
from bagh_venom.venom import trap_density, value_for_mover  # noqa: E402
from bagh_zero.encoding import move_index  # noqa: E402

OUT_PATH = Path("src/server/puzzles.json")

WEEKLY_TEMPLATE = [
    ("Mon", "trap", "easy"),
    ("Tue", "hold", "medium"),
    ("Wed", "trap", "medium"),
    ("Thu", "strike", "medium"),
    ("Fri", "hold", "hard"),
    ("Sat", "trap", "hard"),
    ("Sun", "boss", "boss"),
]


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


def decode_state_ts(pos_key: str) -> GameState:
    board_str, hand_str, cap_str, turn_str = pos_key.split("|")
    tigers = 0
    goats = 0
    for i, ch in enumerate(board_str):
        if ch == "T":
            tigers |= 1 << i
        elif ch == "G":
            goats |= 1 << i
    return GameState(tigers, goats, turn_str, int(hand_str), int(cap_str))


def encode_move_ts(m: Move) -> str:
    if m.kind == PLACE:
        return f"+{m.dst}"
    if m.kind == CAPTURE:
        return f"{m.src}>{m.dst}j"
    return f"{m.src}>{m.dst}"


def decode_move_ts(state: GameState, mv_str: str) -> Move:
    for m in state.legal_moves():
        if encode_move_ts(m) == mv_str:
            return m
    raise ValueError(f"Illegal move {mv_str} for {encode_state_ts(state)}")


def apply_move_key(pos_key: str, mv_str: str) -> str:
    st = decode_state_ts(pos_key)
    m = decode_move_ts(st, mv_str)
    return encode_state_ts(st.apply(m))


def state_canon_id(st: GameState) -> int:
    turn_bit = 1 if st.turn == TIGER else 0
    return canonical_key(st.tigers, st.goats, turn_bit, st.goats_in_hand, st.goats_captured)


def wdl_to_int(wdl: str) -> int:
    return 1 if wdl == WIN else (0 if wdl == DRAW else -1)


def wdl_str(v: int) -> str:
    return "W" if v > 0 else ("D" if v == 0 else "L")


class AlphaZeroOnnxBot:
    """Fast CPU ONNX inference for tiger_net.onnx & goat_net.onnx (read-only from BagchalAI)."""

    def __init__(self, onnx_dir: Path) -> None:
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        self.tiger_sess = ort.InferenceSession(
            str(onnx_dir / "tiger_net.onnx"), sess_options=opts, providers=["CPUExecutionProvider"]
        )
        self.goat_sess = ort.InferenceSession(
            str(onnx_dir / "goat_net.onnx"), sess_options=opts, providers=["CPUExecutionProvider"]
        )

    def choose(self, state: GameState) -> Move:
        moves = state.legal_moves()
        planes = np.zeros((1, 5, 5, 5), dtype=np.float32)
        for p in range(N_POINTS):
            r, c = rc(p)
            if (state.tigers >> p) & 1:
                planes[0, 0, r, c] = 1.0
            elif (state.goats >> p) & 1:
                planes[0, 1, r, c] = 1.0
        if state.turn == TIGER:
            planes[0, 2, :, :] = 1.0
        planes[0, 3, :, :] = state.goats_in_hand / 20.0
        planes[0, 4, :, :] = state.goats_captured / 5.0

        sess = self.tiger_sess if state.turn == TIGER else self.goat_sess
        logits = sess.run(None, {"board_planes": planes})[0][0]
        return max(moves, key=lambda m: float(logits[move_index(m)]))


@dataclass
class MoveEval:
    mv: str
    move_obj: Move
    wdl: int  # +1 win, 0 draw, -1 loss (from side-to-move perspective)
    dtw: Optional[int]  # exact plies to terminal from AFTER this move (0 = immediate win)
    trap_density: float = 0.0


@dataclass
class ProbeResult:
    wdl: int
    dtw: Optional[int]
    moves: List[MoveEval]


class SolverSuite:
    def __init__(self, repo: Path) -> None:
        tb_dir = repo / "bagh_rs" / "tablebase_full"
        if not (tb_dir / "wdl_t0_h0_c0.bin").exists():
            raise FileNotFoundError(f"Dense tablebase not found at {tb_dir}")
        self.tb = DenseTablebase(str(tb_dir))
        self.greedy = GreedyEngine()
        self.phantom = PVSEngine(max_depth=2, time_limit=None, book=False, persist=False)
        self.alphazero = AlphaZeroOnnxBot(repo / "bagh_zero" / "checkpoints" / "onnx")
        self._dtw_cache: Dict[Tuple[int, int], Optional[int]] = {}

    def exact_short_dtw(self, state: GameState, max_plies: int = 5) -> Optional[int]:
        """
        Return exact plies to win for side-to-move if <= max_plies (1 = immediate win in 1 ply,
        3 = win in 2 player moves, 5 = win in 3 player moves), else None.
        Uses DenseTablebase WDL to prune all non-winning branches immediately!
        """
        w = state.winner()
        if w is not None:
            return 0 if w == state.turn else None
        if max_plies <= 0:
            return None

        probed = self.tb.probe(state)
        if probed is None or probed[0] != WIN:
            return None
        # In movement phase (hand == 0), tablebase stores exact DTW directly!
        if state.goats_in_hand == 0 and probed[1] > 0:
            return probed[1] if probed[1] <= max_plies else None

        ck = (state.key(), max_plies)
        if ck in self._dtw_cache:
            return self._dtw_cache[ck]

        best_win: Optional[int] = None
        for m in state.legal_moves():
            child = state.apply(m)
            cw = child.winner()
            if cw == state.turn:
                self._dtw_cache[ck] = 1
                return 1
            if cw is not None or max_plies < 3:
                continue
            vm = value_for_mover(self.tb, child)
            if vm is None or vm[0] != WIN:
                continue
            # Opponent is LOST in `child`; find opponent's longest resistance!
            worst_opp = 0
            possible = True
            for om in child.legal_moves():
                grand = child.apply(om)
                sub = self.exact_short_dtw(grand, max_plies - 2)
                if sub is None:
                    possible = False
                    break
                if sub + 2 > worst_opp:
                    worst_opp = sub + 2
            if possible and worst_opp > 0:
                if best_win is None or worst_opp < best_win:
                    best_win = worst_opp

        self._dtw_cache[ck] = best_win
        return best_win

    def probe(self, state: GameState, compute_traps: bool = False, max_dtw_plies: int = 5) -> Optional[ProbeResult]:
        if state.winner() is not None:
            return ProbeResult(wdl=1 if state.winner() == state.turn else -1, dtw=0, moves=[])

        root_probe = self.tb.probe(state)
        if root_probe is None:
            return None
        root_wdl_s, root_dtw_raw = root_probe
        root_wdl = wdl_to_int(root_wdl_s)

        evals: List[MoveEval] = []
        for m in state.legal_moves():
            child = state.apply(m)
            vm = value_for_mover(self.tb, child)
            if vm is None:
                return None
            m_wdl_s, m_dtw_raw = vm
            m_wdl = wdl_to_int(m_wdl_s)
            m_dtw: Optional[int] = None
            if m_wdl == 1:
                if child.winner() == state.turn:
                    m_dtw = 0
                elif state.goats_in_hand == 0 and m_dtw_raw > 0:
                    m_dtw = m_dtw_raw
                elif max_dtw_plies >= 2:
                    # Compute exact worst-case plies after this winning move
                    worst = 0
                    ok = True
                    for om in child.legal_moves():
                        sub = self.exact_short_dtw(child.apply(om), max_dtw_plies - 1)
                        if sub is None:
                            ok = False
                            break
                        if sub + 1 > worst:
                            worst = sub + 1
                    if ok and worst > 0:
                        m_dtw = worst
            elif m_wdl == -1 and state.goats_in_hand == 0 and m_dtw_raw > 0:
                m_dtw = m_dtw_raw

            td = trap_density(self.tb, child) if compute_traps else 0.0
            evals.append(MoveEval(mv=encode_move_ts(m), move_obj=m, wdl=m_wdl, dtw=m_dtw, trap_density=td))

        root_dtw: Optional[int] = None
        if root_wdl == 1:
            win_dtws = [e.dtw + 1 for e in evals if e.wdl == 1 and e.dtw is not None]
            if win_dtws:
                root_dtw = min(win_dtws)
            elif state.goats_in_hand == 0 and root_dtw_raw > 0:
                root_dtw = root_dtw_raw
        elif root_wdl == -1 and state.goats_in_hand == 0 and root_dtw_raw > 0:
            root_dtw = root_dtw_raw

        return ProbeResult(wdl=root_wdl, dtw=root_dtw, moves=evals)

    def get_bot_picks(self, state: GameState) -> Dict[str, str]:
        picks: Dict[str, str] = {}
        picks["greedy"] = encode_move_ts(self.greedy.choose(state.copy(), random.Random(42)))
        picks["phantom"] = encode_move_ts(self.phantom.choose(state.copy(), random.Random(42)))
        picks["alphazero"] = encode_move_ts(self.alphazero.choose(state.copy()))
        return picks


def describe_move_human(m: Move) -> str:
    if m.kind == PLACE:
        return coord(m.dst)
    if m.kind == CAPTURE:
        return f"{coord(m.src)}×{coord(m.dst)}"
    return f"{coord(m.src)}→{coord(m.dst)}"


def auto_why(
    state: GameState,
    mv_obj: Move,
    reply_obj: Optional[Move],
    ok: bool,
    kind: str,
    solved: bool,
) -> str:
    if ok:
        if solved:
            if kind == "trap":
                return f"{describe_move_human(mv_obj)} seals the last escape — all four tigers are locked!"
            if kind == "strike":
                return f"{describe_move_human(mv_obj)} clinches the 5th capture — Tigers win!"
            return f"{describe_move_human(mv_obj)} is the only move that holds the draw!"
        if kind == "trap":
            return f"Sharp! {describe_move_human(mv_obj)} shrinks the net — finish the trap."
        if kind == "strike":
            return f"Forcing! {describe_move_human(mv_obj)} sets up an unstoppable strike."
        return f"Accurate! {describe_move_human(mv_obj)} keeps the fortress intact."

    if reply_obj is not None:
        if reply_obj.kind == CAPTURE:
            return f"Tempting, but the tiger pounces {describe_move_human(reply_obj)} to capture a goat!"
        if kind == "hold":
            if state.turn == GOAT:
                return f"Drops the draw — the tiger breaks through with {describe_move_human(reply_obj)}."
            return f"Drops the draw — Goats tighten the noose with {describe_move_human(reply_obj)}."
        if state.turn == GOAT:
            return f"Too loose — the tiger slips away with {describe_move_human(reply_obj)}."
        return f"Misses the forced win — Goats seal the board with {describe_move_human(reply_obj)}."
    return "Gives the opponent room to escape — look for a sharper line."


def build_verification_tree(
    suite: SolverSuite,
    start_state: GameState,
    kind: str,
    target_par: int,
) -> Dict[str, Any]:
    """
    Build exact server verification tree:
    - Every legal move at every reachable node is evaluated.
    - For 'trap'/'strike': ok iff wdl == +1; ends with solved=True only when winnerOf(afterPlayer) == side.
    - For 'hold': ok iff wdl >= 0 (specifically DRAW); ends with solved=True after `target_par` player moves.
    """
    nodes: Dict[str, Any] = {}

    def pick_refutation_reply(after_player: GameState, is_winning_for_opp: bool) -> Optional[Move]:
        opp_moves = after_player.legal_moves()
        if not opp_moves:
            return None
        opp_probe = suite.probe(after_player, compute_traps=True, max_dtw_plies=5)
        if opp_probe is None or not opp_probe.moves:
            return opp_moves[0]
        if is_winning_for_opp:
            winners = [e for e in opp_probe.moves if e.wdl == 1]
            if winners:
                # Prefer immediate capture or fastest win
                winners.sort(
                    key=lambda e: (
                        e.dtw if e.dtw is not None else 99,
                        0 if e.move_obj.kind == CAPTURE else 1,
                        -e.trap_density,
                    )
                )
                return winners[0].move_obj
        # Otherwise pick highest value, then capture/trap density
        opp_probe.moves.sort(
            key=lambda e: (
                e.wdl,
                1 if e.move_obj.kind == CAPTURE else 0,
                e.trap_density,
            ),
            reverse=True,
        )
        return opp_probe.moves[0].move_obj

    def pick_resistance_reply(after_player: GameState, rem_moves: int) -> Optional[Move]:
        """For an optimal player move, pick the opponent's toughest legal reply."""
        opp_moves = after_player.legal_moves()
        if not opp_moves:
            return None
        if kind in ("trap", "strike"):
            # Opponent is LOST; choose reply that maximizes remaining DTW (within our budget)
            scored: List[Tuple[int, float, Move]] = []
            for om in opp_moves:
                grand = after_player.apply(om)
                sub_dtw = suite.exact_short_dtw(grand, max_plies=rem_moves * 2 - 1)
                if sub_dtw is None:
                    # Fallback to probe
                    sub_dtw = 1
                td = trap_density(suite.tb, grand)
                scored.append((sub_dtw, td, om))
            scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
            return scored[0][2]
        else:
            # Hold puzzle: opponent plays a drawing reply that creates maximum trap density for us
            opp_probe = suite.probe(after_player, compute_traps=True, max_dtw_plies=3)
            if opp_probe is None:
                return opp_moves[0]
            draws = [e for e in opp_probe.moves if e.wdl == 0]
            pool = draws if draws else opp_probe.moves
            pool.sort(key=lambda e: (e.trap_density, 1 if e.move_obj.kind == CAPTURE else 0), reverse=True)
            return pool[0].move_obj

    def expand(state: GameState, rem_player_moves: int) -> None:
        pos_key = encode_state_ts(state)
        if pos_key in nodes or rem_player_moves <= 0:
            return

        info = suite.probe(state, compute_traps=False, max_dtw_plies=rem_player_moves * 2)
        if info is None:
            raise RuntimeError(f"Position outside tablebase: {pos_key}")

        move_map: Dict[str, Any] = {}
        nodes[pos_key] = {"moves": move_map}

        for e in info.moves:
            after_player = state.apply(e.move_obj)
            is_ok = (e.wdl == 1) if kind in ("trap", "strike") else (e.wdl >= 0)

            # For trap/strike, only count as ok on deeper plies if it still wins within budget
            if is_ok and kind in ("trap", "strike"):
                if after_player.winner() == state.turn:
                    move_map[e.mv] = {
                        "ok": True,
                        "wdl": wdl_str(e.wdl),
                        "solved": True,
                        "why": auto_why(state, e.move_obj, None, True, kind, True),
                    }
                    continue
                if rem_player_moves <= 1 or e.dtw is None or e.dtw > (rem_player_moves - 1) * 2:
                    is_ok = False

            if is_ok and kind == "hold" and rem_player_moves <= 1:
                move_map[e.mv] = {
                    "ok": True,
                    "wdl": wdl_str(e.wdl),
                    "solved": True,
                    "why": auto_why(state, e.move_obj, None, True, kind, True),
                }
                continue

            if is_ok:
                reply_obj = pick_resistance_reply(after_player, rem_player_moves - 1)
                if reply_obj is None:
                    move_map[e.mv] = {
                        "ok": True,
                        "wdl": wdl_str(e.wdl),
                        "solved": True,
                        "why": auto_why(state, e.move_obj, None, True, kind, True),
                    }
                    continue
                next_state = after_player.apply(reply_obj)
                next_key = encode_state_ts(next_state)
                move_map[e.mv] = {
                    "ok": True,
                    "wdl": wdl_str(e.wdl),
                    "reply": encode_move_ts(reply_obj),
                    "next": next_key,
                    "why": auto_why(state, e.move_obj, reply_obj, True, kind, False),
                }
                expand(next_state, rem_player_moves - 1)
            else:
                reply_obj = pick_refutation_reply(after_player, is_winning_for_opp=(e.wdl == -1))
                outcome: Dict[str, Any] = {
                    "ok": False,
                    "wdl": wdl_str(e.wdl),
                    "why": auto_why(state, e.move_obj, reply_obj, False, kind, False),
                }
                if reply_obj is not None:
                    outcome["reply"] = encode_move_ts(reply_obj)
                move_map[e.mv] = outcome

    expand(start_state, target_par)
    return nodes


def verify_tree_solvable(nodes: Dict[str, Any], start_key: str, kind: str) -> Tuple[bool, int]:
    """Ensure root has unique ok move and every ok branch reaches solved=True within par."""
    root = nodes.get(start_key)
    if not root:
        return False, 0
    ok_moves = [(mv, o) for mv, o in root["moves"].items() if o.get("ok")]
    if len(ok_moves) != 1:
        return False, 0

    def check_branch(node_key: str, depth: int) -> Tuple[bool, int]:
        node = nodes.get(node_key)
        if not node:
            return False, 0
        oks = [(mv, o) for mv, o in node["moves"].items() if o.get("ok")]
        if not oks:
            return False, 0
        best_d = 0
        for mv, o in oks:
            if o.get("solved"):
                if kind in ("trap", "strike"):
                    st = decode_state_ts(node_key)
                    after = st.apply(decode_move_ts(st, mv))
                    exp_w = GOAT if kind == "trap" else TIGER
                    if after.winner() != exp_w:
                        return False, 0
                best_d = max(best_d, depth)
            else:
                nxt = o.get("next")
                if not nxt or nxt not in nodes:
                    return False, 0
                sub_ok, sub_d = check_branch(nxt, depth + 1)
                if not sub_ok:
                    return False, 0
                best_d = max(best_d, sub_d)
        return True, best_d

    return check_branch(start_key, 1)


def score_candidate(
    kind: str,
    par: int,
    info: ProbeResult,
    answer: MoveEval,
    bot_picks: Dict[str, str],
) -> float:
    score = 0.0
    if bot_picks.get("alphazero") and bot_picks["alphazero"] != answer.mv:
        score += 6.0
    if bot_picks.get("phantom") and bot_picks["phantom"] != answer.mv:
        score += 4.5
    if bot_picks.get("greedy") and bot_picks["greedy"] != answer.mv:
        score += 3.0

    # Tempting blunder bait (e.g., losing capture move or high fraction of losing alternatives)
    if any(m.mv.endswith("j") and m.wdl < 1 for m in info.moves):
        score += 2.5
    losers = sum(1 for m in info.moves if m.wdl == -1)
    if info.moves:
        score += 3.0 * (losers / len(info.moves))

    # Prefer rich board complexity (6..16 legal moves: not trivial 2-move board, not cluttered 20-move)
    n = len(info.moves)
    if 5 <= n <= 15:
        score += 2.5
    elif n < 4:
        score -= 2.0

    # Prefer non-trivial par (2 or 3)
    score += par * 1.2
    score += answer.trap_density * 2.0
    return score


def mine_candidates(suite: SolverSuite, seed: int = 2026) -> List[Dict[str, Any]]:
    rng = random.Random(seed)
    seen_canon: set[int] = set()
    candidates: List[Dict[str, Any]] = []

    def evaluate_state(st: GameState, source: str) -> None:
        if st.winner() is not None:
            return
        cid = state_canon_id(st)
        if cid in seen_canon:
            return
        moves = st.legal_moves()
        if len(moves) < 4:
            return

        # Fast WDL check first
        rp = suite.tb.probe(st)
        if rp is None:
            return
        root_wdl_s, root_dtw_raw = rp

        # Quick filter before computing full probe / bots
        if root_wdl_s == LOSS:
            return
        if root_wdl_s == WIN and st.goats_in_hand == 0 and root_dtw_raw not in (1, 3, 5):
            return

        # Check uniqueness of optimal move fast using value_for_mover
        win_moves: List[Move] = []
        hold_moves: List[Move] = []
        lose_moves: List[Move] = []
        for m in moves:
            vm = value_for_mover(suite.tb, st.apply(m))
            if vm is None:
                return
            if vm[0] == WIN:
                win_moves.append(m)
            elif vm[0] == DRAW:
                hold_moves.append(m)
            else:
                lose_moves.append(m)

        kind: Optional[str] = None
        target_par = 1

        if root_wdl_s == WIN:
            if len(win_moves) != 1:
                return
            exact_dtw = suite.exact_short_dtw(st, max_plies=5)
            if exact_dtw not in (3, 5):
                # Require sharp 2-move (3 ply) or 3-move (5 ply) forced tactics!
                return
            kind = "trap" if st.turn == GOAT else "strike"
            target_par = (exact_dtw + 1) // 2  # 3 -> 2 moves, 5 -> 3 moves
        elif root_wdl_s == DRAW:
            if len(hold_moves) != 1 or len(win_moves) > 0:
                return
            if len(lose_moves) < 0.65 * len(moves):
                return
            kind = "hold"
            target_par = 1
        else:
            return

        seen_canon.add(cid)

        info = suite.probe(st, compute_traps=True, max_dtw_plies=target_par * 2)
        if info is None:
            return
        ans = next((e for e in info.moves if (e.wdl == 1 if kind != "hold" else e.wdl == 0)), None)
        if ans is None:
            return

        # For hold puzzles, see if a sharp 2-move hold line exists (optional upgrade)
        if kind == "hold":
            after1 = st.apply(ans.move_obj)
            # Check if opponent has a sharp drawing reply where we again have unique/very few saves
            opp_info = suite.probe(after1, compute_traps=True, max_dtw_plies=3)
            if opp_info:
                draws = [e for e in opp_info.moves if e.wdl == 0]
                if draws:
                    draws.sort(key=lambda e: e.trap_density, reverse=True)
                    after2 = after1.apply(draws[0].move_obj)
                    if after2.winner() is None and len(after2.legal_moves()) >= 4:
                        ok2 = [m for m in after2.legal_moves() if (value_for_mover(suite.tb, after2.apply(m)) or (LOSS, 0))[0] != LOSS]
                        if len(ok2) == 1:
                            target_par = 2

        bot_picks = suite.get_bot_picks(st)
        bot_blunders = sum(1 for v in bot_picks.values() if v != ans.mv)
        score = score_candidate(kind, target_par, info, ans, bot_picks)

        candidates.append(
            {
                "state": st.copy(),
                "key": encode_state_ts(st),
                "canon": cid,
                "kind": kind,
                "side": st.turn,
                "par": target_par,
                "answer": ans.mv,
                "botPicks": bot_picks,
                "botBlunders": bot_blunders,
                "nLegal": len(moves),
                "lossRatio": len(lose_moves) / len(moves),
                "score": score,
                "source": source,
            }
        )

    # 1. Seed from existing BagchalAI blunder datasets (real engine blunders!)
    for fname in ("blunders.jsonl", "blunders_veto.jsonl"):
        fpath = BAGCHAL_REPO / "tuning_data" / fname
        if fpath.exists():
            for line in fpath.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                rec = json.loads(line)
                try:
                    st = parse_state(rec["obx"])
                    evaluate_state(st, fname)
                except Exception:
                    pass

    # 2. Seed from BagchalAI test positions if present
    pos_file = BAGCHAL_REPO / "bagh_rs" / "tests" / "data" / "positions.json"
    if pos_file.exists():
        try:
            raw = json.loads(pos_file.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                for item in raw:
                    if isinstance(item, dict) and "obx" in item:
                        evaluate_state(parse_state(item["obx"]), "positions.json")
        except Exception:
            pass

    # 3. Guided playouts mixing Greedy, Phantom(d=1), and random moves to harvest rich Trap, Strike, Hold
    def counts() -> Dict[str, int]:
        return {
            "trap_2": sum(1 for c in candidates if c["kind"] == "trap" and c["par"] == 2),
            "trap_3": sum(1 for c in candidates if c["kind"] == "trap" and c["par"] == 3),
            "strike_2": sum(1 for c in candidates if c["kind"] == "strike" and c["par"] == 2),
            "strike_3": sum(1 for c in candidates if c["kind"] == "strike" and c["par"] == 3),
            "hold": sum(1 for c in candidates if c["kind"] == "hold"),
        }

    # Mine movement & late-placement positions heavily using mixed playouts
    for game_idx in range(900):
        c = counts()
        if (
            c["trap_2"] >= 28
            and c["trap_3"] >= 14
            and c["strike_2"] >= 16
            and c["strike_3"] >= 8
            and c["hold"] >= 28
        ):
            break

        st = GameState.initial()
        mode = game_idx % 4
        for ply in range(110):
            if st.winner() is not None:
                break
            moves = st.legal_moves()
            if not moves:
                break

            # Evaluate from ply 18 onward (late placement & movement phase where sharp tactics live)
            if ply >= 18:
                evaluate_state(st, f"playout_{mode}")

            # Policy mix to reach diverse sharp positions (both trap-prone and strike-prone)
            if mode == 0:
                mv = suite.greedy.choose(st, rng) if rng.random() < 0.7 else rng.choice(moves)
            elif mode == 1:
                # Favor goats surrounding tigers (leads to Trap & Hold)
                if st.turn == GOAT and rng.random() < 0.85:
                    mv = suite.greedy.choose(st, rng)
                else:
                    non_caps = [m for m in moves if m.kind != CAPTURE]
                    mv = rng.choice(non_caps) if (non_caps and rng.random() < 0.65) else rng.choice(moves)
            elif mode == 2:
                # Favor captures / sharp tiger strikes (leads to Strike & Hold)
                if st.turn == TIGER and rng.random() < 0.85:
                    mv = suite.greedy.choose(st, rng)
                else:
                    mv = rng.choice(moves)
            else:
                mv = rng.choice(moves)

            st.make(mv)

    # 4. Also mine near-trapped synthetic-perturbation movement positions for extra 2-move & 3-move Traps/Strikes
    # by stepping backwards/randomly from high-goat movement states
    if counts()["trap_3"] < 8 or counts()["strike_2"] < 10:
        for _ in range(400):
            st = GameState.initial()
            # Fast placement to movement phase with 0..4 captures
            for _ in range(40):
                if st.winner() is not None:
                    break
                moves = st.legal_moves()
                if st.turn == GOAT:
                    mv = suite.greedy.choose(st, rng) if rng.random() < 0.85 else rng.choice(moves)
                else:
                    caps = [m for m in moves if m.kind == CAPTURE]
                    if caps and st.goats_captured < 4 and rng.random() < 0.35:
                        mv = rng.choice(caps)
                    else:
                        mv = rng.choice(moves)
                st.make(mv)
            # Now explore 40 movement plies
            for _ in range(40):
                if st.winner() is not None:
                    break
                evaluate_state(st, "movement_mine")
                moves = st.legal_moves()
                mv = suite.greedy.choose(st, rng) if rng.random() < 0.55 else rng.choice(moves)
                st.make(mv)

    print(f"Mined {len(candidates)} unique canonical candidates: {counts()}")
    return candidates


def goal_text(kind: str, side: str, par: int, hand: int) -> str:
    if kind == "trap":
        verb = "Place & trap" if hand > 0 else "Trap"
        return f"{verb} all 4 tigers in {par} {'move' if par == 1 else 'moves'}"
    if kind == "strike":
        return f"Win as Tigers in {par} {'move' if par == 1 else 'moves'}"
    if side == GOAT:
        return (
            "Find the only goat move that holds the draw"
            if par == 1
            else f"Hold the draw as Goats ({par} moves)"
        )
    return (
        "Find the only tiger move that holds the draw"
        if par == 1
        else f"Hold the draw as Tigers ({par} moves)"
    )


def curate_21_puzzles(suite: SolverSuite, candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    used_canons: set[int] = set()
    puzzles: List[Dict[str, Any]] = []

    def pick_best(
        allowed_kinds: Tuple[str, ...],
        preferred_pars: Tuple[int, ...],
        require_bot_blunder: bool = True,
    ) -> Optional[Dict[str, Any]]:
        for req_blunder in ([True, False] if require_bot_blunder else [False]):
            for par_set in [preferred_pars, (1, 2, 3)]:
                pool = [
                    c
                    for c in candidates
                    if c["canon"] not in used_canons
                    and c["kind"] in allowed_kinds
                    and c["par"] in par_set
                    and (not req_blunder or c["botBlunders"] >= 1)
                ]
                pool.sort(key=lambda c: (c["botBlunders"] >= 2, c["score"]), reverse=True)
                for cand in pool:
                    nodes = build_verification_tree(suite, cand["state"], cand["kind"], cand["par"])
                    ok, actual_par = verify_tree_solvable(nodes, cand["key"], cand["kind"])
                    if ok:
                        used_canons.add(cand["canon"])
                        return {**cand, "nodes": nodes, "actual_par": actual_par}
        return None

    for idx in range(21):
        number = idx + 1
        day_label, slot_kind, difficulty = WEEKLY_TEMPLATE[idx % 7]

        if number == 1:
            # Flagship Puzzle #1 for judges: sharp 2-move Trap where bots blunder!
            chosen = pick_best(("trap",), (2,), require_bot_blunder=True)
        elif slot_kind == "trap":
            pref = (2,) if difficulty == "easy" else ((2, 3) if difficulty == "medium" else (3, 2))
            chosen = pick_best(("trap",), pref, require_bot_blunder=True)
        elif slot_kind == "strike":
            chosen = pick_best(("strike",), (2, 3), require_bot_blunder=True)
        elif slot_kind == "hold":
            pref = (1, 2) if difficulty == "medium" else (2, 1)
            chosen = pick_best(("hold",), pref, require_bot_blunder=True)
        else:
            # Sun Boss: par 3 Trap or Strike!
            chosen = pick_best(("trap", "strike"), (3, 2), require_bot_blunder=True)

        if chosen is None:
            raise RuntimeError(f"Could not find verified candidate for slot #{number} ({day_label} {slot_kind})")

        st: GameState = chosen["state"]
        actual_par = chosen["actual_par"]
        puzzles.append(
            {
                "id": f"BC-{number:04d}",
                "number": number,
                "dayLabel": day_label,
                "kind": chosen["kind"],
                "difficulty": difficulty,
                "side": chosen["side"],
                "par": actual_par,
                "goal": goal_text(chosen["kind"], chosen["side"], actual_par, st.goats_in_hand),
                "start": chosen["key"],
                "botPicks": chosen["botPicks"],
                "nodes": chosen["nodes"],
            }
        )
        print(
            f"  #{number:02d} ({day_label} {chosen['kind']:6s} {difficulty:6s}) "
            f"par={actual_par} ans={chosen['answer']:6s} "
            f"bots={chosen['botPicks']} blunders={chosen['botBlunders']}/3 "
            f"nodes={len(chosen['nodes'])} src={chosen['source']}"
        )

    return puzzles


def main() -> None:
    print(f"Loading BagchalAI solver suite from {BAGCHAL_REPO} (read-only)...")
    suite = SolverSuite(BAGCHAL_REPO)
    candidates = mine_candidates(suite, seed=2026)
    print("\nCurating 21 Mon-Sun daily puzzles...")
    puzzles = curate_21_puzzles(suite, candidates)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(puzzles, indent=2) + "\n", encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024.0
    print(f"\nWrote {len(puzzles)} verified puzzles to {OUT_PATH} ({size_kb:.1f} KB)")
    suite.tb.close()


if __name__ == "__main__":
    main()
