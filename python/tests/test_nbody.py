"""Symplectic conservation, 4th-order convergence & Lagrange equilibrium proofs."""

from __future__ import annotations

import math
import unittest

from orbit_choreo.nbody import (
    Body,
    compute_accelerations,
    figure_eight_initial,
    step_euler,
    step_yoshida,
    total_energy_and_momentum,
)


class SymplecticOrbitProofs(unittest.TestCase):
    def test_figure_eight_periodicity_and_energy_conservation(self) -> None:
        init = figure_eight_initial()
        bodies = figure_eight_initial()
        h0, lz0 = total_energy_and_momentum(bodies)
        period = 6.32591398
        steps = 2000
        dt = period / steps
        max_dh = 0.0
        for _ in range(steps):
            step_yoshida(bodies, dt)
            h, lz = total_energy_and_momentum(bodies)
            max_dh = max(max_dh, abs(h - h0))
            self.assertLess(abs(lz - lz0), 1e-12)

        self.assertLess(max_dh, 1e-8)
        # After one full period T, all 3 bodies return to their exact initial coordinates!
        for b, b0 in zip(bodies, init):
            self.assertLess(math.hypot(b.x - b0.x, b.y - b0.y), 5e-4)

    def test_yoshida_is_fourth_order_and_crushes_euler(self) -> None:
        def max_energy_err(steps: int) -> float:
            b = figure_eight_initial()
            h0, _ = total_energy_and_momentum(b)
            dt = 2.0 / steps
            m = 0.0
            for _ in range(steps):
                step_yoshida(b, dt)
                h, _ = total_energy_and_momentum(b)
                m = max(m, abs(h - h0))
            return m

        e_coarse = max_energy_err(200)
        e_fine = max_energy_err(400)
        ratio = e_coarse / e_fine
        # 4th order => halving dt shrinks error by ~2^4 = 16x
        self.assertGreater(ratio, 14.0)
        self.assertLess(ratio, 18.0)

        # Explicit Euler at identical dt drifts > 1000x worse
        eu = figure_eight_initial()
        h0, _ = total_energy_and_momentum(eu)
        for _ in range(400):
            step_euler(eu, 2.0 / 400)
        h_eu, _ = total_energy_and_momentum(eu)
        self.assertGreater(abs(h_eu - h0), e_fine * 1000.0)

    def test_lagrange_l4_equilateral_corotating_equilibrium(self) -> None:
        m1, m2, sep = 1.0, 0.02, 1.8
        total_m = m1 + m2
        r1 = -(m2 / total_m) * sep
        r2 = (m1 / total_m) * sep
        omega2 = total_m / (sep**3)
        l4x = r1 + 0.5 * sep
        l4y = 0.5 * math.sqrt(3.0) * sep
        bodies = [Body(m1, r1, 0.0, 0.0, 0.0), Body(m2, r2, 0.0, 0.0, 0.0), Body(1e-9, l4x, l4y, 0.0, 0.0)]
        ax, ay = compute_accelerations(bodies)
        # Gravitational acceleration at L4 must equal centripetal acceleration (-omega^2 * x, -omega^2 * y)
        self.assertAlmostEqual(ax[2], -omega2 * l4x, places=13)
        self.assertAlmostEqual(ay[2], -omega2 * l4y, places=13)


if __name__ == "__main__":
    unittest.main()
