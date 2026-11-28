/* MarsX landing — wireframe globe (canvas). No external libraries. */
(function () {
  "use strict";

  const canvas = document.getElementById("globe");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const CYAN = { r: 58, g: 212, b: 216 };
  const ORANGE = { r: 224, g: 112, b: 48 };

  const TILT = 0.42;
  const MERIDIANS = 14;
  const PARALLELS = 9;

  let rotY = 0.95;
  let ringPhase = 0.2;
  let cssW = 0;
  let cssH = 0;
  let raf = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rotX(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
  }

  function rotYAxis(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
  }

  function rotZ(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
  }

  function project(p, cx, cy, R, yaw) {
    let q = rotYAxis(p, yaw);
    q = rotX(q, TILT);
    return { x: cx + q.x * R, y: cy + q.y * R, z: q.z };
  }

  function strokeDepth(pts, rgb, baseWidth, glow, dash) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    let dashOn = true;
    let dashRun = 0;
    const dashLen = dash ? dash[0] : 0;
    const gapLen = dash ? dash[1] : 0;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const seg = Math.hypot(dx, dy);
      if (seg < 0.01) continue;

      if (dash) {
        if (!dashOn) {
          dashRun += seg;
          if (dashRun >= gapLen) {
            dashOn = true;
            dashRun = 0;
          }
          continue;
        }
        dashRun += seg;
        if (dashRun >= dashLen) {
          dashOn = false;
          dashRun = 0;
        }
      }

      const z = (a.z + b.z) * 0.5;
      const t = (z + 1) * 0.5;
      const alpha = 0.1 + t * 0.86;
      const w = baseWidth * (0.5 + t * 0.75);

      if (glow && t > 0.5) {
        ctx.strokeStyle = "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + "," + (0.1 * t) + ")";
        ctx.lineWidth = w * 3.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + "," + alpha + ")";
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function meridian(lambda, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const phi = -Math.PI / 2 + (i / steps) * Math.PI;
      const c = Math.cos(phi);
      pts.push({ x: c * Math.cos(lambda), y: Math.sin(phi), z: c * Math.sin(lambda) });
    }
    return pts;
  }

  function parallel(phi, steps) {
    const pts = [];
    const r = Math.cos(phi);
    const y = Math.sin(phi);
    for (let i = 0; i <= steps; i++) {
      const lam = (i / steps) * Math.PI * 2;
      pts.push({ x: r * Math.cos(lam), y: y, z: r * Math.sin(lam) });
    }
    return pts;
  }

  function ring(scale, rx, rz, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      let p = { x: Math.cos(t) * scale, y: Math.sin(t) * scale, z: 0 };
      p = rotX(p, rx);
      p = rotZ(p, rz);
      pts.push(p);
    }
    return pts;
  }

  function arc(scale, rx, rz, start, end, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = start + (i / steps) * (end - start);
      let p = { x: Math.cos(t) * scale, y: Math.sin(t) * scale, z: 0 };
      p = rotX(p, rx);
      p = rotZ(p, rz);
      pts.push(p);
    }
    return pts;
  }

  const NODES = [
    [0.25, 0.42], [0.9, -0.28], [-0.6, 0.68], [1.25, 0.12],
    [-1.45, -0.48], [2.15, 0.58], [-2.05, 0.18], [0.52, -0.72],
    [2.85, -0.14], [-0.32, 0.82], [1.72, -0.52], [-2.55, -0.22],
    [0.1, -0.15], [3.4, 0.35], [-1.1, 0.05]
  ];

  function projectRing(world, cx, cy, R, precess) {
    return world.map(function (p) {
      let q = rotZ(p, precess);
      q = rotX(q, 0.06);
      return { x: cx + q.x * R, y: cy + q.y * R, z: q.z };
    });
  }

  function draw() {
    resize();
    const w = cssW;
    const h = cssH;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const R = Math.min(w, h) * 0.318;

    ctx.clearRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 1.6);
    glow.addColorStop(0, "rgba(36, 110, 130, 0.13)");
    glow.addColorStop(0.5, "rgba(24, 80, 100, 0.07)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const fill = ctx.createRadialGradient(cx - R * 0.18, cy - R * 0.22, R * 0.08, cx, cy, R);
    fill.addColorStop(0, "rgba(28, 70, 90, 0.32)");
    fill.addColorStop(0.65, "rgba(10, 26, 42, 0.2)");
    fill.addColorStop(1, "rgba(6, 12, 24, 0.04)");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();

    const yaw = rotY;

    for (let i = 0; i < MERIDIANS; i++) {
      const lam = (i / MERIDIANS) * Math.PI * 2;
      const pts = meridian(lam, 64).map(function (p) { return project(p, cx, cy, R, yaw); });
      strokeDepth(pts, CYAN, 1.05, true, null);
    }

    for (let i = 1; i < PARALLELS; i++) {
      const phi = -Math.PI / 2 + (i / PARALLELS) * Math.PI;
      const pts = parallel(phi, 80).map(function (p) { return project(p, cx, cy, R, yaw); });
      strokeDepth(pts, CYAN, 0.92, false, null);
    }

    const equator = parallel(0, 96).map(function (p) { return project(p, cx, cy, R, yaw); });
    strokeDepth(equator, { r: 110, g: 235, b: 235 }, 1.25, true, null);

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.shadowColor = "rgba(60, 210, 220, 0.55)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "rgba(100, 225, 228, 0.8)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.shadowBlur = 0;

    for (let i = 0; i < NODES.length; i++) {
      const lam = NODES[i][0];
      const phi = NODES[i][1];
      const c = Math.cos(phi);
      const p = project({ x: c * Math.cos(lam), y: Math.sin(phi), z: c * Math.sin(lam) }, cx, cy, R, yaw);
      if (p.z < 0) continue;
      const t = (p.z + 1) * 0.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5 + t * 1.15, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(190, 250, 255," + (0.35 + t * 0.65) + ")";
      ctx.fill();
    }

    const pre = ringPhase * 0.35;
    const rings = [
      ring(1.30, 1.12, 0.38, 140),
      ring(1.46, 0.52, -0.72, 140),
      ring(1.20, 1.95, 1.15, 120)
    ];

    strokeDepth(projectRing(rings[0], cx, cy, R, pre), ORANGE, 1.2, true, null);
    strokeDepth(projectRing(rings[1], cx, cy, R, -pre * 0.6), ORANGE, 0.95, true, [5, 6]);

    const partial = arc(1.20, 1.95, 1.15, 0.4, 2.6, 60);
    strokeDepth(projectRing(partial, cx, cy, R, pre * 0.4), ORANGE, 0.85, true, [2.5, 5]);

    canvas.dataset.ready = "1";

    if (!reduceMotion) {
      rotY += 0.00215;
      ringPhase += 0.00105;
      raf = requestAnimationFrame(draw);
    }
  }

  resize();
  if (reduceMotion) {
    draw();
  } else {
    raf = requestAnimationFrame(draw);
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(function () {
      if (reduceMotion) {
        draw();
      }
    });
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", function () {
      if (reduceMotion) draw();
    });
  }
})();
