/**
 * orbit-choreo Interactive Celestial Observatory Controller
 */

import {
  CHOREO_PRESETS,
  cloneBodies,
  invariants,
  stepEuler,
  stepYoshida,
  universeDivergence,
} from "./nbody-engine.js";

const canvas = document.getElementById("space-canvas");
const ctx = canvas.getContext("2d");
const driftCanvas = document.getElementById("drift-canvas");
const dctx = driftCanvas.getContext("2d");

const presetBar = document.getElementById("preset-bar");
const eulerBtn = document.getElementById("euler-btn");
const pauseBtn = document.getElementById("pause-btn");
const resetBtn = document.getElementById("reset-btn");

const teleDrift = document.getElementById("tele-drift");
const teleExtraPill = document.getElementById("tele-extra-pill");
const teleExtraLabel = document.getElementById("tele-extra-label");
const teleExtraVal = document.getElementById("tele-extra-val");
const teleTime = document.getElementById("tele-time");

const stH = document.getElementById("st-h");
const stLz = document.getElementById("st-lz");
const stCount = document.getElementById("st-count");
const stMaxErr = document.getElementById("st-maxerr");

const ctrlSpeed = document.getElementById("ctrl-speed");
const ctrlTrail = document.getElementById("ctrl-trail");
const ctrlMass = document.getElementById("ctrl-mass");
const ctrlCom = document.getElementById("ctrl-com");

const stars = Array.from({ length: 170 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.4 + Math.random() * 1.1,
  a: 0.14 + Math.random() * 0.45,
}));

const state = {
  presetIdx: 0,
  preset: CHOREO_PRESETS[0],
  bodies: [],
  trails: [],
  ghostBodies: [],
  ghostTrails: [],
  showEuler: false,
  paused: false,
  time: 0,
  h0: 0,
  maxRelErr: 0,
  speed: 1.0,
  trailLen: 260,
  launchMass: 0.05,
  lockCom: true,
  driftHistory: [],
  extraHistory: [],
  slingshot: null,
};

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(320, Math.floor(rect.width * dpr));
  canvas.height = Math.max(260, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);

function loadPreset(idx) {
  state.presetIdx = idx;
  state.preset = CHOREO_PRESETS[idx];
  state.bodies = cloneBodies(state.preset.bodies);
  state.trails = state.bodies.map(() => []);
  state.time = 0;
  state.maxRelErr = 0;
  state.driftHistory = [];
  state.extraHistory = [];

  if (state.preset.twinChaos) {
    state.ghostBodies = cloneBodies(state.preset.bodies).map((b, i) => ({
      ...b,
      x: i === 0 ? b.x + 1e-6 : b.x,
      color: "#fb7185",
    }));
    state.ghostTrails = state.ghostBodies.map(() => []);
    teleExtraPill.style.display = "inline-flex";
    teleExtraLabel.textContent = "双宇宙间距 ‖Δr‖";
  } else if (state.showEuler) {
    state.ghostBodies = cloneBodies(state.preset.bodies).map((b) => ({ ...b, color: "rgba(251,113,133,0.75)" }));
    state.ghostTrails = state.ghostBodies.map(() => []);
    teleExtraPill.style.display = "inline-flex";
    teleExtraLabel.textContent = "欧拉漂移";
  } else {
    state.ghostBodies = [];
    state.ghostTrails = [];
    teleExtraPill.style.display = "none";
  }

  state.h0 = invariants(state.bodies, 1.0, state.preset.softening).H;

  document.getElementById("cap-title").textContent = state.preset.title;
  document.getElementById("cap-formula").textContent = state.preset.formula;
  document.getElementById("cap-note").textContent = state.preset.note;
  presetBar.querySelectorAll(".preset-btn").forEach((b, i) => b.classList.toggle("active", i === idx));
}

CHOREO_PRESETS.forEach((p, idx) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "preset-btn";
  btn.textContent = p.title;
  btn.title = p.subtitle;
  btn.addEventListener("click", () => loadPreset(idx));
  presetBar.appendChild(btn);
});

eulerBtn.addEventListener("click", () => {
  state.showEuler = !state.showEuler;
  eulerBtn.classList.toggle("btn-on", state.showEuler);
  loadPreset(state.presetIdx);
});

pauseBtn.addEventListener("click", () => {
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "▶ 继续" : "⏸ 暂停";
});

resetBtn.addEventListener("click", () => loadPreset(state.presetIdx));

ctrlSpeed.addEventListener("input", () => {
  state.speed = Number(ctrlSpeed.value);
  document.getElementById("val-speed").textContent = `${state.speed.toFixed(1)}×`;
});
ctrlTrail.addEventListener("input", () => {
  state.trailLen = Number(ctrlTrail.value);
  document.getElementById("val-trail").textContent = String(state.trailLen);
});
ctrlMass.addEventListener("input", () => {
  state.launchMass = Number(ctrlMass.value);
  document.getElementById("val-mass").textContent = state.launchMass.toFixed(2);
});
ctrlCom.addEventListener("change", () => (state.lockCom = ctrlCom.checked));

/* --------------------- Slingshot Planet Launcher --------------------- */
function worldCenter() {
  const rect = canvas.getBoundingClientRect();
  return [rect.width * 0.5, rect.height * 0.5];
}

function screenToWorld(sx, sy, comX, comY) {
  const [cx, cy] = worldCenter();
  const s = state.preset.scale;
  return [(sx - cx) / s + comX, (sy - cy) / s + comY];
}

canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  state.slingshot = { sx, sy, cx: sx, cy: sy };
});
canvas.addEventListener("pointermove", (e) => {
  if (!state.slingshot) return;
  const rect = canvas.getBoundingClientRect();
  state.slingshot.cx = e.clientX - rect.left;
  state.slingshot.cy = e.clientY - rect.top;
});
window.addEventListener("pointerup", () => {
  if (!state.slingshot) return;
  const { sx, sy, cx, cy } = state.slingshot;
  state.slingshot = null;
  const inv = invariants(state.bodies, 1.0, state.preset.softening);
  const camX = state.lockCom ? inv.comX : 0;
  const camY = state.lockCom ? inv.comY : 0;
  const [wx, wy] = screenToWorld(sx, sy, camX, camY);
  const vx = ((sx - cx) / state.preset.scale) * 1.15;
  const vy = ((sy - cy) / state.preset.scale) * 1.15;
  const palette = ["#34d399", "#a78bfa", "#38bdf8", "#fb923c", "#f472b6"];
  state.bodies.push({
    name: `探测器 #${state.bodies.length + 1}`,
    m: state.launchMass,
    x: wx,
    y: wy,
    vx,
    vy,
    color: palette[state.bodies.length % palette.length],
    radius: Math.max(4, Math.min(10, 4 + state.launchMass * 5)),
  });
  state.trails.push([]);
  state.h0 = invariants(state.bodies, 1.0, state.preset.softening).H;
  state.maxRelErr = 0;
});

function drawDriftScope() {
  const W = driftCanvas.width;
  const H = driftCanvas.height;
  dctx.clearRect(0, 0, W, H);
  dctx.strokeStyle = "rgba(148,174,224,0.12)";
  dctx.lineWidth = 1;
  for (let y = 26; y < H; y += 26) {
    dctx.beginPath();
    dctx.moveTo(0, y);
    dctx.lineTo(W, y);
    dctx.stroke();
  }

  const plotLogSeries = (arr, color) => {
    if (arr.length < 2) return;
    dctx.beginPath();
    dctx.strokeStyle = color;
    dctx.lineWidth = 1.8;
    for (let i = 0; i < arr.length; i++) {
      const x = (i / (arr.length - 1)) * (W - 8) + 4;
      // Map log10(val) in [-12, +1] -> [H-6, 6]
      const lg = Math.max(-12, Math.min(1, Math.log10(Math.max(1e-13, arr[i]))));
      const y = H - 6 - ((lg + 12) / 13) * (H - 12);
      if (i === 0) dctx.moveTo(x, y);
      else dctx.lineTo(x, y);
    }
    dctx.stroke();
  };

  plotLogSeries(state.driftHistory, "#34d399");
  plotLogSeries(state.extraHistory, "#fb7185");
}

function draw() {
  const rect = canvas.getBoundingClientRect();
  const W = rect.width;
  const H = rect.height;

  ctx.fillStyle = "#03050b";
  ctx.fillRect(0, 0, W, H);

  // Deep starfield
  for (const s of stars) {
    ctx.fillStyle = `rgba(210, 228, 255, ${s.a})`;
    ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
  }

  const inv = invariants(state.bodies, 1.0, state.preset.softening);
  const camX = state.lockCom ? inv.comX : 0;
  const camY = state.lockCom ? inv.comY : 0;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const scale = state.preset.scale;
  const toScreen = (wx, wy) => [cx + (wx - camX) * scale, cy + (wy - camY) * scale];

  // Draw Lagrange equilateral L4/L5 guide markers
  if (state.preset.showLagrange && state.bodies.length >= 2) {
    const b0 = state.bodies[0];
    const b1 = state.bodies[1];
    const dx = b1.x - b0.x;
    const dy = b1.y - b0.y;
    const cos60 = 0.5;
    const sin60 = Math.sqrt(3) * 0.5;
    for (const [sign, lbl] of [[1, "L₄"], [-1, "L₅"]]) {
      const lx = b0.x + dx * cos60 - sign * dy * sin60;
      const ly = b0.y + sign * dx * sin60 + dy * cos60;
      const [sx, sy] = toScreen(lx, ly);
      ctx.strokeStyle = "rgba(167, 139, 250, 0.32)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      const [s0x, s0y] = toScreen(b0.x, b0.y);
      const [s1x, s1y] = toScreen(b1.x, b1.y);
      ctx.moveTo(s0x, s0y);
      ctx.lineTo(sx, sy);
      ctx.lineTo(s1x, s1y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(216, 180, 254, 0.85)";
      ctx.font = "600 12px ui-monospace, monospace";
      ctx.fillText(lbl, sx + 8, sy - 6);
    }
  }

  const drawTrails = (trails, bodies, alphaScale = 1.0, dashed = false) => {
    if (dashed) ctx.setLineDash([4, 4]);
    for (let i = 0; i < trails.length; i++) {
      const tr = trails[i];
      if (tr.length < 2) continue;
      const col = bodies[i]?.color || "#38f5e6";
      for (let k = 1; k < tr.length; k++) {
        const frac = k / tr.length;
        ctx.strokeStyle = col;
        ctx.globalAlpha = frac * frac * 0.85 * alphaScale;
        ctx.lineWidth = Math.max(0.8, frac * 2.5);
        const [x1, y1] = toScreen(tr[k - 1][0], tr[k - 1][1]);
        const [x2, y2] = toScreen(tr[k][0], tr[k][1]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (dashed) ctx.setLineDash([]);
  };

  // Ghost universe (Twin Chaos or Euler comparison)
  if (state.ghostBodies.length > 0) {
    drawTrails(state.ghostTrails, state.ghostBodies, state.preset.twinChaos ? 0.95 : 0.65, !state.preset.twinChaos);
    for (const b of state.ghostBodies) {
      const [sx, sy] = toScreen(b.x, b.y);
      ctx.beginPath();
      ctx.arc(sx, sy, (b.radius || 7) * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
    }
  }

  // Primary Symplectic Bodies + Glowing Halos
  drawTrails(state.trails, state.bodies, 1.0, false);
  for (const b of state.bodies) {
    const [sx, sy] = toScreen(b.x, b.y);
    const r = b.radius || 7;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 3.4);
    glow.addColorStop(0, b.color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = b.color;
    ctx.stroke();
  }

  // Slingshot aiming vector
  if (state.slingshot) {
    const { sx, sy, cx: mx, cy: my } = state.slingshot;
    ctx.strokeStyle = "#fb7185";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (sx - mx), sy + (sy - my));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#34d399";
    ctx.fill();
  }
}

function tick() {
  if (!state.paused) {
    const substeps = Math.max(1, Math.round(state.preset.stepsPerFrame * state.speed));
    const dt = state.preset.dt;
    const soft = state.preset.softening;

    for (let s = 0; s < substeps; s++) {
      stepYoshida(state.bodies, dt, 1.0, soft);
      if (state.ghostBodies.length > 0) {
        if (state.preset.twinChaos) stepYoshida(state.ghostBodies, dt, 1.0, soft);
        else stepEuler(state.ghostBodies, dt, 1.0, soft);
      }
      state.time += dt;
    }

    for (let i = 0; i < state.bodies.length; i++) {
      state.trails[i].push([state.bodies[i].x, state.bodies[i].y]);
      if (state.trails[i].length > state.trailLen) state.trails[i].shift();
    }
    for (let i = 0; i < state.ghostBodies.length; i++) {
      state.ghostTrails[i].push([state.ghostBodies[i].x, state.ghostBodies[i].y]);
      if (state.ghostTrails[i].length > state.trailLen) state.ghostTrails[i].shift();
    }

    const inv = invariants(state.bodies, 1.0, soft);
    const relErr = Math.abs(inv.H - state.h0) / Math.max(1e-9, Math.abs(state.h0));
    if (relErr > state.maxRelErr) state.maxRelErr = relErr;

    state.driftHistory.push(relErr);
    if (state.driftHistory.length > 160) state.driftHistory.shift();

    if (state.ghostBodies.length > 0) {
      let extraVal;
      if (state.preset.twinChaos) {
        extraVal = universeDivergence(state.bodies, state.ghostBodies);
      } else {
        const gInv = invariants(state.ghostBodies, 1.0, soft);
        extraVal = Math.abs(gInv.H - state.h0) / Math.max(1e-9, Math.abs(state.h0));
      }
      state.extraHistory.push(extraVal);
      if (state.extraHistory.length > 160) state.extraHistory.shift();
      teleExtraVal.textContent = extraVal.toExponential(2);
    }

    teleDrift.textContent = relErr.toExponential(2);
    teleTime.textContent = state.time.toFixed(2);
    stH.textContent = inv.H.toFixed(6);
    stLz.textContent = inv.Lz.toFixed(6);
    stCount.textContent = String(state.bodies.length);
    stMaxErr.textContent = state.maxRelErr.toExponential(2);
    drawDriftScope();
  }

  draw();
  requestAnimationFrame(tick);
}

resize();
loadPreset(0);
requestAnimationFrame(tick);
