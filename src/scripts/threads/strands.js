/*
 * The thread engine.
 *
 * A "Pen" draws each thread in page coordinates. bake() turns that drawing into
 * evenly spaced points, and the Engine renders them up to a scroll-driven head,
 * simulating each thread as a real string that can be plucked and pulled.
 */
  const STEP = 6;      // px between baked points
  const OVER = 220;    // canvas overscan, so fast scrolling never shows an edge
  const CHUNK = 5;     // points per draw call (also the over/under resolution)
  const BLOCK = 25;    // points per visibility-culling block
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';

  class Pen {
    constructor(x, y) {
      this.pts = [{ x, y, cx: x, amp: 0, th: 0, f: 0, k: y }];
    }
    get end() { return this.pts[this.pts.length - 1]; }
    mark() { return this.pts.length - 1; }

    push(x, y, front) {
      this.pts.push({ x, y, cx: x, amp: 0, th: 0, f: front && front(x, y) ? 1 : 0, k: y });
    }

    cubic(ax, ay, bx, by, x, y, opt = {}) {
      const { x: x0, y: y0 } = this.end;
      const len = Math.hypot(ax - x0, ay - y0) + Math.hypot(bx - ax, by - ay) + Math.hypot(x - bx, y - by);
      const n = Math.max(2, Math.ceil(len / 3));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        this.push(
          u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x,
          u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y,
          opt.front
        );
      }
      return this;
    }

    // S-curve that leaves and arrives vertically.
    to(x, y) {
      const e = this.end;
      if (Math.abs(x - e.x) < 0.5) return this.line(x, y);
      const d = (y - e.y) * 0.55;
      return this.cubic(e.x, e.y + d, x, y - d, x, y);
    }

    line(x, y) {
      const { x: x0, y: y0 } = this.end;
      const n = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / 3));
      for (let i = 1; i <= n; i++) this.push(x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n);
      return this;
    }

    // A rotating spindle: reads as a 3D braid because depth follows the angle.
    braid(cx, y1, amp, turns, phase) {
      const y0 = this.end.y;
      const lead = this.end.x - cx; // arrive side by side, then merge into the axis
      y1 = Math.max(y1, y0 + 60);
      const n = Math.max(8, Math.ceil((y1 - y0) / 2));
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const a = amp * Math.pow(Math.sin(Math.PI * u), 0.8) || 0;
        const th = phase + u * turns * TAU;
        const y = y0 + (y1 - y0) * u;
        const m = Math.min(1, u * 4);
        const axis = cx + lead * (1 - m * m * (3 - 2 * m));
        this.pts.push({ x: axis + a * Math.sin(th), y, cx: axis, amp: a, th, f: 0, k: y });
      }
      return this;
    }

    // Spread reveal timing k0..k1 evenly along everything drawn since `from`.
    span(from, k0, k1) {
      const p = this.pts;
      let total = 0;
      const at = [0];
      for (let i = from + 1; i < p.length; i++) {
        total += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
        at.push(total);
      }
      for (let i = from; i < p.length; i++) p[i].k = k0 + ((k1 - k0) * at[i - from]) / (total || 1);
      return this;
    }
  }

  function bake(pen) {
    const raw = pen.pts;
    const out = [raw[0]];
    let since = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1e-4) continue;
      let at = STEP - since;
      while (at <= d) {
        const t = at / d;
        const L = (key) => a[key] + (b[key] - a[key]) * t;
        out.push({ x: L('x'), y: L('y'), cx: L('cx'), amp: L('amp'), th: L('th'), f: b.f, k: L('k') });
        at += STEP;
      }
      since = d - (at - STEP);
    }
    out.push(raw[raw.length - 1]);

    const n = out.length;
    const f32 = () => new Float32Array(n);
    const s = {
      n, X: f32(), Y: f32(), CX: f32(), AMP: f32(), TH: f32(), K: f32(),
      NX: f32(), NY: f32(), U: f32(), V: f32(), px: f32(), py: f32(),
      F: new Uint8Array(n), PIN: new Uint8Array(n),
      visible: [], blocks: [], awake: false, last: 0, rowStart: -1,
    };
    let k = -Infinity;
    for (let i = 0; i < n; i++) {
      const p = out[i];
      s.X[i] = p.x; s.Y[i] = p.y; s.CX[i] = p.cx; s.AMP[i] = p.amp; s.TH[i] = p.th; s.F[i] = p.f;
      k = Math.max(k + 0.5, p.k); // reveal order must only ever move forward
      s.K[i] = k;
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const tx = s.X[b] - s.X[a], ty = s.Y[b] - s.Y[a];
      const l = Math.hypot(tx, ty) || 1;
      s.NX[i] = -ty / l;
      s.NY[i] = tx / l;
    }
    for (let b = 0; b < n; b += BLOCK) {
      let min = Infinity, max = -Infinity;
      for (let i = b; i <= Math.min(n - 1, b + BLOCK); i++) {
        if (s.Y[i] < min) min = s.Y[i];
        if (s.Y[i] > max) max = s.Y[i];
      }
      s.blocks.push([min - 160, max + 160]);
    }
    return s;
  }

  // Index of the last point already revealed (K is strictly increasing).
  function headIndex(s, head) {
    let lo = 0, hi = s.n - 1, res = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (s.K[m] <= head) { res = m; lo = m + 1; } else hi = m - 1;
    }
    return res;
  }

  function crosses(ax, ay, bx, by, cx, cy, dx, dy) {
    const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 &&
           o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0;
  }

  class Engine {
    constructor(back, front, colors, field, paper) {
      this.layers = [back, front].map((c) => ({ c, ctx: c.getContext('2d') }));
      this.base = colors.map(rgb);
      this.field = rgb(field);
      this.fieldCss = field;
      this.paper = paper;
      this.strands = [];
      this.markers = [];
      this.rows = [];
      this.dim = colors.map(() => 0);
      this.focus = -1;
      this.pulses = [];
      this.grab = null;
      this.ptr = null;
      this.acc = 0;
      this.spin = 0;
      this.calm = false;
      this.ambientUntil = 0;
      this.onPluck = null;
      this.w = 0; this.h = 0; this.dpr = 1; this.wide = true;
      this.dirty = true;
      this.drawn = { y: -1, head: -1 };
    }

    resize(w, vh) {
      this.w = w;
      this.h = vh + OVER * 2;
      this.wide = w >= 900;
      // Capped so very large screens don't allocate enormous canvases.
      this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(9e6 / (w * this.h)));
      this.dirty = true;
      for (const { c } of this.layers) {
        c.width = Math.round(w * this.dpr);
        c.height = Math.round(this.h * this.dpr);
        c.style.width = w + 'px';
        c.style.height = this.h + 'px';
      }
    }

    load({ pens, markers = [], rows = [], ambientUntil = 0 }) {
      this.strands = pens.map(bake);
      this.markers = markers.map((m) => ({ ...m, p: 0, v: 0 }));
      this.rows = rows;
      this.ambientUntil = ambientUntil;
      this.pulses = [];
      this.grab = null;
      this.ptr = null;
      this.dirty = true;

      // Ports and stations hold the string still, like a fret.
      const pin = (i, x, y) => {
        const s = this.strands[i];
        let best = -1, bd = 400;
        for (let j = 0; j < s.n; j++) {
          const d = (s.X[j] - x) ** 2 + (s.Y[j] - y) ** 2;
          if (d < bd) { bd = d; best = j; }
        }
        if (best >= 0) for (let j = best - 1; j <= best + 1; j++) if (j >= 0 && j < s.n) s.PIN[j] = 1;
      };
      for (const m of this.markers) {
        if (m.type === 'port') pin(m.s, m.x, m.y);
        else m.strands.forEach((i, j) => pin(i, m.xs[j], m.y));
      }

      rows.forEach((r, i) => {
        const s = this.strands[i];
        for (let j = 0; j < s.n; j++) {
          if (Math.abs(s.Y[j] - r.y) < 0.75 && s.X[j] >= r.x0 - STEP) { s.rowStart = j; break; }
        }
      });
    }

    // How far along its shelf thread i has been drawn, as a page x.
    rowReach(i, head) {
      const s = this.strands[i], r = this.rows[i];
      if (!s || !r || s.rowStart < 0) return -Infinity;
      const hi = headIndex(s, head - i * 16);
      if (hi < s.rowStart) return -Infinity;
      return hi >= s.rowStart + Math.round((r.x1 - r.x0) / STEP) ? Infinity : s.X[hi];
    }

    // Vertical displacement of strand i at page x, for things strung on a row.
    rowOffset(i, x) {
      const s = this.strands[i], r = this.rows[i];
      if (!s || !r || !s.awake || s.rowStart < 0) return 0;
      const j = clamp(s.rowStart + Math.round((x - r.x0) / STEP), 0, s.n - 1);
      return s.U[j] * s.NY[j];
    }

    pluck(i, j, v) {
      const s = this.strands[i];
      if (!s || this.calm) return;
      for (let k = -10; k <= 10; k++) {
        const q = j + k;
        if (q > 0 && q < s.n - 1) s.V[q] += v * Math.exp(-(k * k) / 30);
      }
      s.awake = true;
    }

    // Pluck every thread where it crosses a given page height.
    strum(y, v = 6) {
      this.strands.forEach((s, i) => {
        for (let j = 1; j < s.n; j++) {
          if (s.Y[j] >= y) { this.pluck(i, j, i % 2 ? -v : v); break; }
        }
      });
    }

    pulse(i) {
      const s = this.strands[i];
      if (!s || this.calm || !s.visible.length) return;
      this.pulses.push({ i, at: s.visible[0][0] });
    }

    nearest(x, y, max) {
      let best = null, bd = max * max;
      this.strands.forEach((s, i) => {
        for (const [from, to] of s.visible) {
          for (let j = from; j <= to; j++) {
            const d = (s.px[j] - x) ** 2 + (s.py[j] - y) ** 2;
            if (d < bd) { bd = d; best = { i, j }; }
          }
        }
      });
      return best;
    }

    pointerMove(x, y, now) {
      const prev = this.ptr;
      this.ptr = { x, y };
      if (this.calm || this.grab || !prev) return;
      const dx = x - prev.x, dy = y - prev.y;
      const travel = Math.abs(dx) + Math.abs(dy);
      if (travel < 1 || travel > 320) return;
      this.strands.forEach((s, i) => {
        if (now - s.last < 130) return;
        for (const [from, to] of s.visible) {
          for (let j = from; j < to; j++) {
            if (!crosses(prev.x, prev.y, x, y, s.px[j], s.py[j], s.px[j + 1], s.py[j + 1])) continue;
            let v = clamp((dx * s.NX[j] + dy * s.NY[j]) * 0.2, -7, 7);
            if (Math.abs(v) < 1.6) v = v < 0 ? -1.6 : 1.6;
            this.pluck(i, j, v);
            s.last = now;
            if (this.onPluck) this.onPluck(i, Math.min(1, Math.abs(v) / 6));
            return;
          }
        }
      });
    }

    pointerLeave() { this.ptr = null; }

    grabStart(x, y) {
      if (this.calm) return false;
      const hit = this.nearest(x, y, 16);
      if (!hit) return false;
      this.ptr = { x, y };
      this.grab = { ...hit, d: 0 };
      this.strands[hit.i].awake = true;
      return true;
    }

    grabEnd() {
      const g = this.grab;
      if (!g) return;
      if (this.onPluck && Math.abs(g.d) > 6) this.onPluck(g.i, Math.min(1, Math.abs(g.d) / 70));
      this.grab = null;
    }

    update(dt) {
      this.acc += Math.min(dt, 0.05);
      const tick = 1 / 180;
      while (this.acc >= tick) {
        this.acc -= tick;
        for (const s of this.strands) {
          if (!s.awake) continue;
          const { U, V, PIN, n } = s;
          for (let i = 1; i < n - 1; i++) {
            V[i] = (V[i] + 0.4 * (U[i - 1] + U[i + 1] - 2 * U[i]) - 0.0022 * U[i]) * 0.991;
          }
          let energy = 0;
          for (let i = 1; i < n - 1; i++) {
            if (PIN[i]) { U[i] = 0; V[i] = 0; continue; }
            U[i] += V[i];
            const e = Math.abs(U[i]) + Math.abs(V[i]);
            if (e > energy) energy = e;
          }
          if (energy < 0.07) { s.awake = false; U.fill(0); V.fill(0); this.dirty = true; }
        }
      }

      const g = this.grab;
      if (g && this.ptr) {
        const s = this.strands[g.i];
        const j = g.j;
        const bx = s.CX[j] + s.AMP[j] * Math.sin(s.TH[j] + this.spin);
        g.d = clamp((this.ptr.x - bx) * s.NX[j] + (this.ptr.y - s.Y[j]) * s.NY[j], -130, 130);
        const W = 36;
        for (let k = -W; k <= W; k++) {
          const q = j + k;
          if (q <= 0 || q >= s.n - 1 || s.PIN[q]) continue;
          s.U[q] = g.d * (0.5 + 0.5 * Math.cos((Math.PI * k) / W));
          s.V[q] = 0;
        }
        s.awake = true;
      }
    }

    // Is anything on screen different from the last frame?
    restless(scrollY, head) {
      return this.dirty ||
        scrollY !== this.drawn.y ||
        Math.abs(head - this.drawn.head) > 0.25 ||
        this.grab !== null ||
        this.pulses.length > 0 ||
        (!this.calm && scrollY < this.ambientUntil) ||
        this.strands.some((s) => s.awake) ||
        this.dim.some((d, i) => Math.abs(d - (this.focus >= 0 && this.focus !== i ? 1 : 0)) > 0.004) ||
        this.markers.some((m) => Math.abs(m.v) > 0.01 || Math.abs(m.p - (head - 48 >= m.key ? 1 : 0)) > 0.004);
    }

    draw(scrollY, head, time, dt) {
      if (!this.restless(scrollY, head)) return;
      this.dirty = false;
      this.drawn = { y: scrollY, head };
      const top = scrollY - OVER;
      const bottom = top + this.h;
      this.spin = this.calm ? 0 : scrollY * 0.0065;
      const width = this.wide ? 6 : 3.5;

      for (const { c, ctx } of this.layers) {
        c.style.transform = `translate3d(0, ${top}px, 0)`;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, this.w, this.h);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, -top * this.dpr);
        ctx.lineJoin = 'round';
      }

      const ease = 1 - Math.exp(-dt * 9);
      const colors = this.base.map((c, i) => {
        const goal = this.focus >= 0 && this.focus !== i ? 1 : 0;
        this.dim[i] += (goal - this.dim[i]) * ease;
        const dimmed = this.dim[i] * 0.8;
        return {
          main: mix(c, this.field, dimmed),
          light: mix(c.map((v) => v + (255 - v) * 0.5), this.field, dimmed),
        };
      });

      const chunks = [];
      const tips = [];

      this.strands.forEach((s, i) => {
        s.visible.length = 0;
        const h = head - i * 16;
        const hi = headIndex(s, h);
        if (hi < 0) return;

        const place = (j) => {
          const x = s.CX[j] + (s.AMP[j] ? s.AMP[j] * Math.sin(s.TH[j] + this.spin) : 0);
          const y = s.Y[j];
          let off = s.U[j];
          if (!this.calm && y < this.ambientUntil) {
            const fade = Math.min(1, (this.ambientUntil - y) / 220);
            off += Math.sin(time * 1.35 + j * 0.05 + i * 1.7) * (this.wide ? 6 : 3) * fade;
          }
          s.px[j] = x + s.NX[j] * off;
          s.py[j] = y + s.NY[j] * off;
        };

        for (let from = 0, b = 0; from <= hi; from += BLOCK, b++) {
          const [min, max] = s.blocks[b];
          if (max < top || min > bottom) continue;
          const to = Math.min(from + BLOCK, hi);
          for (let j = Math.max(0, from - 1); j <= Math.min(s.n - 1, to + 1); j++) place(j);
          if (to > from) s.visible.push([from, to]);
          for (let a = from, e; a < to; a = e) {
            // A piece never straddles the front and back layers.
            const f = s.F[a + 1];
            e = a + 1;
            while (e < Math.min(a + CHUNK, to) && s.F[e + 1] === f) e++;
            const m = (a + e) >> 1;
            const z = s.AMP[m] > 3 ? Math.cos(s.TH[m] + this.spin) : this.focus === i ? 1.5 : i * 0.01;
            chunks.push({ i, a, e, z, f, hi, tip: null });
          }
          // The growing end, interpolated so it moves smoothly between points.
          if (hi >= from && hi <= to && hi < s.n - 1) {
            place(hi); place(hi + 1);
            const t = clamp((h - s.K[hi]) / (s.K[hi + 1] - s.K[hi] || 1), 0, 1);
            const tip = {
              i, f: s.F[hi],
              x: s.px[hi] + (s.px[hi + 1] - s.px[hi]) * t,
              y: s.py[hi] + (s.py[hi + 1] - s.py[hi]) * t,
            };
            if (!tips.some((o) => o.i === i)) tips.push(tip);
            const last = chunks[chunks.length - 1];
            if (last && last.i === i && last.e === hi) last.tip = tip;
          }
        }
      });

      chunks.sort((a, b) => a.z - b.z);

      const trace = (ctx, s, a, e, tip, off) => {
        ctx.beginPath();
        ctx.moveTo(s.px[a] - off, s.py[a] - off);
        for (let j = a + 1; j <= e; j++) ctx.lineTo(s.px[j] - off, s.py[j] - off);
        if (tip) ctx.lineTo(tip.x - off, tip.y - off);
      };

      for (const c of chunks) {
        const s = this.strands[c.i];
        const ctx = this.layers[c.f].ctx;
        // Casing first: it cuts a gap in whatever this piece passes over.
        ctx.lineCap = 'butt';
        ctx.strokeStyle = this.fieldCss;
        ctx.lineWidth = width + (c.f ? (this.wide ? 5 : 3) : this.wide ? 7 : 4);
        trace(ctx, s, c.a, c.e, c.tip, 0);
        ctx.stroke();

        const a = Math.max(0, c.a - 1);
        const e = Math.min(c.hi, c.e + 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = colors[c.i].main;
        ctx.lineWidth = width;
        trace(ctx, s, a, e, c.tip, 0);
        ctx.stroke();

        ctx.strokeStyle = colors[c.i].light;
        ctx.lineWidth = width * 0.24;
        trace(ctx, s, a, e, c.tip, width * 0.15);
        ctx.stroke();
      }

      // Pulses of light travelling down a thread.
      this.pulses = this.pulses.filter((p) => {
        const s = this.strands[p.i];
        p.at += dt * 190;
        const j = Math.floor(p.at);
        const hi = headIndex(s, head - p.i * 16);
        if (j >= hi) return false;
        if (s.Y[j] > bottom) return false;
        const a = Math.max(0, j - 9);
        if (s.Y[j] > top && j - a > 1) {
          const ctx = this.layers[s.F[j]].ctx;
          ctx.lineCap = 'round';
          ctx.strokeStyle = this.paper;
          ctx.lineWidth = width * 0.55;
          let ready = true;
          for (let q = a; q <= j; q++) if (!s.px[q] && !s.py[q]) ready = false;
          if (ready) { trace(ctx, s, a, j, null, 0); ctx.stroke(); }
        }
        return true;
      });

      for (const t of tips) {
        if (t.y < top || t.y > bottom) continue;
        const ctx = this.layers[t.f].ctx;
        ctx.beginPath();
        ctx.arc(t.x, t.y, width * 1.15, 0, TAU);
        ctx.fillStyle = colors[t.i].main;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = this.fieldCss;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(t.x, t.y, width * 0.42, 0, TAU);
        ctx.fillStyle = this.paper;
        ctx.fill();
      }

      this.drawMarkers(head, top, bottom, colors, dt);
    }

    drawMarkers(head, top, bottom, colors, dt) {
      const ctx = this.layers[1].ctx;
      const step = Math.min(dt, 0.033);
      for (const m of this.markers) {
        const target = head - 48 >= m.key ? 1 : 0;
        if (this.calm) m.p = target;
        else {
          m.v += ((target - m.p) * 260 - m.v * 17) * step;
          m.p += m.v * step;
        }
        if (m.p < 0.03 || m.y < top || m.y > bottom) continue;

        if (m.type === 'port') {
          const r = (this.wide ? 10 : 7) * m.p;
          ctx.beginPath();
          ctx.arc(m.x, m.y, r, 0, TAU);
          ctx.fillStyle = this.fieldCss;
          ctx.fill();
          ctx.lineWidth = this.wide ? 3.5 : 2.5;
          ctx.strokeStyle = colors[m.s].main;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(m.x, m.y, r * 0.36, 0, TAU);
          ctx.fillStyle = this.paper;
          ctx.fill();
        } else {
          const lo = Math.min(...m.xs), hi = Math.max(...m.xs);
          const pad = this.wide ? 14 : 8;
          const cx = (lo + hi) / 2;
          const w = hi - lo + pad * 2;
          ctx.save();
          ctx.translate(cx, m.y);
          ctx.scale(m.p, m.p);
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(-w / 2, -pad, w, pad * 2, pad);
          else ctx.rect(-w / 2, -pad, w, pad * 2);
          ctx.fillStyle = this.paper;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = this.fieldCss;
          ctx.stroke();
          m.strands.forEach((i, j) => {
            ctx.beginPath();
            ctx.arc(m.xs[j] - cx, 0, pad * 0.48, 0, TAU);
            ctx.fillStyle = colors[i].main;
            ctx.fill();
            ctx.lineWidth = this.wide ? 2 : 1;
            ctx.strokeStyle = this.fieldCss;
            ctx.stroke();
          });
          ctx.restore();
        }
      }
    }
  }

export const Strands = { Pen, Engine };
