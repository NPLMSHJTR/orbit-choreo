import assert from "node:assert/strict";
import test from "node:test";

import {
  CHOREO_PRESETS,
  cloneBodies,
  invariants,
  stepEuler,
  stepYoshida,
  universeDivergence,
} from "../docs/js/nbody-engine.js";

test("Yoshida 4th-order symplectic preserves Figure-8 energy & angular momentum to < 1e-8", () => {
  const fig8 = CHOREO_PRESETS[0];
  const bodies = cloneBodies(fig8.bodies);
  const i0 = invariants(bodies, 1.0, 0.0);
  const dt = 6.32591398 / 1500;
  let maxErr = 0;
  for (let s = 0; s < 1500; s++) {
    stepYoshida(bodies, dt, 1.0, 0.0);
    const cur = invariants(bodies, 1.0, 0.0);
    maxErr = Math.max(maxErr, Math.abs(cur.H - i0.H));
    assert.ok(Math.abs(cur.Lz - i0.Lz) < 1e-12);
  }
  assert.ok(maxErr < 1e-8, `expected < 1e-8 energy drift, got ${maxErr}`);
});

test("twin-universe butterfly effect amplifies 1e-6 perturbation exponentially", () => {
  const chaos = CHOREO_PRESETS.find((p) => p.id === "chaos-twin");
  const a = cloneBodies(chaos.bodies);
  const b = cloneBodies(chaos.bodies);
  b[0].x += 1e-6;
  const d0 = universeDivergence(a, b);
  for (let s = 0; s < 3500; s++) {
    stepYoshida(a, chaos.dt, 1.0, chaos.softening);
    stepYoshida(b, chaos.dt, 1.0, chaos.softening);
  }
  const d1 = universeDivergence(a, b);
  assert.ok(d1 > d0 * 1000, `expected >1000x chaotic divergence, got ${d1 / d0}`);
});

test("Yoshida beats explicit Euler by > 1000x on energy conservation", () => {
  const fig8 = CHOREO_PRESETS[0];
  const y = cloneBodies(fig8.bodies);
  const e = cloneBodies(fig8.bodies);
  const h0 = invariants(y).H;
  for (let s = 0; s < 400; s++) {
    stepYoshida(y, 0.005);
    stepEuler(e, 0.005);
  }
  const errY = Math.abs(invariants(y).H - h0);
  const errE = Math.abs(invariants(e).H - h0);
  assert.ok(errE > errY * 1000, `Euler ${errE} vs Yoshida ${errY}`);
});
