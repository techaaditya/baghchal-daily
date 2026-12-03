"""
Offline Puzzle Pipeline for Bagh Chal Daily.

Reads D:\Downloads\BagchalAI (Rust 8.9 GB exact tablebase + Venom + Greedy + Phantom + AlphaZero ONNX)
and exports 21 verified, D4-canonicalized daily puzzles to src/server/puzzles.json.
"""
from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

DEFAULT_REPO = r"D:\Downloads\BagchalAI"
BAGCHAL_REPO = Path(os.environ.get("BAGCHAL_REPO", DEFAULT_REPO)).resolve()
sys.path.insert(0, str(BAGCHAL_REPO))

WEEKLY_TEMPLATE = [
    ("Mon", "trap",   "easy"),
    ("Tue", "hold",   "medium"),
    ("Wed", "trap",   "medium"),
    ("Thu", "strike", "medium"),
    ("Fri", "hold",   "hard"),
    ("Sat", "trap",   "hard"),
    ("Sun", "trap",   "boss"),
]


@dataclass
class MoveEval:
    mv: str
    wdl: int        # +1 win, 0 draw, -1 loss (from side-to-move perspective)
    dtw: Optional[int]
    trap_density: float = 0.0


@dataclass
class ProbeResult:
    wdl: int
    dtw: Optional[int]
    moves: List[MoveEval]


def probe_tablebase(pos_key: str) -> ProbeResult:
    """Wire to local D:\Downloads\BagchalAI\bagh_rs server (127.0.0.1:8080/analyze) or CLI."""
    raise NotImplementedError(f"Wire probe_tablebase() using {BAGCHAL_REPO / 'bagh_rs'}")


def get_bot_picks(pos_key: str) -> Dict[str, str]:
    """
    Record first-move picks from Greedy, Phantom (depth=2), and AlphaZero ONNX
    so Crowd Heatmap displays authentic 'Bot Blunder Pins'.
    """
    return {}


def apply_move_key(pos_key: str, mv: str) -> str:
    """Apply move string (+12, 6>7, 7>17j) via bagh_core and return encoded position key."""
    raise NotImplementedError(f"Wire apply_move_key() using {BAGCHAL_REPO / 'bagh_core'}")


def classify_candidate(pos_key: str) -> Optional[Dict[str, Any]]:
    info = probe_tablebase(pos_key)
    side = pos_key.split("|")[3]

    if info.wdl == 1:
        winners = [m for m in info.moves if m.wdl == 1]
        if len(winners) == 1 and winners[0].dtw is not None and 2 <= winners[0].dtw <= 6:
            kind = "trap" if side == "G" else "strike"
            return {"kind": kind, "answer": winners[0], "info": info}

    if info.wdl == 0:
        holders = [m for m in info.moves if m.wdl >= 0]
        losers = [m for m in info.moves if m.wdl < 0]
        if len(holders) == 1 and len(info.moves) >= 4 and len(losers) >= 0.6 * len(info.moves):
            return {"kind": "hold", "answer": holders[0], "info": info}

    return None


def score_juiciness(pos_key: str, cand: Dict[str, Any], bot_picks: Dict[str, str]) -> float:
    ans: MoveEval = cand["answer"]
    info: ProbeResult = cand["info"]
    score = float(ans.dtw or 3) * 1.4
    if bot_picks.get("greedy") and bot_picks["greedy"] != ans.mv:
        score += 3.0
    if bot_picks.get("phantom") and bot_picks["phantom"] != ans.mv:
        score += 3.5
    if bot_picks.get("alphazero") and bot_picks["alphazero"] != ans.mv:
        score += 5.0
    if any(m.mv.endswith("j") and m.wdl < 0 for m in info.moves):
        score += 2.5
    return score


def wdl_str(v: int) -> str:
    return "W" if v > 0 else ("D" if v == 0 else "L")


def auto_why(mv: str, reply: Optional[str], ok: bool, kind: str) -> str:
    if ok:
        if kind == "trap":
            return "Tightens the net — no escape for the tigers."
        if kind == "strike":
            return "Forces the decisive capture."
        return "The only move that holds the draw!"
    if reply and reply.endswith("j"):
        return "Leaves a goat exposed — the tiger pounces."
    return "Gives the opponent room to escape."


def build_verification_tree(start_key: str, kind: str, max_plies: int = 6) -> Dict[str, Any]:
    nodes: Dict[str, Any] = {}

    def expand(pos_key: str, depth: int) -> None:
        if pos_key in nodes or depth <= 0:
            return
        info = probe_tablebase(pos_key)
        move_map: Dict[str, Any] = {}
        nodes[pos_key] = {"moves": move_map}

        for m in info.moves:
            is_ok = (m.wdl == 1) if kind in ("trap", "strike") else (m.wdl >= 0)
            after_player = apply_move_key(pos_key, m.mv)
            opp_info = probe_tablebase(after_player)

            if is_ok and len(opp_info.moves) == 0:
                move_map[m.mv] = {
                    "ok": True,
                    "wdl": wdl_str(m.wdl),
                    "solved": True,
                    "why": auto_why(m.mv, None, True, kind),
                }
                continue

            if opp_info.moves:
                opp_best = sorted(
                    opp_info.moves,
                    key=lambda om: (om.wdl, -(om.dtw or 99) if om.wdl == 1 else (om.dtw or 0)),
                    reverse=True,
                )[0]
                reply_mv = opp_best.mv
                next_key = apply_move_key(after_player, reply_mv)
            else:
                reply_mv, next_key = None, None

            if is_ok and next_key and depth > 1:
                move_map[m.mv] = {
                    "ok": True,
                    "wdl": wdl_str(m.wdl),
                    "reply": reply_mv,
                    "next": next_key,
                    "why": auto_why(m.mv, reply_mv, True, kind),
                }
                expand(next_key, depth - 1)
            else:
                move_map[m.mv] = {
                    "ok": is_ok,
                    "wdl": wdl_str(m.wdl),
                    "reply": reply_mv,
                    "solved": is_ok and depth <= 1,
                    "why": auto_why(m.mv, reply_mv, is_ok, kind),
                }

    expand(start_key, max_plies)
    return nodes


if __name__ == "__main__":
    print(f"Configured for BAGCHAL_REPO={BAGCHAL_REPO}. Wire adapters to generate src/server/puzzles.json.")
