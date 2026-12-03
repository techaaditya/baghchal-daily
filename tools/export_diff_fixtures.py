"""
Export 2,000+ ground-truth Bagh Chal positions from D:\Downloads\BagchalAI\bagh_core
to tests/fixtures/diff_positions.json for Vitest differential verification.

Agent Task:
  1. Inspect D:\Downloads\BagchalAI\bagh_core\ (state.py / movegen).
  2. Wire the GameState adapter below to output:
       {"key": "25chars|hand|captured|turn", "moves": ["+12", ...], "winner": "T"|"G"|null}
  3. Run: python tools/export_diff_fixtures.py
"""
import json
import os
import random
import sys
from pathlib import Path

DEFAULT_REPO = r"D:\Downloads\BagchalAI"
BAGCHAL_REPO = Path(os.environ.get("BAGCHAL_REPO", DEFAULT_REPO)).resolve()
sys.path.insert(0, str(BAGCHAL_REPO))

OUT_PATH = Path("tests/fixtures/diff_positions.json")


def export_fixtures(num_positions: int = 2000, seed: int = 2026) -> None:
    rng = random.Random(seed)
    raise NotImplementedError(
        f"Inspect {BAGCHAL_REPO / 'bagh_core'} and wire GameState -> key/moves/winner, "
        f"sampling {num_positions} positions across placement, movement, and terminal states."
    )


if __name__ == "__main__":
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    export_fixtures()
