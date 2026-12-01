(() => {
  const width = 360;
  const height = 202;
  const font = 'Inter, system-ui, sans-serif';
  const mono = '"JetBrains Mono", ui-monospace, monospace';
  const ink = '#f1edf9';
  const muted = '#a9aec2';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pixel = 1; // device pixels per logical pixel, for shadow blur

  /* ---------------- math ---------------- */

  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const span = (value, start, end) => clamp((value - start) / (end - start));
  const mix = (from, to, t) => from + (to - from) * t;
  const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
  const easeInOut = (t) => { t = clamp(t); return t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
  const easeBack = (t) => { t = clamp(t); const c = 1.5; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

  function catmull(points, u) {
    const n = points.length - 1;
    const f = clamp(u) * n;
    const i = Math.min(n - 1, Math.floor(f));
    const t = f - i;
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n, i + 2)];
    return p1.map((_, k) => .5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t
      + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
      + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3));
  }

  /* ---------------- colour ---------------- */

  function rgb(hex) {
    const value = parseInt(hex.slice(1, 7), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }

  function shade(hex, amount) {
    const target = amount > 0 ? 255 : 0;
    const [r, g, b] = rgb(hex).map((v) => Math.round(mix(v, target, Math.abs(amount))));
    return `rgb(${r},${g},${b})`;
  }

  function alpha(hex, a) {
    const [r, g, b] = rgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  /* ---------------- isometric kit ---------------- */

  function iso(ox, oy, k) {
    const project = (x, y, z = 0) => [ox + (x - y) * k * .866, oy + (x + y) * k * .5 - z * k];
    project.k = k;
    return project;
  }

  function poly(ctx, points, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function path(ctx, points, stroke, lineWidth = 1, dash) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.setLineDash(dash || []);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function glow(ctx, color, blur, draw) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * pixel;
    draw();
    ctx.restore();
  }

  function contactShadow(ctx, P, x, y, w, d, z = 0, strength = .42) {
    const spread = .18;
    ctx.save();
    ctx.shadowColor = `rgba(4,5,10,${strength})`;
    ctx.shadowBlur = 7 * pixel;
    poly(ctx, [P(x - spread, y + spread, z), P(x + w + spread * .5, y + spread, z),
      P(x + w + spread * .5, y + d + spread * 2, z), P(x - spread, y + d + spread * 2, z)],
    `rgba(4,5,10,${strength * .7})`);
    ctx.restore();
  }

  function box(ctx, P, x, y, z, w, d, h, color, options = {}) {
    const { edge = 'rgba(255,255,255,.16)', wire, top = .2, right = -.26, noShadow } = options;
    if (!noShadow && z < .05) contactShadow(ctx, P, x, y, w, d, z);
    const T = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const L = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const R = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    if (wire) {
      poly(ctx, L, alpha(wire, .06), alpha(wire, .7), .9);
      poly(ctx, R, alpha(wire, .04), alpha(wire, .7), .9);
      poly(ctx, T, alpha(wire, .1), alpha(wire, .9), .9);
      return;
    }
    poly(ctx, L, shade(color, -.02));
    poly(ctx, R, shade(color, right));
    poly(ctx, T, shade(color, top));
    path(ctx, [T[3], T[0], T[1]], 'rgba(255,255,255,.07)', .8);
    path(ctx, [T[3], T[2], T[1]], edge, .9);
    path(ctx, [T[2], L[1]], 'rgba(255,255,255,.08)', .8);
  }

  function cylinder(ctx, P, cx, cy, z, r, h, color, { cup = false, noShadow } = {}) {
    const k = P.k;
    const rx = r * k * 1.2247;
    const ry = r * k * .7071;
    const [bx, by] = P(cx, cy, z);
    const [tx, ty] = P(cx, cy, z + h);
    if (!noShadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(4,5,10,.5)';
      ctx.shadowBlur = 6 * pixel;
      ctx.beginPath();
      ctx.ellipse(bx + 1, by + 1.5, rx * 1.05, ry * 1.05, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4,5,10,.35)';
      ctx.fill();
      ctx.restore();
    }
    const side = ctx.createLinearGradient(bx - rx, 0, bx + rx, 0);
    side.addColorStop(0, shade(color, .12));
    side.addColorStop(.55, shade(color, -.08));
    side.addColorStop(1, shade(color, -.34));
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(tx - rx, ty);
    ctx.ellipse(tx, ty, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fillStyle = side;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(color, .22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = .8;
    ctx.stroke();
    if (cup) {
      ctx.beginPath();
      ctx.ellipse(tx, ty + ry * .12, rx * .8, ry * .75, 0, 0, Math.PI * 2);
      ctx.fillStyle = shade(color, -.3);
      ctx.fill();
    }
  }

  function sphere(ctx, P, x, y, z, r, color, { noShadow } = {}) {
    const k = P.k;
    const [sx, sy] = P(x, y, z + r);
    if (!noShadow) {
      const [fx, fy] = P(x, y, z);
      ctx.save();
      ctx.shadowColor = 'rgba(4,5,10,.5)';
      ctx.shadowBlur = 5 * pixel;
      ctx.beginPath();
      ctx.ellipse(fx + 1, fy + 1, r * k, r * k * .55, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4,5,10,.32)';
      ctx.fill();
      ctx.restore();
    }
    const fill = ctx.createRadialGradient(sx - r * k * .38, sy - r * k * .42, r * k * .1, sx, sy, r * k * 1.05);
    fill.addColorStop(0, shade(color, .45));
    fill.addColorStop(.55, color);
    fill.addColorStop(1, shade(color, -.42));
    ctx.beginPath();
    ctx.arc(sx, sy, r * k, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function floor(ctx, P, x0, y0, x1, y1, { tint = '#1c1e2b', grid = 'rgba(190,176,236,.09)', step = 1, fade = true } = {}) {
    const corners = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
    const [cx, cy] = P((x0 + x1) / 2, (y0 + y1) / 2);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(20, Math.hypot(corners[1][0] - cx, corners[2][1] - cy)));
    g.addColorStop(0, shade(tint, .06));
    g.addColorStop(1, fade ? alpha(tint, .25) : tint);
    poly(ctx, corners, g);
    ctx.save();
    poly(ctx, corners);
    ctx.clip();
    for (let x = x0; x <= x1 + 1e-6; x += step) path(ctx, [P(x, y0), P(x, y1)], grid, .6);
    for (let y = y0; y <= y1 + 1e-6; y += step) path(ctx, [P(x0, y), P(x1, y)], grid, .6);
    ctx.restore();
  }

  function text(ctx, value, x, y, { color = muted, size = 10, weight = 600, align = 'left', family = font } = {}) {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  }

  // Small pill label with a leader line to an anchor point.
  function tag(ctx, value, x, y, accent, { anchor, opacity = 1, align = 'left' } = {}) {
    if (opacity <= .01) return;
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.font = `600 9px ${font}`;
    const w = ctx.measureText(value).width + 17;
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if (anchor) {
      const ax = anchor[0] < left ? left : anchor[0] > left + w ? left + w : anchor[0];
      const ay = anchor[1] < y ? y - 7.5 : y + 7.5;
      path(ctx, [[ax, Math.abs(anchor[0] - ax) > 1 ? y : ay], anchor], alpha(accent, .55), .8);
      ctx.beginPath();
      ctx.arc(anchor[0], anchor[1], 1.8, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(left, y - 7.5, w, 15, 7.5);
    ctx.fillStyle = 'rgba(15,15,24,.9)';
    ctx.fill();
    ctx.strokeStyle = alpha(accent, .45);
    ctx.lineWidth = .8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(left + 7, y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    text(ctx, value, left + 12, y + .3, { color: ink, size: 9 });
    ctx.restore();
  }

  function header(ctx, title, stage, count, accent) {
    text(ctx, `0${stage + 1}`, 14, 17, { color: accent, size: 9, weight: 700, family: mono });
    text(ctx, title, 31, 17, { color: ink, size: 11.5, weight: 650 });
    text(ctx, `/ 0${count}`, 346, 17, { color: '#6f7389', size: 9, weight: 600, align: 'right', family: mono });
  }

  // Segmented progress bar synced with the tabs.
  function progressBar(ctx, stage, count, progress, accent) {
    const gap = 4;
    const x0 = 14;
    const total = width - 28;
    const segment = (total - gap * (count - 1)) / count;
    for (let i = 0; i < count; i++) {
      const x = x0 + i * (segment + gap);
      const fill = i < stage ? 1 : i === stage ? progress : 0;
      ctx.beginPath();
      ctx.roundRect(x, 193, segment, 2, 1);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.fill();
      if (fill > 0) {
        glow(ctx, accent, 6, () => {
          ctx.beginPath();
          ctx.roundRect(x, 193, Math.max(2, segment * fill), 2, 1);
          ctx.fillStyle = i === stage ? accent : alpha(accent, .55);
          ctx.fill();
        });
      }
    }
  }

  function backdrop(ctx, accent) {
    ctx.fillStyle = '#12131c';
    ctx.fillRect(0, 0, width, height);
    const g = ctx.createRadialGradient(180, 112, 10, 180, 112, 230);
    g.addColorStop(0, alpha(accent, .13));
    g.addColorStop(.55, 'rgba(20,21,32,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  /* ---------------- robot arm ---------------- */

  function solveArm(shoulder, target, l1, l2) {
    const dx = target[0] - shoulder[0];
    const dy = target[1] - shoulder[1];
    const dz = target[2] - shoulder[2];
    const r = Math.hypot(dx, dy);
    const d = Math.min(l1 + l2 - .01, Math.hypot(r, dz));
    const yaw = Math.atan2(dy, dx);
    const a = Math.atan2(dz, r) + Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    return [shoulder[0] + Math.cos(yaw) * Math.cos(a) * l1, shoulder[1] + Math.sin(yaw) * Math.cos(a) * l1, shoulder[2] + Math.sin(a) * l1];
  }

  function link(ctx, a, b, w, base = '#b9bdcc') {
    path(ctx, [a, b], '#141622', w + 3);
    const g = ctx.createLinearGradient(a[0], a[1] - w, a[0], a[1] + w);
    g.addColorStop(0, shade(base, .25));
    g.addColorStop(1, shade(base, -.3));
    path(ctx, [a, b], g, w);
    path(ctx, [[a[0] - w * .18, a[1] - w * .25], [b[0] - w * .18, b[1] - w * .25]], 'rgba(255,255,255,.35)', .9);
  }

  function joint(ctx, [x, y], r, accent) {
    ctx.beginPath();
    ctx.arc(x, y, r + 1.2, 0, Math.PI * 2);
    ctx.fillStyle = '#141622';
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * .4, y - r * .4, .5, x, y, r);
    g.addColorStop(0, '#e6e8f0');
    g.addColorStop(1, '#6d7187');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    if (accent) {
      ctx.beginPath();
      ctx.arc(x, y, r * .42, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    }
  }

  function drawArm(ctx, P, base, wrist, { grip = 0, accent = '#c8b0ef', opacity = 1, color, l1 = 3.2, l2 = 3.0 } = {}) {
    ctx.save();
    ctx.globalAlpha *= opacity;
    const shoulder = [base[0], base[1], base[2] + 1.3];
    const elbow = solveArm(shoulder, wrist, l1, l2);
    cylinder(ctx, P, base[0], base[1], base[2], .75, .5, '#5c6076', { noShadow: base[2] > .05 });
    cylinder(ctx, P, base[0], base[1], base[2] + .5, .42, .8, '#8b8fa4', { noShadow: true });
    const S = P(...shoulder);
    const E = P(...elbow);
    const W = P(...wrist);
    const scale = P.k / 9.2;
    link(ctx, S, E, 6.2 * scale, color);
    link(ctx, E, W, 4.8 * scale, color);
    joint(ctx, S, 4.2 * scale, accent);
    joint(ctx, E, 3.6 * scale, accent);
    // gripper fingers hang down from the wrist
    const open = mix(.42, .2, grip);
    const yaw = Math.atan2(wrist[1] - base[1], wrist[0] - base[0]) + Math.PI / 2;
    const side = [Math.cos(yaw) * open, Math.sin(yaw) * open];
    for (const s of [-1, 1]) {
      const top = P(wrist[0] + side[0] * s, wrist[1] + side[1] * s, wrist[2] - .25);
      const tip = P(wrist[0] + side[0] * s * .8, wrist[1] + side[1] * s * .8, wrist[2] - .95);
      path(ctx, [top, tip], '#141622', 3.6 * scale);
      path(ctx, [top, tip], '#c9ccd8', 2 * scale);
    }
    joint(ctx, W, 2.8 * scale, accent);
    ctx.restore();
  }

  /* ================= CONTROL ================= */

  const controlAccent = '#c8b0ef';
  const pathColor = '#9be3da';
  const controlTitles = ['Action map', 'Robot geometry', 'Arms + objects', 'Full white-box scene'];
  const cubeHome = [10.0, 6.6];
  const trayAt = [5.0, 3.4];
  const tableTop = 3.2;
  const wristPath = [[5.6, 8.0, 7.6], [8.6, 7.6, 6.6], [10.0, 6.6, 5.1], [10.0, 6.6, 4.62], [8.6, 5.0, 6.6], [6.3, 4.35, 5.7], [6.3, 4.35, 5.02]];
  const graspAt = .5;
  const releaseAt = .97;
  const armBase = [3.6, 9.8, tableTop];

  function controlScene(ctx, stage, t) {
    const show = (layer) => (stage > layer ? 1 : stage === layer ? easeBack(span(t, 0, .26)) : 0);
    // the camera pulls back as the room appears
    const pull = stage === 3 ? easeInOut(span(t, 0, .4)) : 0;
    const k = mix(13.5, 10, pull);
    const cx = 178;
    const cy = mix(118, 104, pull);
    const P = iso(cx - .7 * .866 * k, cy - 3.85 * k, k);
    const flash = (layer) => (stage === layer ? 1 - span(t, .2, .62) : 0);
    const motion = easeInOut(span(t, .24, .96));

    floor(ctx, P, 0, 0, 14, 14, { tint: stage === 3 ? '#252736' : '#1b1d2a' });

    // Room shell
    const room = show(3);
    if (room > 0) {
      ctx.save();
      ctx.globalAlpha = span(room, 0, .5);
      const lift = (1 - room) * 2.4;
      box(ctx, P, -.5, 0, lift, .5, 14, 4.4, '#4d5166', { noShadow: true });
      box(ctx, P, 0, -.5, lift, 14, .5, 4.4, '#5a5e74', { noShadow: true });
      poly(ctx, [P(8, 0, 1.8 + lift), P(12.5, 0, 1.8 + lift), P(12.5, 0, 3.9 + lift), P(8, 0, 3.9 + lift)], '#2f3346', 'rgba(255,255,255,.2)', .8);
      path(ctx, [P(10.25, 0, 1.8 + lift), P(10.25, 0, 3.9 + lift)], 'rgba(255,255,255,.18)', .8);
      poly(ctx, [P(0, 9.5, 2.4 + lift), P(0, 13.1, 2.4 + lift), P(.8, 13.1, 2.4 + lift), P(.8, 9.5, 2.4 + lift)], '#7a7e95', 'rgba(255,255,255,.12)', .7);
      box(ctx, P, 0, 10.2, 2.4 + lift, .7, .8, .8, '#8a8ea4', { noShadow: true });
      if (flash(3) > 0) glow(ctx, controlAccent, 10, () => path(ctx, [P(0, 14, 4.4), P(0, 0, 4.4), P(14, 0, 4.4)], alpha(controlAccent, flash(3)), 1.4));
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = span(room, 0, .5);
      for (const [lx, ly] of [[3.2, 2.6], [11.2, 2.6], [3.2, 10.6], [11.2, 10.6]]) box(ctx, P, lx, ly, lift, .45, .45, tableTop - .35, '#5d6178');
      box(ctx, P, 3, 2.4, tableTop - .35 + lift, 8.8, 8.6, .35, '#7b7f96', { noShadow: true });
      ctx.restore();
    }

    // Dashed workspace plane while there is no table
    if (room < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - span(room, 0, .4);
      const plane = [P(3, 2.4, tableTop), P(11.8, 2.4, tableTop), P(11.8, 11, tableTop), P(3, 11, tableTop)];
      poly(ctx, plane, alpha(controlAccent, .045));
      path(ctx, [...plane, plane[0]], alpha(controlAccent, .3), .8, [3, 4]);
      ctx.restore();
    }

    const wrist = catmull(wristPath, motion);
    const grip = span(motion, graspAt - .06, graspAt) * (1 - span(motion, releaseAt - .03, releaseAt));
    const carried = motion >= graspAt && motion < releaseAt;
    const placed = motion >= releaseAt;

    // Objects
    const objects = show(2);
    if (objects > 0) {
      ctx.save();
      ctx.globalAlpha = span(objects, 0, .5);
      const lift = (1 - objects) * 2.2;
      if (room < .5) contactShadow(ctx, P, trayAt[0], trayAt[1], 2.6, 1.9, tableTop, .3);
      box(ctx, P, trayAt[0], trayAt[1], tableTop + lift, 2.6, 1.9, .2, '#8d91a6', { noShadow: true });
      box(ctx, P, trayAt[0], trayAt[1], tableTop + .2 + lift, 2.6, .16, .24, '#a0a4b8', { noShadow: true });
      box(ctx, P, trayAt[0], trayAt[1], tableTop + .2 + lift, .16, 1.9, .24, '#a0a4b8', { noShadow: true });
      if (!carried && !placed) {
        contactShadow(ctx, P, cubeHome[0] - .45, cubeHome[1] - .45, .9, .9, tableTop, .35);
        box(ctx, P, cubeHome[0] - .45, cubeHome[1] - .45, tableTop + lift, .9, .9, .9, '#e8b796', { noShadow: true });
      }
      if (flash(2) > 0) {
        glow(ctx, controlAccent, 10, () => {
          path(ctx, [P(trayAt[0], trayAt[1] + 1.9, tableTop + .44), P(trayAt[0], trayAt[1], tableTop + .44), P(trayAt[0] + 2.6, trayAt[1], tableTop + .44)], alpha(controlAccent, flash(2)), 1.3);
        });
      }
      ctx.restore();
    }

    // Path: full dashed, travelled part glowing
    const samples = 56;
    const full = Array.from({ length: samples + 1 }, (_, i) => P(...catmull(wristPath, i / samples)));
    const travelled = full.slice(0, Math.max(2, Math.round(motion * samples) + 1));
    const strength = stage === 0 ? 1 : .5;
    path(ctx, full, alpha(pathColor, .32 * strength), 1.1, [2.5, 3.5]);
    glow(ctx, pathColor, 8, () => path(ctx, travelled, alpha(pathColor, .95 * strength), 1.6));
    if (stage === 0) {
      for (const u of [0, .2, .4, .6, .8, 1]) {
        const p = catmull(wristPath, u);
        path(ctx, [P(...p), P(p[0], p[1], tableTop)], alpha(pathColor, .18), .7, [1.5, 2.5]);
        const [gx, gy] = P(p[0], p[1], tableTop);
        ctx.beginPath();
        ctx.ellipse(gx, gy, 2.4, 1.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = alpha(pathColor, .3);
        ctx.fill();
      }
    }

    // Arm
    const armIn = show(1);
    if (armIn > 0) {
      const lift = (1 - armIn) * 2;
      if (room < .5) contactShadow(ctx, P, armBase[0] - .8, armBase[1] - .8, 1.6, 1.6, tableTop, .3);
      drawArm(ctx, P, [armBase[0], armBase[1], tableTop + lift], [wrist[0], wrist[1], wrist[2] + lift],
        { grip, accent: controlAccent, opacity: span(armIn, 0, .5), l1: 4.0, l2: 3.8 });
    }

    // Cube in hand or placed
    if (objects > 0 && (carried || placed)) {
      const c = carried ? [wrist[0] - .45, wrist[1] - .45, wrist[2] - 1.42] : [6.3 - .45, 4.35 - .45, tableTop + .2];
      box(ctx, P, c[0], c[1], c[2], .9, .9, .9, '#e8b796', { noShadow: true });
    }

    // End-effector marker on the action map
    if (stage === 0) {
      const [mx, my] = P(...wrist);
      const color = grip > .5 ? controlAccent : pathColor;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.strokeStyle = alpha(color, .45);
      ctx.lineWidth = 1;
      ctx.stroke();
      path(ctx, [[mx, my], [mx + 10, my + 5]], '#ff9a9a', 1.3);
      path(ctx, [[mx, my], [mx - 10, my + 5]], '#97f0ab', 1.3);
      path(ctx, [[mx, my], [mx, my - 11]], '#98bcff', 1.3);
      glow(ctx, color, 12, () => {
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      });
    }

    const labelIn = span(t, .3, .55);
    if (stage === 0) {
      tag(ctx, 'Gripper path', 16, 46, pathColor, { anchor: P(...catmull(wristPath, .08)), opacity: labelIn });
      tag(ctx, 'Grip', 344, 58, controlAccent, { anchor: P(...catmull(wristPath, graspAt)), opacity: span(motion, graspAt - .05, graspAt + .05), align: 'right' });
      tag(ctx, 'Release', 16, 160, controlAccent, { anchor: P(...catmull(wristPath, 1)), opacity: span(motion, .9, .99) });
    }
    if (stage === 1) tag(ctx, 'Arm meshes only', 16, 46, controlAccent, { anchor: P(armBase[0], armBase[1], tableTop + 2.2), opacity: labelIn });
    if (stage === 2) {
      tag(ctx, 'Tray', 16, 160, controlAccent, { anchor: P(trayAt[0] + .3, trayAt[1] + .3, tableTop + .44), opacity: labelIn });
      tag(ctx, 'Target', 344, 58, '#e8b796', { anchor: P(cubeHome[0] + .45, cubeHome[1] - .45, tableTop + .9), opacity: labelIn * (1 - span(motion, graspAt - .05, graspAt + .05)), align: 'right' });
    }
    if (stage === 3) {
      tag(ctx, 'Table', 344, 170, controlAccent, { anchor: P(11.8, 9, tableTop - .2), opacity: labelIn, align: 'right' });
      tag(ctx, 'Walls', 344, 50, controlAccent, { anchor: P(13.5, 0, 3.6), opacity: labelIn, align: 'right' });
    }
  }

  function drawControl(ctx, stage, progress) {
    backdrop(ctx, controlAccent);
    controlScene(ctx, stage, progress);
    header(ctx, controlTitles[stage], stage, 4, controlAccent);
    progressBar(ctx, stage, 4, progress, controlAccent);
  }

  /* ================= CONTINUITY ================= */

  const memoryAccent = '#a8e6dd';
  const landmark = [2.3, 2.5];
  const camPath = [[4.4, 6.4], [6.2, 5.6], [7.6, 5.1], [9.6, 5.3], [11.4, 6.2]];
  const fov = .48;
  const reach = 5.6;

  const headingTo = ([x, y], [tx, ty]) => Math.atan2(ty - y, tx - x);
  function wrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  const angleMix = (a, b, t) => a + wrap(b - a) * t;

  function cameraState(stage, t) {
    const start = camPath[0];
    const end = camPath.at(-1);
    const lookA = headingTo(start, landmark);
    const lookB = headingTo(end, [13.2, 2.4]);
    if (stage === 0) {
      return { pos: start, heading: angleMix(lookA + .6, lookA, easeInOut(span(t, .05, .55))), trail: 0 };
    }
    if (stage === 1) {
      const move = easeInOut(span(t, .12, .8));
      const pos = catmull(camPath, move);
      const travel = headingTo(pos, catmull(camPath, Math.min(1, move + .05)));
      let heading = angleMix(lookA, travel, easeInOut(span(t, 0, .22)));
      heading = angleMix(heading, lookB, easeInOut(span(t, .72, .96)));
      return { pos, heading, trail: move };
    }
    const move = easeInOut(span(t, .1, .72));
    const pos = catmull(camPath, 1 - move);
    const travel = headingTo(pos, catmull(camPath, Math.max(0, 1 - move - .05)));
    let heading = angleMix(lookB, travel, easeInOut(span(t, 0, .2)));
    heading = angleMix(heading, lookA, easeInOut(span(t, .62, .84)));
    return { pos, heading, trail: 1 - move, returning: true };
  }

  function inView({ pos, heading }, point) {
    const d = Math.hypot(point[0] - pos[0], point[1] - pos[1]);
    return d < reach && Math.abs(wrap(headingTo(pos, point) - heading)) < fov;
  }

  function plant(ctx, P, x, y, { ghost = false, lit = false } = {}) {
    if (ghost) {
      const [px, py] = P(x, y, 1.1);
      ctx.beginPath();
      ctx.ellipse(px, py, 1.1 * P.k, 1.25 * P.k, 0, 0, Math.PI * 2);
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = alpha(memoryAccent, .8);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = alpha(memoryAccent, .08);
      ctx.fill();
      return;
    }
    cylinder(ctx, P, x, y, 0, .62, .85, '#c98f6b');
    const leaf = lit ? '#86e0bd' : '#5fae8c';
    sphere(ctx, P, x - .25, y + .15, .75, .62, shade(leaf, -.1), { noShadow: true });
    sphere(ctx, P, x + .3, y - .2, .9, .55, leaf, { noShadow: true });
    sphere(ctx, P, x, y, 1.25, .58, shade(leaf, .12), { noShadow: true });
  }

  function drawMemory(ctx, stage, progress) {
    backdrop(ctx, memoryAccent);
    const t = progress;
    const P = iso(162, 48, 9.2);
    const cam = cameraState(stage, t);
    const seen = inView(cam, landmark);

    floor(ctx, P, 0, 0, 7.4, 10, { tint: '#20283a', grid: 'rgba(168,230,221,.08)', fade: false });
    floor(ctx, P, 7.8, 0, 16, 10, { tint: '#262335', grid: 'rgba(200,176,239,.07)', fade: false });
    box(ctx, P, -.35, 0, 0, .35, 10, 2.6, '#4b5066', { noShadow: true });
    box(ctx, P, 0, -.35, 0, 16, .35, 2.6, '#575b72', { noShadow: true });
    box(ctx, P, 7.4, 0, 0, .4, 3.8, 2.6, '#626780', { noShadow: true });
    text(ctx, 'ROOM A', ...P(2.2, 10.9), { color: alpha(memoryAccent, .75), size: 8, weight: 700, align: 'center' });
    text(ctx, 'ROOM B', ...P(15.4, 6.4), { color: 'rgba(200,176,239,.75)', size: 8, weight: 700 });

    // room B furniture
    box(ctx, P, 11.2, .6, 0, 4.2, 3.4, .8, '#7c7f98');
    box(ctx, P, 11.2, .6, .8, 1.1, 3.4, .35, '#a2a6bb', { noShadow: true });
    box(ctx, P, 8.4, .4, 0, 1.2, 1.0, 2.0, '#6a6e87');
    box(ctx, P, 13.6, 7.2, 0, 2.0, 1.8, 1.1, '#6f738c');

    if (stage > 0) {
      const n = 40;
      const pts = Array.from({ length: n + 1 }, (_, i) => P(...catmull(camPath, i / n)));
      path(ctx, pts, 'rgba(200,176,239,.28)', 1, [2, 3]);
      const lit = cam.returning ? pts.slice(Math.round(cam.trail * n)) : pts.slice(0, Math.max(2, Math.round(cam.trail * n) + 1));
      glow(ctx, memoryAccent, 8, () => path(ctx, lit, alpha(memoryAccent, .85), 1.4));
    }

    // frustum on the floor
    const [cx, cy] = cam.pos;
    ctx.save();
    ctx.globalAlpha = stage === 0 ? easeOut(span(t, 0, .25)) : 1;
    const [fx, fy] = P(cx, cy, .02);
    const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, reach * P.k * 1.1);
    g.addColorStop(0, alpha(memoryAccent, .45));
    g.addColorStop(1, alpha(memoryAccent, 0));
    const fan = [[fx, fy]];
    for (let i = 0; i <= 14; i++) {
      const a = cam.heading - fov + (2 * fov * i) / 14;
      fan.push(P(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, .02));
    }
    poly(ctx, fan, g);
    path(ctx, [fan[1], fan[0], fan.at(-1)], alpha(memoryAccent, .6), .9);
    ctx.restore();

    // landmark: lit when in view, a dashed memory ghost when out of view
    const firstSeen = stage > 0 || t > .35;
    plant(ctx, P, ...landmark, { ghost: !seen && firstSeen, lit: seen && firstSeen });
    const pulse = stage === 0 ? span(t, .42, 1) : stage === 2 ? span(t, .76, 1) : 0;
    if (seen && pulse > 0 && pulse < 1) {
      const [px, py] = P(...landmark);
      ctx.beginPath();
      ctx.ellipse(px, py, 10 + 22 * pulse, 6 + 12 * pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = alpha(memoryAccent, 1 - pulse);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // room A sofa (front)
    box(ctx, P, 1.0, 7.8, 0, 3.4, 1.5, .8, '#5f7183');
    box(ctx, P, 1.0, 8.9, .8, 3.4, .4, .7, '#6b7d90', { noShadow: true });

    // camera on a pole
    const [bx, by] = P(cx, cy, 0);
    const [hx, hy] = P(cx, cy, 1.7);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 5 * pixel;
    ctx.beginPath();
    ctx.ellipse(bx, by, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fill();
    ctx.restore();
    path(ctx, [[bx, by], [hx, hy]], '#8d91a8', 1.4);
    const [lx, ly] = P(cx + Math.cos(cam.heading), cy + Math.sin(cam.heading), 1.7);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(Math.atan2(ly - hy, lx - hx));
    ctx.beginPath();
    ctx.roundRect(-6, -4, 11, 8, 2.5);
    const body = ctx.createLinearGradient(0, -4, 0, 4);
    body.addColorStop(0, '#e9ecf4');
    body.addColorStop(1, '#7c8198');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = '#141622';
    ctx.lineWidth = 1;
    ctx.stroke();
    glow(ctx, memoryAccent, 8, () => {
      ctx.beginPath();
      ctx.arc(6.5, 0, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = memoryAccent;
      ctx.fill();
    });
    ctx.restore();

    // memory card
    const stored = stage > 0 || t > .42;
    const match = stage === 2 && t > .8;
    const cardX = 266;
    const cardY = 30;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, 80, 46, 8);
    ctx.fillStyle = 'rgba(15,16,25,.92)';
    if (match) { ctx.shadowColor = memoryAccent; ctx.shadowBlur = 12 * pixel; }
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, 80, 46, 8);
    ctx.setLineDash(stored ? [] : [2, 3]);
    ctx.strokeStyle = match ? memoryAccent : alpha(memoryAccent, stored ? .45 : .3);
    ctx.lineWidth = match ? 1.3 : .9;
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'MEMORY', cardX + 8, cardY + 10, { color: alpha(memoryAccent, .8), size: 7.5, weight: 700 });
    if (stored) {
      const s = stage === 0 ? easeBack(span(t, .42, .62)) : 1;
      ctx.save();
      ctx.globalAlpha = clamp(s);
      plant(ctx, iso(cardX + 16, cardY + 33, Math.max(.1, 5.6 * s)), 0, 0);
      ctx.restore();
      text(ctx, match ? 'Match ✓' : 'Landmark', cardX + 31, cardY + 30, { color: match ? memoryAccent : ink, size: 9, weight: 650 });
    } else {
      text(ctx, 'empty', cardX + 31, cardY + 30, { color: '#6f7389', size: 9 });
    }

    const tip = P(landmark[0] - .6, landmark[1] + .5, 1.6);
    if (stage === 0) tag(ctx, 'Landmark', 14, 52, memoryAccent, { anchor: tip, opacity: span(t, .45, .65) });
    if (stage === 1) tag(ctx, 'Out of view, still remembered', 14, 52, memoryAccent, { anchor: tip, opacity: span(t, .35, .55) });
    if (stage === 2) tag(ctx, 'Same landmark on return', 14, 52, memoryAccent, { anchor: tip, opacity: span(t, .8, .95) });

    header(ctx, ['First look', 'Turn away', 'Return to the landmark'][stage], stage, 3, memoryAccent);
    progressBar(ctx, stage, 3, progress, memoryAccent);
  }

  /* ================= ROBOTS ================= */

  const robotAccent = '#e9b9cf';
  const greyPalette = {
    floor: '#262836', wallA: '#555a71', wallB: '#62677f', table: '#888ca2', leg: '#62667d',
    bowl: '#9ca0b5', fruit: '#a6aabe', basket: '#8e92a8', robot: '#a4a8bc', robotDark: '#5e6278', window: '#3a3e52', rug: null,
  };
  const colorPalette = {
    floor: '#3a2f2d', wallA: '#b9a993', wallB: '#cfc1aa', table: '#b88457', leg: '#7a5639',
    bowl: '#7cc4b2', fruit: '#e0574a', basket: '#c99a58', robot: '#e7e8ef', robotDark: '#3b4058', window: '#8ec3ea', rug: '#6f5a8f',
  };

  // parts: { room, table, robot, objects } each 0..1 build-in amount
  function robotScene(ctx, P, palette, parts, wire) {
    const lift = (v) => (1 - easeBack(v)) * 2.2;
    const fade = (v) => span(v, 0, .45);
    const edge = wire ? robotAccent : null;

    if (parts.room > 0) {
      ctx.save();
      ctx.globalAlpha *= fade(parts.room);
      floor(ctx, P, 0, 0, 12, 10, { tint: palette.floor, grid: wire ? 'rgba(233,185,207,.14)' : 'rgba(255,255,255,.05)', fade: false });
      if (palette.rug) poly(ctx, [P(1.2, 4.8), P(5, 4.8), P(5, 9.4), P(1.2, 9.4)], alpha(palette.rug, .5));
      const l = lift(parts.room);
      box(ctx, P, -.4, 0, l, .4, 10, 4.2, palette.wallA, { noShadow: true, wire: edge });
      box(ctx, P, 0, -.4, l, 12, .4, 4.2, palette.wallB, { noShadow: true, wire: edge });
      poly(ctx, [P(6.4, 0, 1.6 + l), P(10.2, 0, 1.6 + l), P(10.2, 0, 3.6 + l), P(6.4, 0, 3.6 + l)], wire ? null : palette.window, wire ? alpha(robotAccent, .6) : 'rgba(255,255,255,.3)', .8);
      ctx.restore();
    }
    if (parts.table > 0) {
      ctx.save();
      ctx.globalAlpha *= fade(parts.table);
      const l = lift(parts.table);
      for (const [x, y] of [[5.2, 2.2], [10.1, 2.2], [5.2, 5.7], [10.1, 5.7]]) box(ctx, P, x, y, l, .32, .32, 2.5, palette.leg, { wire: edge });
      box(ctx, P, 5, 2, 2.5 + l, 5.6, 4.1, .32, palette.table, { noShadow: true, wire: edge });
      ctx.restore();
    }
    if (parts.objects > 0) {
      ctx.save();
      ctx.globalAlpha *= fade(parts.objects);
      const l = lift(parts.objects);
      if (wire) {
        box(ctx, P, 6.0, 2.8, 2.82 + l, 1.3, 1.3, .5, null, { wire: robotAccent });
        box(ctx, P, 8.9, 4.3, 2.82 + l, 1.3, 1.1, .6, null, { wire: robotAccent });
        box(ctx, P, 8.0, 2.9, 2.82 + l, .7, .7, .7, null, { wire: robotAccent });
      } else {
        cylinder(ctx, P, 6.65, 3.45, 2.82 + l, .68, .48, palette.bowl, { cup: true, noShadow: true });
        box(ctx, P, 8.9, 4.3, 2.82 + l, 1.3, 1.1, .6, palette.basket, { noShadow: true });
        sphere(ctx, P, 8.35, 3.25, 2.82 + l, .36, palette.fruit, { noShadow: true });
      }
      ctx.restore();
    }
    if (parts.robot > 0) {
      ctx.save();
      ctx.globalAlpha *= fade(parts.robot);
      const l = lift(parts.robot);
      const rx = 2.2;
      const ry = 6.4;
      box(ctx, P, rx, ry, .25 + l, 2.3, 2.1, .7, palette.robotDark, { wire: edge });
      if (!wire) {
        for (const [wx, wy] of [[rx + .4, ry + 2.1], [rx + 1.9, ry + 2.1]]) {
          const [cx, cy] = P(wx, wy, .32 + l);
          ctx.beginPath();
          ctx.ellipse(cx, cy, .35 * P.k, .4 * P.k, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#141622';
          ctx.fill();
        }
      }
      box(ctx, P, rx + .85, ry + .75, .95 + l, .6, .6, 2.9, palette.robot, { noShadow: true, wire: edge });
      box(ctx, P, rx + .55, ry + .45, 3.85 + l, 1.2, 1.2, .75, palette.robot, { noShadow: true, wire: edge });
      const [ex, ey] = P(rx + 1.75, ry + .9, 4.25 + l);
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(1.2, .24 * P.k), 0, Math.PI * 2);
      ctx.fillStyle = robotAccent;
      ctx.fill();
      if (!wire) drawArm(ctx, P, [rx + 1.15, ry + 1.05, 2.4 + l], [6.4, 4.2, 4.4 + l], { grip: .6, accent: robotAccent, color: palette.robot, l1: 3.4, l2: 3.0 });
      else path(ctx, [P(rx + 1.15, ry + 1.05, 3.7 + l), P(4.8, 6.4, 5.2 + l), P(6.4, 4.2, 4.4 + l)], alpha(robotAccent, .9), 1.4);
      ctx.restore();
    }
  }

  const codeLines = [['room', 'workcell'], ['table', 'wood_1.2m'], ['robot', 'mobile_dual'], ['objects', '[bowl, apple]']];
  const codeCounts = codeLines.map(([key, value]) => key.length + value.length + 2);
  const codeTotal = codeCounts.reduce((a, b) => a + b, 0);

  function drawCode(ctx, t, typed) {
    const x = 14;
    const y = 34;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 14 * pixel;
    ctx.beginPath();
    ctx.roundRect(x, y, 150, 112, 9);
    ctx.fillStyle = 'rgba(19,18,30,.96)';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(x, y, 150, 112, 9);
    ctx.strokeStyle = alpha(robotAccent, .3);
    ctx.lineWidth = .9;
    ctx.stroke();
    ['#ff7d7d', '#ffd27d', '#8ff0a4'].forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(x + 10 + i * 8, y + 10, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = alpha(c, .45);
      ctx.fill();
    });
    text(ctx, 'scene.yaml', x + 38, y + 10.5, { color: '#cdbfe6', size: 8.5 });
    path(ctx, [[x, y + 20], [x + 150, y + 20]], 'rgba(255,255,255,.07)', .8);
    let left = typed;
    let activeLine = -1;
    codeLines.forEach(([key, value], i) => {
      const ly = y + 36 + i * 19;
      text(ctx, String(i + 1), x + 10, ly, { color: '#4f5368', size: 8.5, family: mono, weight: 500 });
      const keyText = `${key}: `;
      const keyPart = keyText.slice(0, Math.max(0, left));
      const valuePart = value.slice(0, Math.max(0, left - keyText.length));
      ctx.font = `500 9px ${mono}`;
      const kw = ctx.measureText(keyPart).width;
      const vw = ctx.measureText(valuePart).width;
      text(ctx, keyPart, x + 22, ly, { color: '#c7a9ff', size: 9, family: mono, weight: 500 });
      text(ctx, valuePart, x + 22 + kw, ly, { color: ink, size: 9, family: mono, weight: 500 });
      const typing = left > 0 && left < codeCounts[i];
      const last = i === codeLines.length - 1 && left >= codeCounts[i];
      if (typing || (left <= 0 && activeLine < 0 && i === 0) || last) {
        if (typing || Math.floor(t * 9) % 2 === 0) {
          ctx.fillStyle = robotAccent;
          ctx.fillRect(x + 23 + kw + vw, ly - 5.5, 5, 11);
        }
      }
      if (typing) activeLine = i;
      left -= codeCounts[i];
    });
    return activeLine;
  }

  function sceneParts(typed) {
    let end = 0;
    const amounts = codeCounts.map((count) => {
      end += count;
      return clamp((typed - end + 3) / 10);
    });
    return { room: amounts[0], table: amounts[1], robot: amounts[2], objects: amounts[3] };
  }

  function drawRobots(ctx, stage, progress) {
    backdrop(ctx, robotAccent);
    const t = progress;

    if (stage === 0) {
      const typed = easeInOut(span(t, .05, .78)) * codeTotal;
      const P = iso(262, 64, 6.4);
      robotScene(ctx, P, greyPalette, sceneParts(typed), true);
      const active = drawCode(ctx, t, Math.round(typed));
      if (active > -1) {
        const ly = 34 + 36 + active * 19;
        glow(ctx, robotAccent, 6, () => path(ctx, [[166, ly], [198, ly]], alpha(robotAccent, .7), 1, [2, 3]));
      }
    }

    if (stage === 1 || stage === 2) {
      const P = iso(176, 58, 9.4);
      if (stage === 1) {
        const solid = easeInOut(span(t, .05, .55));
        // wireframe settles into solid grey geometry
        ctx.save();
        ctx.globalAlpha = 1 - solid;
        robotScene(ctx, P, greyPalette, { room: 1, table: 1, robot: 1, objects: 1 }, true);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = solid;
        robotScene(ctx, P, greyPalette, { room: 1, table: 1, robot: 1, objects: 1 });
        ctx.restore();
        const head = P(3.95, 7.3, 4.25);
        ctx.save();
        ctx.globalAlpha = span(t, .35, .6);
        poly(ctx, [head, P(5.4, 1.9, 2.84), P(10.4, 4.6, 2.84)], alpha(robotAccent, .13), alpha(robotAccent, .55), .8);
        ctx.restore();
        tag(ctx, 'Head camera', 16, 52, robotAccent, { anchor: head, opacity: span(t, .45, .65) });
        tag(ctx, 'Mobile robot', 16, 160, robotAccent, { anchor: P(2.8, 8.5, .9), opacity: span(t, .55, .75) });
        tag(ctx, 'Table + objects', 344, 160, robotAccent, { anchor: P(10.6, 6.1, 2.7), opacity: span(t, .65, .85), align: 'right' });
      } else {
        robotScene(ctx, P, greyPalette, { room: 1, table: 1, robot: 1, objects: 1 });
        const sweep = easeInOut(span(t, .06, .86));
        const sx = mix(-30, 420, sweep);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-60, 0);
        ctx.lineTo(sx + 40, 0);
        ctx.lineTo(sx - 40, height);
        ctx.lineTo(-60, height);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = '#16141a';
        ctx.fillRect(0, 0, width, height);
        const warm = ctx.createRadialGradient(190, 90, 10, 190, 90, 230);
        warm.addColorStop(0, 'rgba(255,214,170,.18)');
        warm.addColorStop(1, 'rgba(255,214,170,0)');
        ctx.fillStyle = warm;
        ctx.fillRect(0, 0, width, height);
        robotScene(ctx, P, colorPalette, { room: 1, table: 1, robot: 1, objects: 1 });
        ctx.restore();
        if (sweep > 0 && sweep < 1) {
          const band = ctx.createLinearGradient(sx - 50, 0, sx + 50, 0);
          band.addColorStop(0, 'rgba(255,230,240,0)');
          band.addColorStop(.5, 'rgba(255,230,240,.3)');
          band.addColorStop(1, 'rgba(255,230,240,0)');
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          poly(ctx, [[sx + 22, 0], [sx + 58, 0], [sx - 22, height], [sx - 58, height]], band);
          ctx.restore();
          glow(ctx, '#ffe3ee', 10, () => path(ctx, [[sx + 40, 0], [sx - 40, height]], 'rgba(255,236,244,.9)', 1.2));
        }
        tag(ctx, 'White-box', 344, 160, robotAccent, { opacity: 1 - span(sweep, .55, .75), align: 'right' });
        tag(ctx, 'MoraWorld render', 16, 160, '#ffd6aa', { opacity: span(sweep, .2, .4) });
      }
    }

    if (stage === 3) drawLoop(ctx, t);

    header(ctx, ['Coding agent writes the scene', 'White-box scene', 'White-box → render', 'World model in the loop'][stage], stage, 4, robotAccent);
    progressBar(ctx, stage, 4, progress, robotAccent);
  }

  function thumb(ctx, x, y, w, h, palette, background) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.clip();
    robotScene(ctx, iso(x + w * .47, y + 8, 3.3), palette, { room: 1, table: 1, robot: 1, objects: 1 });
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.strokeStyle = alpha(robotAccent, .4);
    ctx.lineWidth = .9;
    ctx.stroke();
  }

  function dotAt(ctx, points, u, color) {
    // walk a polyline at constant speed
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const target = lengths.at(-1) * u;
    const i = Math.max(1, lengths.findIndex((l) => l >= target));
    const f = (target - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]);
    const p = [mix(points[i - 1][0], points[i][0], f), mix(points[i - 1][1], points[i][1], f)];
    glow(ctx, color, 8, () => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  function arrowHead(ctx, [x, y], angle, color) {
    path(ctx, [[x - Math.cos(angle - .5) * 5, y - Math.sin(angle - .5) * 5], [x, y], [x - Math.cos(angle + .5) * 5, y - Math.sin(angle + .5) * 5]], color, 1.2);
  }

  function drawLoop(ctx, t) {
    const appear = (i) => easeOut(span(t, i * .09, i * .09 + .24));
    const nodes = [
      { x: 14, label: 'White-box + actions', palette: greyPalette, bg: '#1d1e2a' },
      { x: 254, label: 'Robot policy', palette: colorPalette, bg: '#241d20' },
    ];
    nodes.forEach((node, i) => {
      const a = appear(i * 2);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, (1 - a) * 6);
      thumb(ctx, node.x, 32, 92, 56, node.palette, node.bg);
      text(ctx, node.label, node.x + 46, 98, { color: ink, size: 9.5, weight: 650, align: 'center' });
      ctx.restore();
    });

    const core = appear(1);
    ctx.save();
    ctx.globalAlpha = core;
    ctx.translate(0, (1 - core) * 6);
    glow(ctx, robotAccent, 14, () => {
      ctx.beginPath();
      ctx.roundRect(122, 40, 116, 40, 12);
      const g = ctx.createLinearGradient(122, 40, 238, 80);
      g.addColorStop(0, '#46304f');
      g.addColorStop(1, '#2a2136');
      ctx.fillStyle = g;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.roundRect(122, 40, 116, 40, 12);
    ctx.strokeStyle = alpha(robotAccent, .85);
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, 'MoraWorld', 180, 55, { color: '#fff', size: 13, weight: 700, align: 'center', family: '"Space Grotesk", Inter, sans-serif' });
    text(ctx, 'photoreal rollouts', 180, 69, { color: '#e3cbe0', size: 8.5, align: 'center' });
    ctx.restore();

    const fwd1 = [[108, 60], [120, 60]];
    const fwd2 = [[240, 60], [252, 60]];
    const back = [[300, 106], [300, 120], [60, 120], [60, 106]];
    const flows = span(t, .28, .45);
    ctx.save();
    ctx.globalAlpha = flows;
    for (const seg of [fwd1, fwd2]) {
      path(ctx, seg, alpha(robotAccent, .85), 1.2);
      arrowHead(ctx, seg[1], 0, alpha(robotAccent, .85));
    }
    path(ctx, back, alpha(robotAccent, .55), 1, [3, 3]);
    arrowHead(ctx, back.at(-1), -Math.PI / 2, alpha(robotAccent, .7));
    text(ctx, 'policy actions drive the next rollout', 180, 129, { color: '#b9a8c4', size: 8, align: 'center' });
    if (flows > .3) {
      dotAt(ctx, back, (t * 2) % 1, robotAccent);
      dotAt(ctx, fwd1, (t * 3) % 1, '#ffe3ee');
      dotAt(ctx, fwd2, (t * 3 + .5) % 1, '#ffe3ee');
    }
    ctx.restore();

    const apps = [['Data synthesis', '#c7a9ff'], ['Policy evaluation', '#9be3da'], ['Real-robot trials', '#f2c3a2']];
    apps.forEach(([label, color], i) => {
      const a = easeOut(span(t, .48 + i * .12, .64 + i * .12));
      const x = 14 + i * 113;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, (1 - a) * 5);
      // branch from the loop
      path(ctx, [[x + 53, 136], [x + 53, 146]], alpha(color, .5), 1, [2, 2]);
      ctx.beginPath();
      ctx.roundRect(x, 148, 106, 24, 8);
      ctx.fillStyle = alpha(color, .12);
      ctx.fill();
      ctx.strokeStyle = alpha(color, .6);
      ctx.lineWidth = .9;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 11, 160, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      text(ctx, label, x + 19, 160.5, { color: ink, size: 9.5, weight: 650 });
      ctx.restore();
    });
  }

  /* ---------------- engine ---------------- */

  const diagrams = {
    control: { times: [2900, 2900, 3300, 3300], draw: drawControl },
    memory: { times: [2300, 3000, 3200], draw: drawMemory },
    robots: { times: [3400, 2300, 2700, 3800], draw: drawRobots },
  };

  document.querySelectorAll('[data-overview-diagram]').forEach((root) => {
    const { times, draw, finalStageHold = 1400 } = diagrams[root.dataset.overviewDiagram];
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const toolbar = root.parentElement.querySelector('.mw-overview-story-tools');
    const actions = toolbar.querySelectorAll('[data-story-stage]');
    const replay = toolbar.querySelector('[data-story-replay]');
    let visible = false;
    let play = !reducedMotion.matches;
    const lastStage = times.length - 1;
    let stage = lastStage;
    let elapsed = 0;
    let frame = 0;
    let previousTime;
    let lastProgress = 1;

    function paint(progress = 1) {
      lastProgress = progress;
      pixel = canvas.width / width;
      ctx.setTransform(pixel, 0, 0, canvas.height / height, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1;
      draw(ctx, stage, progress);
    }

    function select(index) {
      stage = index;
      for (const [buttonIndex, button] of actions.entries()) {
        button.setAttribute('aria-pressed', String(buttonIndex === stage));
      }
    }

    function cancel() {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = undefined;
    }

    function tick(timestamp) {
      if (previousTime !== undefined) elapsed += Math.min(64, timestamp - previousTime);
      previousTime = timestamp;
      const duration = times[stage] + (stage === lastStage ? finalStageHold : 0);
      if (elapsed >= duration) {
        elapsed -= duration;
        select((stage + 1) % times.length);
      }
      paint(clamp(elapsed / times[stage]));
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (play && visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
    }

    function reset() {
      cancel();
      elapsed = 0;
      select(0);
      play = !reducedMotion.matches;
      paint(play ? 0 : 1);
      start();
    }

    function resize() {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      paint(lastProgress);
    }

    let hasEntered = false;
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .34;
      if (!visible) {
        cancel();
        return;
      }
      if (!hasEntered) {
        hasEntered = true;
        if (play) reset();
      }
      start();
    }, { threshold: .34 }).observe(root);

    for (const [index, button] of actions.entries()) {
      button.addEventListener('click', () => {
        cancel();
        elapsed = 0;
        select(index);
        play = false;
        if (reducedMotion.matches) {
          paint(1);
          return;
        }
        // play the chosen step once, then hold on it
        let begin;
        const once = (timestamp) => {
          begin ??= timestamp;
          paint(clamp((timestamp - begin) / times[index]));
          frame = lastProgress < 1 && stage === index && !play ? requestAnimationFrame(once) : 0;
        };
        frame = requestAnimationFrame(once);
      });
    }
    replay.addEventListener('click', reset);
    reducedMotion.addEventListener('change', ({ matches }) => {
      if (!matches || !play) return;
      play = false;
      cancel();
      paint(1);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancel();
      else start();
    });

    select(stage);
    resize();
    new ResizeObserver(resize).observe(canvas);
    toolbar.hidden = false;
  });
})();
