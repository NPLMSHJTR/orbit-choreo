"""Independent Python 4th-order Yoshida symplectic N-body reference implementation."""

from __future__ import annotations

import math
from dataclasses import dataclass

CBRT2 = 2.0 ** (1.0 / 3.0)
W1 = 1.0 / (2.0 - CBRT2)
W0 = -CBRT2 / (2.0 - CBRT2)
YOSHIDA_C = (0.5 * W1, 0.5 * (W0 + W1), 0.5 * (W0 + W1), 0.5 * W1)
YOSHIDA_D = (W1, W0, W1)


@dataclass
class Body:
    m: float
    x: float
    y: float
    vx: float
    vy: float


def figure_eight_initial() -> list[Body]:
    return [
        Body(1.0, -0.97000436, 0.24308753, 0.466203685, 0.43236573),
        Body(1.0, 0.97000436, -0.24308753, 0.466203685, 0.43236573),
        Body(1.0, 0.0, 0.0, -0.93240737, -0.86473146),
    ]


def compute_accelerations(bodies: list[Body], g: float = 1.0, softening: float = 0.0) -> tuple[list[float], list[float]]:
    n = len(bodies)
    ax = [0.0] * n
    ay = [0.0] * n
    eps2 = softening * softening
    for i in range(n):
        bi = bodies[i]
        for j in range(i + 1, n):
            bj = bodies[j]
            dx = bj.x - bi.x
            dy = bj.y - bi.y
            r2 = dx * dx + dy * dy + eps2
            inv_r = 1.0 / math.sqrt(r2)
            f = g * inv_r * inv_r * inv_r
            ax[i] += f * bj.m * dx
            ay[i] += f * bj.m * dy
            ax[j] -= f * bi.m * dx
            ay[j] -= f * bi.m * dy
    return ax, ay


def step_yoshida(bodies: list[Body], dt: float, g: float = 1.0, softening: float = 0.0) -> None:
    for b in bodies:
        b.x += YOSHIDA_C[0] * dt * b.vx
        b.y += YOSHIDA_C[0] * dt * b.vy
    for s in range(3):
        ax, ay = compute_accelerations(bodies, g, softening)
        kdt = YOSHIDA_D[s] * dt
        ddt = YOSHIDA_C[s + 1] * dt
        for i, b in enumerate(bodies):
            b.vx += kdt * ax[i]
            b.vy += kdt * ay[i]
            b.x += ddt * b.vx
            b.y += ddt * b.vy


def step_euler(bodies: list[Body], dt: float, g: float = 1.0, softening: float = 0.0) -> None:
    ax, ay = compute_accelerations(bodies, g, softening)
    for i, b in enumerate(bodies):
        b.x += dt * b.vx
        b.y += dt * b.vy
        b.vx += dt * ax[i]
        b.vy += dt * ay[i]


def total_energy_and_momentum(bodies: list[Body], g: float = 1.0, softening: float = 0.0) -> tuple[float, float]:
    n = len(bodies)
    eps2 = softening * softening
    kinetic = 0.0
    potential = 0.0
    lz = 0.0
    for i in range(n):
        bi = bodies[i]
        kinetic += 0.5 * bi.m * (bi.vx * bi.vx + bi.vy * bi.vy)
        lz += bi.m * (bi.x * bi.vy - bi.y * bi.vx)
        for j in range(i + 1, n):
            bj = bodies[j]
            potential -= g * bi.m * bj.m / math.sqrt((bj.x - bi.x) ** 2 + (bj.y - bi.y) ** 2 + eps2)
    return kinetic + potential, lz
