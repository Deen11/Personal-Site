/*
 * Routes the four threads through the page. Every coordinate is measured from
 * the DOM, so the lines follow the content at any screen size.
 */
import { Strands } from './strands.js';

export function buildThreads(data) {
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const box = (el) => {
    const r = el.getBoundingClientRect();
    const t = r.top + window.scrollY;
    return { l: r.left, r: r.right, t, b: t + r.height, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: t + r.height / 2 };
  };

  const W = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const wide = W >= 900;
  const ids = data.threads.map((t) => t.id);
  const N = ids.length;
  const pad = parseFloat(getComputedStyle($('.about')).paddingLeft);

  // Resting positions in the left gutter. Thread 0 sits innermost.
  const gap = wide ? 14 : 8;
  const base = wide ? Math.max(18, Math.min(88, pad * 0.5 - 1.5 * gap)) : 9;
  const gx = (i) => base + (N - 1 - i) * gap;

  const markers = [];
  const triggers = [];
  const rows = [];
  const pens = [];

  const hero = box($('.hero'));
  const [l1, l2] = $$('.name-line').map(box);
  const portrait = box($('.portrait'));
  const aboutBox = box($('.about'));
  const workHead = box($('.work .section-head'));
  const projects = $$('.project').map((el, p) => ({
    el,
    panel: box($('.panel-wrap', el)),
    used: data.projects[p].threads.map((id) => ids.indexOf(id)).filter((i) => i >= 0),
  }));
  const alsoEl = $('.also');
  const also = alsoEl && box(alsoEl);
  const pathBox = box($('.path'));
  const pathHead = box($('.path .section-head'));
  const laneX = wide ? box($('.lane-anchor')).l : base;
  const laneGap = wide ? 26 : gap;
  const lane = (i) => laneX + (N - 1 - i) * laneGap;
  const stops = $$('.stop').map((el, k) => ({
    el,
    y: box($('.stop-title', el)).cy,
    shift: wide && k % 2 ? 24 : 0,
    used: data.path[k].threads.map((id) => ids.indexOf(id)).filter((i) => i >= 0),
  }));
  const toolsBox = box($('.tools'));
  const toolsHead = box($('.tools .section-head'));
  const toolRows = $$('.tool-row').map(box);
  const contact = box($('.contact'));
  const knot = box($('.knot'));

  const y1 = l1.cy + l1.h * 0.05;
  const y2 = l2.cy + l2.h * 0.03;

  // Over one letter, under the next. Swapping layers only at letter edges
  // keeps the switch invisible.
  const glyphs = $$('.name-line').map((line) => $$('.ch', line).map(box));
  const front = (x, y) =>
    glyphs.some((line, n) => {
      if (y <= line[0].t || y >= line[0].b) return false;
      const k = line.findIndex((g) => x >= g.l && x < g.r);
      return k >= 0 && (k + n) % 2 === 1;
    });
  const spread = wide ? 21 : 11;

  for (let i = 0; i < N; i++) {
    /* ---- Hero: weave right through line one, back through line two ---- */
    const off = (i - 1.5) * spread;
    const pen = new Strands.Pen(-60, y1 + off + (wide ? 60 : 30));
    const turnX = W - (wide ? Math.max(180, W * 0.14) : 66);
    const leftX = gx(0) + (wide ? 120 : 40);
    const radius = Math.max(24, (y2 - y1) / 2 - off);

    pen.cubic(W * 0.18, y1 + off - (wide ? 120 : 46), W * 0.52, y1 + off + (wide ? 80 : 32), turnX, y1 + off, { front });
    pen.cubic(turnX + radius * 1.34, y1 + off, turnX + radius * 1.34, y2 - off, turnX, y2 - off, { front });
    pen.cubic(W * 0.64, y2 - off - (wide ? 90 : 34), W * 0.34, y2 - off + (wide ? 64 : 26), leftX, y2 - off, { front });
    const r = leftX - gx(i);
    const k = r * 0.5523;
    pen.cubic(leftX - k, y2 - off, gx(i), y2 - off + r - k, gx(i), y2 - off + r);
    pen.span(0, 0, vh * 0.6); // all of it is drawn before any scrolling
    // On phones the intro sits beside the gutter, so stay there until it ends.
    if (!wide) pen.line(gx(i), Math.max(pen.end.y + 1, hero.b - 80));

    /* ---- About: split around the portrait, then rejoin ---- */
    const side = i < 2 ? 1 : -1;
    const outer = i === 0 || i === 3;
    const R0 = portrait.w / 2;
    const R = R0 + (outer ? (wide ? 46 : 27) : wide ? 25 : 15);
    const reach = R0 + (wide ? 46 : 27) + (wide ? 90 : 52);
    const mx = portrait.cx + (1.5 - i) * (wide ? 10 : 7);
    pen.to(mx, Math.max(portrait.cy - reach, pen.end.y + 50));
    pen.cubic(mx, portrait.cy - R - 12, portrait.cx + side * R, portrait.cy - R * 0.76, portrait.cx + side * R, portrait.cy);
    pen.cubic(portrait.cx + side * R, portrait.cy + R * 0.76, mx, portrait.cy + R + 12, mx, portrait.cy + reach);

    /* ---- Work: a thread enters a project only if it was used there ---- */
    if (!wide) {
      pen.to(gx(i), portrait.cy + reach + 70);
      pen.line(gx(i), Math.max(aboutBox.b, workHead.t));
    }

    projects.forEach(({ panel, used }) => {
      const onLeft = panel.cx < W / 2;
      // Higher thread index sits further left, which keeps crossings low.
      const inside = used.slice().sort((a, b) => b - a);
      const outside = ids.map((_, j) => j).filter((j) => !used.includes(j));

      if (inside.includes(i)) {
        const spread = wide ? 52 : 30;
        const px = panel.cx + (inside.indexOf(i) - (inside.length - 1) / 2) * spread;
        if (!wide) pen.line(gx(i), Math.max(pen.end.y + 1, panel.t - 74));
        pen.to(px, panel.t);
        pen.line(px, panel.b);
        markers.push({ type: 'port', s: i, x: px, y: panel.t, key: panel.t });
        markers.push({ type: 'port', s: i, x: px, y: panel.b, key: panel.b });
        if (!wide) pen.to(gx(i), panel.b + 66);
      } else if (wide) {
        const order = onLeft ? outside : outside.slice().reverse();
        const j = order.indexOf(i);
        const x = onLeft ? panel.l - 26 - j * gap : panel.r + 26 + j * gap;
        pen.to(Math.max(10, Math.min(W - 10, x)), panel.t);
        pen.line(pen.end.x, panel.b);
      } else {
        pen.line(gx(i), panel.b + 66);
      }
    });

    /* ---- Path: four parallel lines with interchange stations ---- */
    const lastPanel = projects[projects.length - 1].panel;
    // Drop straight past the "Also built" line, which sits beside the last poster
    if (also && wide) pen.line(pen.end.x, Math.max(pen.end.y + 1, also.b + 40));
    pen.to(lane(i), Math.max(pathHead.t - 20, lastPanel.b + 200, pen.end.y + 60));
    stops.forEach(({ y, shift }) => {
      const x = lane(i) + shift;
      if (Math.abs(x - pen.end.x) > 1) {
        pen.line(pen.end.x, Math.max(pen.end.y + 1, y - 150));
        pen.to(x, y - 52);
      }
      pen.line(x, y);
    });
    pen.line(pen.end.x, pathBox.b - (wide ? 80 : 50));

    /* ---- Tools: each thread turns sideways and becomes a shelf ---- */
    const row = toolRows[i];
    const rowY = wide ? row.cy : row.t + 14;
    const corner = wide ? 40 : 18;
    const kk = corner * 0.5523;
    const rx = W - base - i * gap;
    pen.to(gx(i), Math.max(toolsHead.t + 40, pen.end.y + 60));
    pen.line(gx(i), rowY - corner);
    pen.cubic(gx(i), rowY - corner + kk, gx(i) + corner - kk, rowY, gx(i) + corner, rowY);
    const from = pen.mark();
    pen.line(rx - corner, rowY);
    pen.span(from, rowY - vh * 0.06, rowY + vh * 0.16);
    rows[i] = { x0: gx(i) + corner, x1: rx - corner, y: rowY };
    pen.cubic(rx - corner + kk, rowY, rx, rowY + corner - kk, rx, rowY + corner);
    pen.line(rx, Math.max(pen.end.y + 1, toolsBox.b - (wide ? 60 : 30)));

    /* ---- Contact: braid together and plug into the button ---- */
    pen.to(knot.cx + off, Math.max(contact.t + (wide ? vh * 0.14 : 90), pen.end.y + 180));
    pen.braid(knot.cx, knot.t - 24, wide ? 100 : 54, 2.25, (i * Math.PI * 2) / N);
    pen.line(knot.cx, knot.cy);

    pens.push(pen);
  }

  /* ---- Moments that fire as the threads arrive ---- */
  projects.forEach(({ el, panel, used }) => {
    triggers.push({ key: panel.t + 60, el, cls: 'is-live', threads: used });
  });
  stops.forEach(({ el, y, shift, used }) => {
    markers.push({ type: 'station', y, key: y, strands: used, xs: used.map((i) => lane(i) + shift) });
    triggers.push({ key: y + 48, el, cls: 'is-live', threads: used });
  });
  $$('.mark').forEach((el) => {
    triggers.push({ key: box(el).b + 40, el, cls: 'is-live', threads: [] });
  });
  triggers.push({ key: knot.t + vh * 0.08, el: $('.contact'), cls: 'is-connected', threads: ids.map((_, i) => i), finale: true });

  return {
    pens, markers, triggers, rows,
    ambientUntil: hero.b,
    flood: { top: contact.t, height: contact.h, x: knot.cx, y: knot.cy - contact.t },
    knotY: knot.t - 140,
  };
}
