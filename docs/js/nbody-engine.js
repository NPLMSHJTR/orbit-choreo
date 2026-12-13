/**
 * orbit-choreo — 4th-Order Yoshida Symplectic N-Body Physics Engine
 * Zero dependencies. Runs identically in browser ES Modules and Node.js tests.
 */

// Exact Yoshida (1990) 4th-order symplectic coefficients
const CBRT2 = Math.cbrt(2);
const W1 = 1 / (2 - CBRT2);
const W0 = -CBRT2 / (2 - CBRT2);
export const YOSHIDA_C = Object.freeze([0.5 * W1, 0.5 * (W0 + W1), 0.5 * (W0 + W1), 0.5 * W1]);
export const YOSHIDA_D = Object.freeze([W1, W0, W1]);

export function cloneBodies(bodies) {
  return bodies.map((b) => ({ ...b }));
}

/** Compute pairwise Newtonian gravitational accelerations in-place into ax, ay arrays. */
export function computeAccelerations(bodies, G = 1.0, softening = 0.0) {
  const n = bodies.length;
  const ax = new Float64Array(n);
  const ay = new Float64Array(n);
  const eps2 = softening * softening;

  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const r2 = dx * dx + dy * dy + eps2;
      const invR = 1 / Math.sqrt(r2);
      const invR3 = invR * invR * invR;
      const f = G * invR3;
      ax[i] += f * bj.m * dx;
      ay[i] += f * bj.m * dy;
      ax[j] -= f * bi.m * dx;
      ay[j] -= f * bi.m * dy;
    }
  }
  return { ax, ay };
}

/** Exact 4th-order Yoshida symplectic step (time-reversible & phase-space volume preserving). */
export function stepYoshida(bodies, dt, G = 1.0, softening = 0.0) {
  const n = bodies.length;
  // Drift 1
  for (let i = 0; i < n; i++) {
    bodies[i].x += YOSHIDA_C[0] * dt * bodies[i].vx;
    bodies[i].y += YOSHIDA_C[0] * dt * bodies[i].vy;
  }
  for (let s = 0; s < 3; s++) {
    const { ax, ay } = computeAccelerations(bodies, G, softening);
    const kickDt = YOSHIDA_D[s] * dt;
    const driftDt = YOSHIDA_C[s + 1] * dt;
    for (let i = 0; i < n; i++) {
      bodies[i].vx += kickDt * ax[i];
      bodies[i].vy += kickDt * ay[i];
      bodies[i].x += driftDt * bodies[i].vx;
      bodies[i].y += driftDt * bodies[i].vy;
    }
  }
}

/** Naive 1st-order explicit Euler step (used strictly for live energy-drift comparison!). */
export function stepEuler(bodies, dt, G = 1.0, softening = 0.0) {
  const { ax, ay } = computeAccelerations(bodies, G, softening);
  for (let i = 0; i < bodies.length; i++) {
    bodies[i].x += dt * bodies[i].vx;
    bodies[i].y += dt * bodies[i].vy;
    bodies[i].vx += dt * ax[i];
    bodies[i].vy += dt * ay[i];
  }
}

/** Exact Hamiltonian conserved invariants: Kinetic, Potential, Total Energy, Momentum, Angular Momentum. */
export function invariants(bodies, G = 1.0, softening = 0.0) {
  const n = bodies.length;
  const eps2 = softening * softening;
  let T = 0;
  let V = 0;
  let px = 0;
  let py = 0;
  let Lz = 0;
  let totalM = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    T += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy);
    px += b.m * b.vx;
    py += b.m * b.vy;
    Lz += b.m * (b.x * b.vy - b.y * b.vx);
    totalM += b.m;
    cx += b.m * b.x;
    cy += b.m * b.y;
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const r = Math.sqrt((bj.x - b.x) ** 2 + (bj.y - b.y) ** 2 + eps2);
      V -= (G * b.m * bj.m) / r;
    }
  }
  return {
    T,
    V,
    H: T + V,
    px,
    py,
    Lz,
    comX: totalM > 0 ? cx / totalM : 0,
    comY: totalM > 0 ? cy / totalM : 0,
  };
}

/** Exact equilateral Lagrange L4/L5 coordinates & orbital velocity for circular binary (m1, m2, sep). */
export function buildTrojanSystem(m1 = 1.0, m2 = 0.02, sep = 1.8) {
  const M = m1 + m2;
  const r1 = -(m2 / M) * sep;
  const r2 = (m1 / M) * sep;
  const omega = Math.sqrt(M / (sep ** 3));

  const bodies = [
    { name: "恒星 Primary", m: m1, x: r1, y: 0, vx: 0, vy: r1 * omega, color: "#ffd875", radius: 13 },
    { name: "巨行星 Secondary", m: m2, x: r2, y: 0, vx: 0, vy: r2 * omega, color: "#38f5e6", radius: 7 },
  ];

  // Exact L4 (+60°) and L5 (-60°) equilateral positions with tiny libration perturbations
  const l4x = r1 + sep * 0.5;
  const l4y = sep * (Math.sqrt(3) * 0.5);
  const offsets = [
    [0, 0],
    [0.035, -0.02],
    [-0.03, 0.025],
    [0.015, 0.035],
    [-0.04, -0.015],
  ];
  for (const sign of [1, -1]) {
    for (let k = 0; k < offsets.length; k++) {
      const x = l4x + offsets[k][0];
      const y = sign * l4y + offsets[k][1];
      bodies.push({
        name: sign > 0 ? `L4 特洛伊 #${k + 1}` : `L5 特洛伊 #${k + 1}`,
        m: 1e-7,
        x,
        y,
        vx: -omega * y,
        vy: omega * x,
        color: sign > 0 ? "#a78bfa" : "#fb7185",
        radius: 3,
      });
    }
  }
  return { bodies, omega, sep };
}

/** Euclidean phase-space distance between two parallel universes (for Lyapunov butterfly effect). */
export function universeDivergence(a, b) {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    sum += (a[i].x - b[i].x) ** 2 + (a[i].y - b[i].y) ** 2;
  }
  return Math.sqrt(sum);
}

export const CHOREO_PRESETS = [
  {
    id: "figure8",
    title: "∞ 三体 8 字编舞",
    subtitle: "Chenciner–Montgomery (2000) 著名周期解",
    formula: "T = 6.32591398 · 4th-Order Yoshida Symplectic",
    note: "三个等质量天体在零角动量下沿同一条 8 字形轨迹永不碰撞地相互追逐。点击右上角「欧拉法对比」可亲眼见证普通积分如何迅速破坏守恒并甩飞天体。",
    scale: 215,
    dt: 0.004,
    softening: 0.0,
    stepsPerFrame: 6,
    bodies: [
      { name: "天体 α", m: 1, x: -0.97000436, y: 0.24308753, vx: 0.466203685, vy: 0.43236573, color: "#38f5e6", radius: 8 },
      { name: "天体 β", m: 1, x: 0.97000436, y: -0.24308753, vx: 0.466203685, vy: 0.43236573, color: "#fb7185", radius: 8 },
      { name: "天体 γ", m: 1, x: 0, y: 0, vx: -0.93240737, vy: -0.86473146, color: "#facc15", radius: 8 },
    ],
  },
  {
    id: "butterfly",
    title: "🦋 蝴蝶三体编舞",
    subtitle: "Šuvakov–Dmitrašinović (2013) Butterfly I 周期轨道",
    formula: "v₀ = (0.306893, 0.125507) · Symplectic Braided Orbit",
    note: "物理学家在 2013 年通过计算机搜索发现的 13 个全新三体周期解之一：三星在空间编织出极其华丽的对称蝴蝶羽翼。",
    scale: 185,
    dt: 0.003,
    softening: 0.0,
    stepsPerFrame: 7,
    bodies: [
      { name: "蝶翼 A", m: 1, x: -1, y: 0, vx: 0.306893, vy: 0.125507, color: "#60a5fa", radius: 8 },
      { name: "蝶翼 B", m: 1, x: 1, y: 0, vx: 0.306893, vy: 0.125507, color: "#f472b6", radius: 8 },
      { name: "蝶心 C", m: 1, x: 0, y: 0, vx: -0.613786, vy: -0.251014, color: "#34d399", radius: 8 },
    ],
  },
  {
    id: "chaos-twin",
    title: "💥 双宇宙 10⁻⁶ 蝴蝶效应",
    subtitle: "初始仅相差百万分之一坐标的两组三体系统实时指数分裂",
    formula: "‖Δr(t)‖ ≈ ‖Δr₀‖ · exp(λ_L · t)   (Positive Lyapunov Exponent)",
    note: "青色宇宙与珊瑚红宇宙初始位置仅差 0.000001！前几秒完全重合，随后混沌正李雅普诺夫指数将微扰放大百万倍，演化出截然不同的命运。",
    scale: 155,
    dt: 0.0025,
    softening: 0.025,
    stepsPerFrame: 6,
    twinChaos: true,
    bodies: [
      { name: "恒星 1", m: 1.15, x: -0.95, y: 0.35, vx: 0.25, vy: 0.38, color: "#38f5e6", radius: 8.5 },
      { name: "恒星 2", m: 1.0, x: 0.92, y: -0.28, vx: 0.18, vy: -0.42, color: "#38f5e6", radius: 8 },
      { name: "恒星 3", m: 0.85, x: 0.08, y: -0.15, vx: -0.55, vy: -0.02, color: "#38f5e6", radius: 7.5 },
    ],
  },
  {
    id: "lagrange",
    title: "🪐 拉格朗日 L₄/L₅ 特洛伊稳定带",
    subtitle: "等边三角形引力平衡点 + 10 颗特洛伊小行星蝌蚪形天平动",
    formula: "μ = m₂/(m₁+m₂) = 0.0196 < μ_Routh (0.03852) ⇒ Linearly Stable",
    note: "当伴星质量比低于 Routh 临界值 0.03852 时，领先与落后 60° 的 L₄、L₅ 形成引力陷阱，10 颗小行星无需燃料即可长期稳定伴飞。",
    scale: 155,
    dt: 0.006,
    softening: 0.0,
    stepsPerFrame: 5,
    showLagrange: true,
    bodies: buildTrojanSystem(1.0, 0.02, 1.8).bodies,
  },
  {
    id: "moth",
    title: "🌌 蛾翼三体编舞 (Moth I)",
    subtitle: "极近距离引力弹弓飞掠构成的周期星轨",
    formula: "v₀ = (0.464445, 0.396060) · Close-Encounter Choreography",
    note: "三颗恒星高速掠过中心后被强引力猛然折返，形成层叠交错的深空星轨图腾。",
    scale: 170,
    dt: 0.0025,
    softening: 0.0,
    stepsPerFrame: 7,
    bodies: [
      { name: "星 A", m: 1, x: -1, y: 0, vx: 0.464445, vy: 0.39606, color: "#38bdf8", radius: 8 },
      { name: "星 B", m: 1, x: 1, y: 0, vx: 0.464445, vy: 0.39606, color: "#fb923c", radius: 8 },
      { name: "星 C", m: 1, x: 0, y: 0, vx: -0.92889, vy: -0.79212, color: "#c084fc", radius: 8 },
    ],
  },
  {
    id: "slingshot",
    title: "🚀 双星引力弹弓沙盒",
    subtitle: "在画布任意处拖拽拉弓，发射探测器体验引力助推",
    formula: "Δv_assist = 2·v_planet·sin(δ/2)",
    note: "直接按住鼠标拖拽并松开，即可按红色初速矢量发射新天体或探测器，挑战让它绕双星完成引力助推或被俘获成轨道行星！",
    scale: 155,
    dt: 0.0035,
    softening: 0.03,
    stepsPerFrame: 5,
    bodies: [
      { name: "主恒星", m: 1.4, x: -0.75, y: 0, vx: 0, vy: -0.52, color: "#ffd875", radius: 12 },
      { name: "伴恒星", m: 1.0, x: 1.05, y: 0, vx: 0, vy: 0.728, color: "#60a5fa", radius: 10 },
      { name: "探测器 1", m: 0.001, x: -2.2, y: 1.15, vx: 0.88, vy: -0.16, color: "#34d399", radius: 4.5 },
    ],
  },
];
