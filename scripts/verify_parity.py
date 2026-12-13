#!/usr/bin/env python3
"""Cross-language JS <-> Python 500-step Yoshida Figure-8 trajectory parity (< 1e-12)."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python" / "src"))

from orbit_choreo.nbody import figure_eight_initial, step_yoshida, total_energy_and_momentum

NODE_PROBE = r"""
import { CHOREO_PRESETS, cloneBodies, invariants, stepYoshida } from "./docs/js/nbody-engine.js";
const bodies = cloneBodies(CHOREO_PRESETS[0].bodies);
for (let s = 0; s < 500; s++) stepYoshida(bodies, 0.004, 1.0, 0.0);
const inv = invariants(bodies, 1.0, 0.0);
console.log(JSON.stringify({ bodies: bodies.map((b) => [b.x, b.y, b.vx, b.vy]), H: inv.H, Lz: inv.Lz }));
"""


def main() -> int:
    js = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", NODE_PROBE], cwd=ROOT, text=True))
    py_bodies = figure_eight_initial()
    for _ in range(500):
        step_yoshida(py_bodies, 0.004, 1.0, 0.0)
    py_h, py_lz = total_energy_and_momentum(py_bodies)

    max_diff = 0.0

    def chk(label: str, a: float, b: float) -> None:
        nonlocal max_diff
        d = abs(a - b)
        max_diff = max(max_diff, d)
        if d > 1e-12:
            raise AssertionError(f"Parity mismatch {label}: js={a} py={b} diff={d}")

    for i, b in enumerate(py_bodies):
        for j, val in enumerate((b.x, b.y, b.vx, b.vy)):
            chk(f"body[{i}][{j}]", js["bodies"][i][j], val)
    chk("H", js["H"], py_h)
    chk("Lz", js["Lz"], py_lz)

    print(f"[PASS] JS <-> Python 500-step Yoshida Figure-8 parity verified (max diff = {max_diff:.2e})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
