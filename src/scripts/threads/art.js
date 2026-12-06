/*
 * Animated posters for the projects, and the placeholder portrait.
 * Each painter draws one frame: (ctx, width, height, time, pointer, colours).
 * pointer is { x, y, on } where `on` eases from 0 to 1 while hovering.
 */
  const TAU = Math.PI * 2;
  const INK = '#0C1245';
  const PAPER = '#EEF1FF';

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const blend = (a, b, t) => {
    const x = rgb(a), y = rgb(b);
    return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')';
  };
  const dot = (ctx, x, y, r, fill) => {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const pill = (ctx, x, y, w, h, fill) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  // Tidemark: a sun, five swells and a small boat riding one of them.
  function tide(ctx, w, h, t, p, c) {
    const sunX = w * 0.72 + (p.x - w / 2) * 0.06 * p.on;
    const sunY = h * 0.29 + Math.sin(t * 0.35) * h * 0.025;
    for (let r = 3; r >= 1; r--) {
      ctx.beginPath();
      ctx.arc(sunX, sunY, h * 0.13 + r * h * 0.052 + Math.sin(t * 1.2 - r) * 2, 0, TAU);
      ctx.strokeStyle = blend(c, PAPER, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    dot(ctx, sunX, sunY, h * 0.13, PAPER);

    const wave = (layer, x) => {
      const base = h * (0.5 + layer * 0.11);
      const near = Math.exp(-(((x - p.x) / (w * 0.12)) ** 2)) * p.on;
      return base +
        Math.sin(x * 0.011 * (1 + layer * 0.12) + t * (0.7 + layer * 0.16) + layer * 2) * h * (0.025 + layer * 0.004) +
        Math.sin(x * 0.027 - t * 1.1 + layer) * h * 0.009 -
        near * h * 0.075;
    };

    for (let layer = 0; layer < 5; layer++) {
      if (layer === 2) {
        const bx = w * 0.34 + Math.sin(t * 0.22) * w * 0.12;
        const by = wave(layer, bx);
        const tilt = Math.atan2(wave(layer, bx + 12) - wave(layer, bx - 12), 24);
        ctx.save();
        ctx.translate(bx, by - 2);
        ctx.rotate(tilt);
        const s = h / 360;
        ctx.scale(s, s);
        ctx.fillStyle = PAPER;
        ctx.beginPath(); ctx.moveTo(2, -86); ctx.lineTo(2, -18); ctx.lineTo(46, -18); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-5, -68); ctx.lineTo(-5, -18); ctx.lineTo(-36, -18); ctx.fill();
        ctx.fillStyle = INK;
        ctx.fillRect(-2, -88, 4, 76);
        ctx.beginPath(); ctx.moveTo(-46, -12); ctx.lineTo(54, -12); ctx.lineTo(36, 10); ctx.lineTo(-30, 10); ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, wave(layer, x));
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = blend(c, INK, 0.2 + layer * 0.2);
      ctx.fill();
    }
  }

  // Relay: jobs queue politely at a gate, then flow when it opens.
  function queue(ctx, w, h, t, p, c, state) {
    const lanes = 5;
    const gateX = w * 0.62;
    const jobW = w * 0.085, jobH = h * 0.082, gap = jobH * 0.28;
    if (!state.lanes) {
      state.lanes = Array.from({ length: lanes }, (_, l) => ({
        jobs: Array.from({ length: 5 }, (_, j) => ({ x: ((j * 0.23 + l * 0.13) % 1.1) * w, v: 0 })),
        phase: l * 1.35,
      }));
      state.t = t;
    }
    const dt = Math.min(0.05, Math.max(0, t - state.t));
    state.t = t;

    state.lanes.forEach((lane, l) => {
      const y = h * (0.17 + l * 0.165);
      const forced = p.on > 0.5 && Math.abs(p.y - y) < h * 0.082;
      const open = forced || Math.sin(t * 1.05 + lane.phase) > 0.15;
      pill(ctx, w * 0.05, y - 1.5, w * 0.9, 3, blend(c, INK, 0.28));

      lane.jobs.sort((a, b) => b.x - a.x);
      let ahead = Infinity;
      lane.jobs.forEach((job) => {
        let limit = ahead - jobW - gap;
        if (!open && job.x + jobW <= gateX + 1) limit = Math.min(limit, gateX - jobW - 6);
        const speed = w * (open ? 0.34 : 0.22);
        job.v += (speed - job.v) * Math.min(1, dt * 5);
        job.x += job.v * dt;
        if (job.x > limit) { job.x = limit; job.v = 0; }
        ahead = job.x;
      });
      lane.jobs.forEach((job) => {
        if (job.x > w) job.x = Math.min(-jobW * 2, ...lane.jobs.map((o) => o.x - jobW - gap));
        const done = job.x > gateX;
        pill(ctx, job.x, y - jobH / 2, jobW, jobH, done ? PAPER : INK);
        dot(ctx, job.x + jobH / 2, y, jobH * 0.17, done ? INK : PAPER);
      });

      const lift = open ? jobH * 0.95 : 0;
      pill(ctx, gateX - 3, y - jobH * 0.72 - lift, 7, jobH * 0.5, INK);
      pill(ctx, gateX - 3, y + jobH * 0.22 + lift, 7, jobH * 0.5, INK);
    });
  }

  // Blockyard: an isometric floor of bookable blocks that rise to meet you.
  function blocks(ctx, w, h, t, p, c) {
    const n = 8;
    const tw = Math.min(w / (n + 1.2), (h / (n + 1.2)) * 1.9);
    const th = tw * 0.54;
    const ox = w / 2, oy = h / 2 - ((n - 1) * th) / 2 + th * 0.55;
    for (let sum = 0; sum <= (n - 1) * 2; sum++) {
      for (let gx = Math.max(0, sum - n + 1); gx <= Math.min(n - 1, sum); gx++) {
        const gy = sum - gx;
        const x = ox + (gx - gy) * (tw / 2);
        const y = oy + (gx + gy) * (th / 2);
        const near = Math.exp(-(((x - p.x) ** 2 + (y - p.y) ** 2) / (tw * tw * 2.2))) * p.on;
        const wave = Math.max(0, Math.sin(t * 1.5 - Math.hypot(gx - 3.5, gy - 3.5) * 0.9));
        const z = 3 + wave ** 3 * th * 1.15 + near * th * 2;
        const booked = (gx * 7 + gy * 5) % 11 < 3;
        const top = booked ? INK : near > 0.35 ? PAPER : blend(c, PAPER, 0.35 + wave * 0.45);
        const face = (pts, fill) => {
          ctx.beginPath();
          pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        };
        const hw = tw * 0.45, hh = th * 0.45;
        face([[x - hw, y - z], [x, y + hh - z], [x, y + hh], [x - hw, y]], blend(c, INK, 0.38));
        face([[x + hw, y - z], [x, y + hh - z], [x, y + hh], [x + hw, y]], blend(c, INK, 0.62));
        face([[x, y - hh - z], [x + hw, y - z], [x, y + hh - z], [x - hw, y - z]], top);
      }
    }
  }

  // Fieldnote: a seed head laid out by the golden angle, slowly turning.
  function bloom(ctx, w, h, t, p, c) {
    const count = 420;
    const cx = w / 2, cy = h / 2;
    const scale = (Math.min(w, h) * 0.47) / Math.sqrt(count);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 8; i < count; i++) {
      const r = scale * Math.sqrt(i);
      const a = i * golden + t * 0.09;
      let x = cx + Math.cos(a) * r;
      let y = cy + Math.sin(a) * r;
      const dx = x - p.x, dy = y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = Math.max(0, 1 - d / (w * 0.2)) ** 2 * p.on * w * 0.07;
      x += (dx / d) * push;
      y += (dy / d) * push;
      const beat = Math.sin(i * 0.045 - t * 1.8);
      const size = scale * (0.22 + (i / count) * 0.55) * (1 + beat * 0.28);
      dot(ctx, x, y, size, i % 13 === 0 ? PAPER : blend(INK, c, Math.max(0, beat) * 0.35));
    }
    dot(ctx, cx, cy, scale * 2.4, PAPER);
  }

  // Placeholder portrait: a halftone bust lit from wherever the pointer is.
  function portrait(ctx, w, h, t, p) {
    const cell = w / 38;
    const lx = p.on > 0.05 ? (p.x / w - 0.5) * 2 * p.on : Math.sin(t * 0.5) * 0.8;
    const ly = p.on > 0.05 ? (p.y / h - 0.5) * 2 * p.on : -0.45;
    const len = Math.hypot(lx, ly, 0.75);
    const L = [lx / len, ly / len, 0.75 / len];
    const shapes = [
      { x: 0.5, y: 0.4, rx: 0.19, ry: 0.23 }, // head
      { x: 0.5, y: 1.0, rx: 0.37, ry: 0.34 }, // shoulders
    ];
    for (let row = 0; row * cell * 0.866 <= h; row++) {
      for (let col = 0; col * cell <= w; col++) {
        const x = col * cell + (row % 2 ? cell / 2 : 0);
        const y = row * cell * 0.866;
        let light = -1;
        for (const s of shapes) {
          const nx = (x / w - s.x) / s.rx, ny = (y / h - s.y) / s.ry;
          const q = nx * nx + ny * ny;
          if (q <= 1) {
            const nz = Math.sqrt(1 - q);
            light = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
            break;
          }
        }
        if (light < 0) dot(ctx, x, y, cell * 0.09, '#4C5AB8');
        else dot(ctx, x, y, cell * (0.12 + light * 0.44), PAPER);
      }
    }
  }

export const Art = { tide, queue, blocks, bloom, portrait };
