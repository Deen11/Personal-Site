/*
 * Wires up the homepage: the threads, the name, the posters, the tool shelves,
 * the case studies and the contact finale. The markup comes from index.astro.
 */
import { Strands } from './strands.js';
import { buildThreads } from './layout.js';
import { Art } from './art.js';

const data = JSON.parse(document.getElementById('threads-data').textContent);
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let calm = calmQuery.matches;

const ids = data.threads.map((t) => t.id);
const thread = (id) => data.threads[ids.indexOf(id)];

/* ------------------------------ Setup ------------------------------- */

// The page is rendered by Astro; this only reads the bits the threads need.
const root = document.documentElement;
data.threads.forEach((t, i) => root.style.setProperty(`--t${i}`, t.color));
const h1 = $('.name');
if (window.matchMedia('(hover: none)').matches) $('.hint').textContent = 'Scroll to follow them. Tap a line to pluck it.';

/* ------------------------------ Engine ------------------------------ */

const world = $('#world');
const engine = new Strands.Engine(
  $('.strand-layer--back canvas'),
  $('.strand-layer--front canvas'),
  data.threads.map((t) => t.color),
  '#121C63',
  '#EEF1FF'
);
engine.calm = calm;

let built = null;
let head = 0;
let snapHead = true;
let introStart = null;
let vh = window.innerHeight;
let docMax = 0;
const flood = $('.flood');

/* ------------------------------- Name ------------------------------- */

const letters = $$('.ch').map((el) => ({ el, wdth: 125, wght: 850, cx: 0, cy: 0, shown: '' }));
const setLetter = (l, wdth, wght) => {
  const v = `"wdth" ${wdth.toFixed(0)}, "wght" ${wght.toFixed(0)}`;
  if (v !== l.shown) { l.el.style.fontVariationSettings = v; l.shown = v; }
};

function fitName() {
  const lines = $$('.name-line');
  letters.forEach((l) => {
    l.el.style.width = '';
    setLetter(l, 125, 850);
  });
  h1.style.fontSize = '100px';
  const widest = Math.max(...lines.map((l) => l.getBoundingClientRect().width));
  const wide = root.clientWidth >= 900;
  const size = Math.min((h1.clientWidth / widest) * 100 * (wide ? 0.82 : 0.96), vh * (wide ? 0.3 : 0.22));
  h1.style.fontSize = `${size}px`;
  // Give every letter a fixed slot: it can change shape without shoving its
  // neighbours, so the threads woven between the letters stay aligned.
  const slots = letters.map((l) => l.el.getBoundingClientRect().width / size);
  letters.forEach((l, i) => (l.el.style.width = `${slots[i]}em`));
}

function measureLetters() {
  letters.forEach((l) => {
    const r = l.el.getBoundingClientRect();
    l.cx = r.left + r.width / 2;
    l.cy = r.top + r.height / 2 + window.scrollY;
  });
}

const pointer = { x: -1e4, y: -1e4, type: 'mouse' };

function animateLetters(now, dt) {
  if (window.scrollY > vh * 1.2) return;
  const ease = 1 - Math.exp(-dt * 10);
  letters.forEach((l, i) => {
    let wdth = 125, wght = 850;
    if (!calm && pointer.type === 'mouse') {
      const d = Math.hypot(pointer.x - l.cx, pointer.y + window.scrollY - l.cy);
      const t = Math.max(0, 1 - d / 280) ** 1.4;
      wdth -= 60 * t;
      wght -= 600 * t;
    }
    let intro = 1;
    if (!calm && introStart !== null) intro = clamp((now - introStart - 120 - i * 75) / 900, 0, 1);
    intro = 1 - (1 - intro) ** 4;
    if (intro < 1) {
      l.wdth = 50 + (wdth - 50) * intro;
      l.wght = 100 + (wght - 100) * intro;
    } else {
      l.wdth += (wdth - l.wdth) * ease;
      l.wght += (wght - l.wght) * ease;
    }
    setLetter(l, l.wdth, l.wght);
    l.el.style.opacity = Math.min(1, intro * 2.5);
  });
}

/* --------------------------- Art canvases --------------------------- */

const arts = [];
function makeArt(canvas, painter, colour, owner) {
  const art = {
    canvas, painter, colour, owner, ctx: canvas.getContext('2d'),
    w: 0, h: 0, visible: false, dirty: true, state: {},
    p: { x: 0, y: 0, on: 0, goal: 0 },
  };
  // The case-study canvas is recreated on every open, so listen on it directly.
  const host = canvas.closest('.panel, .portrait') || canvas;
  host.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    art.p.x = ((e.clientX - r.left) / r.width) * art.w;
    art.p.y = ((e.clientY - r.top) / r.height) * art.h;
    art.p.goal = 1;
  });
  host.addEventListener('pointerleave', () => (art.p.goal = 0));
  new ResizeObserver(() => sizeArt(art)).observe(canvas);
  new IntersectionObserver(([e]) => (art.visible = e.isIntersecting), { rootMargin: '80px' }).observe(canvas);
  return art;
}

function sizeArt(art) {
  // offsetWidth ignores the transforms used for tilt and the case-study zoom.
  const w = art.canvas.offsetWidth, h = art.canvas.offsetHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  art.w = w; art.h = h;
  art.canvas.width = w * dpr;
  art.canvas.height = h * dpr;
  art.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  art.state = {};
  art.dirty = true;
}

function paint(art, t, dt) {
  if (!art || !art.w || !art.visible) return;
  const live = !art.owner || art.owner.classList.contains('is-live');
  if ((!live || calm) && !art.dirty) return;
  art.p.on += (art.p.goal - art.p.on) * (1 - Math.exp(-dt * 7));
  art.ctx.clearRect(0, 0, art.w, art.h);
  art.painter(art.ctx, art.w, art.h, calm ? 2.4 : t, art.p, art.colour, art.state);
  art.dirty = false;
}

$$('.project').forEach((el, i) => {
  const canvas = $('canvas', el);
  const p = data.projects[i];
  if (canvas && Art[p.art]) arts.push(makeArt(canvas, Art[p.art], thread(p.threads[0]).color, el));
});
const face = $('.portrait canvas');
if (face) arts.push(makeArt(face, Art.portrait, '#EEF1FF', null));

// Posters tilt toward the pointer.
$$('.panel').forEach((panel) => {
  panel.addEventListener('pointermove', (e) => {
    if (calm || e.pointerType !== 'mouse') return;
    const r = panel.parentElement.getBoundingClientRect();
    panel.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`);
    panel.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 7}deg`);
  });
  panel.addEventListener('pointerleave', () => {
    panel.style.setProperty('--rx', '0deg');
    panel.style.setProperty('--ry', '0deg');
  });
});

/* --------------------------- Tool beads ----------------------------- */

const shelves = $$('.tool-row').map((row, i) => ({
  row, i, track: $('.beads', row), beads: $$('.bead', row).map((el) => ({ el, x: 0 })), y: 0, shift: 0, room: 0,
}));

function measureShelves() {
  shelves.forEach((s) => {
    s.track.style.transform = '';
    s.beads.forEach((b) => (b.el.style.transform = ''));
    const r = s.row.getBoundingClientRect();
    s.y = r.top + r.height / 2 + window.scrollY;
    s.beads.forEach((b) => {
      const br = b.el.getBoundingClientRect();
      b.x = br.left + br.width / 2;
    });
    const tr = s.track.getBoundingClientRect();
    s.room = Math.max(0, (r.width - tr.width) / 2 - 130);
  });
}

function animateShelves() {
  const wide = root.clientWidth >= 900;
  const mid = window.scrollY + vh / 2;
  shelves.forEach((s) => {
    if (Math.abs(s.y - mid) > vh) return;
    const dir = s.i % 2 ? -1 : 1;
    s.shift = wide && !calm ? clamp((s.y - mid) * 0.35 * dir, -s.room, s.room) : 0;
    s.track.style.transform = `translate3d(${s.shift}px,0,0)`;
    // Each bead lights up as the line threads through it.
    const reach = engine.rowReach(s.i, shownHead);
    s.beads.forEach((b) => {
      const strung = b.x + s.shift <= reach + 12;
      if (strung !== b.strung) { b.strung = strung; b.el.classList.toggle('is-strung', strung); }
      if (!wide) return;
      const off = engine.rowOffset(s.i, b.x + s.shift);
      b.el.style.transform = off ? `translate3d(0,${off.toFixed(2)}px,0)` : '';
    });
  });
}

/* ------------------------------ Layout ------------------------------ */

function layout() {
  vh = window.innerHeight;
  const w = root.clientWidth;
  fitName();
  engine.resize(w, vh);
  built = buildThreads(data);
  engine.load(built);
  docMax = root.scrollHeight - vh;
  flood.style.top = `${built.flood.top}px`;
  flood.style.height = `${built.flood.height}px`;
  flood.style.setProperty('--fx', `${built.flood.x}px`);
  flood.style.setProperty('--fy', `${built.flood.y}px`);
  measureLetters();
  measureShelves();
  built.triggers.forEach((t) => (t.on = t.el.classList.contains(t.cls)));
  arts.forEach((a) => (a.dirty = true));
}

let relayout = 0;
let laidOut = null;
const measure = () => ({ w: root.clientWidth, h: $('main').offsetHeight, v: window.innerHeight });
const queueLayout = () => {
  clearTimeout(relayout);
  relayout = setTimeout(() => {
    const now = measure();
    // Phone toolbars sliding in and out shouldn't rebuild the page.
    if (laidOut && now.w === laidOut.w && now.h === laidOut.h && Math.abs(now.v - laidOut.v) < 140) return;
    laidOut = now;
    layout();
  }, 120);
};

/* ------------------------------- Sound ------------------------------ */

let audio = null;
let soundOn = false;
const strings = [];
const notes = [293.66, 369.99, 440, 220];

// Karplus-Strong: a burst of noise fed back on itself sounds like a string.
function makeString(freq) {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.floor(rate * 1.6), rate);
  const out = buffer.getChannelData(0);
  const ring = Float32Array.from({ length: Math.round(rate / freq) }, () => Math.random() * 2 - 1);
  for (let i = 0, j = 0; i < out.length; i++) {
    const next = (j + 1) % ring.length;
    out[i] = ring[j];
    ring[j] = (ring[j] + ring[next]) * 0.4985;
    j = next;
  }
  return buffer;
}

function twang(i, strength = 0.6, delay = 0) {
  if (!soundOn || !audio) return;
  strings[i] = strings[i] || makeString(notes[i % notes.length]);
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = strings[i];
  gain.gain.value = 0.04 + strength * 0.13;
  source.connect(gain).connect(audio.destination);
  source.start(audio.currentTime + delay);
}
engine.onPluck = twang;

const soundBtn = $('.sound');
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  if (soundOn) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    ids.forEach((_, i) => twang(i, 0.4, i * 0.09));
  }
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundBtn.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
  soundBtn.title = soundOn ? 'Sound is on' : 'Sound is off';
});

/* ----------------------------- Follow one --------------------------- */

let focus = -1;
$$('.dock-threads button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const i = Number(btn.dataset.thread);
    focus = focus === i ? -1 : i;
    engine.focus = focus;
    $$('.dock-threads button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.thread) === focus)));
    const id = ids[focus];
    $$('.project').forEach((el, p) => el.classList.toggle('is-muted', !!id && !data.projects[p].threads.includes(id)));
    $$('.stop').forEach((el, s) => el.classList.toggle('is-muted', !!id && !data.path[s].threads.includes(id)));
    $$('.tool-row').forEach((el) => el.classList.toggle('is-muted', !!id && el.dataset.thread !== id));
    $$('.mark').forEach((el) => el.classList.toggle('is-muted', !!id && el.style.getPropertyValue('--c') !== data.threads[focus].color));
    if (focus >= 0) { engine.pulse(focus); twang(focus, 0.7); }
  });
});

/* ------------------------------ Pointer ----------------------------- */

// Where a drag should not grab a thread. The name is left out on purpose.
const interactive = 'a, button, dialog, .panel, .portrait, input, textarea, .bead, .contact-text, p, h2, h3, li';
let hoverCheck = 0;

window.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.type = e.pointerType;
  if (e.pointerType !== 'mouse') return;
  engine.pointerMove(e.pageX, e.pageY, performance.now());
  const now = performance.now();
  if (now - hoverCheck > 60 && !engine.grab) {
    hoverCheck = now;
    const free = !e.target.closest(interactive);
    root.classList.toggle('can-pluck', free && !!engine.nearest(e.pageX, e.pageY, 14));
  }
}, { passive: true });

window.addEventListener('pointerdown', (e) => {
  if (e.target.closest(interactive)) return;
  if (e.pointerType === 'mouse') {
    if (e.button === 0 && engine.grabStart(e.pageX, e.pageY)) {
      e.preventDefault();
      root.classList.add('is-pulling');
    }
    return;
  }
  const hit = engine.nearest(e.pageX, e.pageY, 28);
  if (hit) { engine.pluck(hit.i, hit.j, 6); twang(hit.i, 0.8); }
});

const letGo = () => { engine.grabEnd(); root.classList.remove('is-pulling'); };
window.addEventListener('pointerup', letGo);
window.addEventListener('pointercancel', letGo);
window.addEventListener('blur', letGo);
document.addEventListener('pointerleave', () => { engine.pointerLeave(); pointer.x = pointer.y = -1e4; });

/* ---------------------------- Case study ---------------------------- */

const dialog = $('.case');
let caseArt = null;
let caseOrigin = null;
let opener = null;

const zoom = (from, to) => {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`;
};

function openCase(index, panel, trigger) {
  const p = data.projects[index];
  opener = trigger;
  caseOrigin = panel;
  dialog.style.setProperty('--c', thread(p.threads[0]).color);
  $('.case-body', dialog).replaceChildren($(`#case-${index}`).content.cloneNode(true));
  const stage = $('.case-art', dialog);
  const media = document.createElement(p.image ? 'img' : 'canvas');
  if (p.image) Object.assign(media, { src: p.image, alt: '' });
  else media.setAttribute('aria-hidden', 'true');
  stage.replaceChildren(media);
  root.classList.add('is-locked');
  dialog.showModal();
  dialog.scrollTop = 0;
  if (!p.image && Art[p.art]) {
    caseArt = makeArt($('canvas', stage), Art[p.art], thread(p.threads[0]).color, null);
    sizeArt(caseArt);
    caseArt.visible = true;
  }
  if (!calm) {
    dialog.animate(
      [{ transform: zoom(panel.getBoundingClientRect(), dialog.getBoundingClientRect()), opacity: 0.3 }, { transform: 'none', opacity: 1 }],
      { duration: 560, easing: 'cubic-bezier(.2,.85,.2,1)' }
    );
  }
}

function closeCase() {
  if (!dialog.open) return;
  const done = () => {
    dialog.close();
    root.classList.remove('is-locked');
    caseArt = null;
    if (opener) opener.focus({ preventScroll: true });
  };
  if (calm) return done();
  const anim = dialog.animate(
    [{ transform: 'none', opacity: 1 }, { transform: zoom(caseOrigin.getBoundingClientRect(), dialog.getBoundingClientRect()), opacity: 0 }],
    { duration: 340, easing: 'cubic-bezier(.6,0,.7,.2)', fill: 'forwards' }
  );
  anim.onfinish = () => { done(); anim.cancel(); };
}

$$('.project').forEach((el, i) => {
  const panel = $('.panel', el);
  const button = $('.open-case', el);
  button.addEventListener('click', () => openCase(i, panel, button));
  panel.addEventListener('click', () => openCase(i, panel, button));
});
$('.case-close').addEventListener('click', closeCase);
dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeCase(); });
dialog.addEventListener('click', (e) => { if (e.target === dialog) closeCase(); });

// Keyboard users shouldn't land on an unpowered project.
$$('.project').forEach((el) => el.addEventListener('focusin', () => el.classList.add('is-live')));

/* ------------------------------ Contact ----------------------------- */

const toast = $('.toast');
let toastTimer = 0;
function say(text) {
  toast.textContent = text;
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('on'), 2600);
}

$('.knot').addEventListener('click', async () => {
  engine.strum(built.knotY, 8);
  ids.forEach((_, i) => twang(i, 0.8, i * 0.06));
  const knot = $('.knot');
  knot.classList.remove('rang');
  void knot.offsetWidth;
  knot.classList.add('rang');
  try {
    await navigator.clipboard.writeText(data.email);
    say('Email copied');
  } catch {
    say(`Couldn’t copy. The address is ${data.email}`);
  }
});

/* ------------------------------- Chrome ----------------------------- */

const topbar = $('.top');
const dock = $('.dock');
let lastY = window.scrollY;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (Math.abs(y - lastY) > 4) {
    topbar.classList.toggle('is-away', y > lastY && y > 120);
    lastY = y;
  }
}, { passive: true });
topbar.addEventListener('focusin', () => topbar.classList.remove('is-away'));

new IntersectionObserver(([e]) => dock.classList.toggle('is-away', e.isIntersecting), { threshold: 0.6 }).observe($('.knot'));

const navLinks = $$('.top nav a');
const sectionWatch = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.forEach((a) => {
        if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    });
  },
  { rootMargin: '-45% 0px -50% 0px' }
);
$$('main > section').forEach((s) => sectionWatch.observe(s));

/* -------------------------------- Loop ------------------------------ */

function runTriggers(now) {
  for (const t of built.triggers) {
    const reached = head - 48 >= t.key;
    const gone = head - 48 < t.key - 70;
    if (reached && !t.on) {
      t.on = true;
      t.el.classList.add(t.cls);
      if (t.finale) {
        flood.classList.add('on');
        t.threads.forEach((i) => engine.pulse(i));
        engine.strum(built.knotY, 5);
        t.threads.forEach((i) => twang(i, 0.5, i * 0.08));
      } else t.threads.forEach((i) => engine.pulse(i));
      arts.forEach((a) => { if (a.owner === t.el) a.dirty = true; });
    } else if (gone && t.on && !calm) {
      t.on = false;
      if (!t.el.contains(document.activeElement)) t.el.classList.remove(t.cls);
      if (t.finale) flood.classList.remove('on');
    }
  }
}

let last = performance.now();
let shownHead = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const y = window.scrollY;

  // The threads grow just ahead of your reading position.
  const ending = clamp((y - (docMax - vh * 0.6)) / (vh * 0.6), 0, 1);
  const goal = calm ? 1e7 : y + vh * 0.72 + ending * vh * 0.5;
  head = snapHead ? goal : head + (goal - head) * (1 - Math.exp(-dt * 5.5));
  snapHead = false;

  shownHead = head;
  if (introStart !== null && !calm) {
    const p = clamp((now - introStart - 250) / 2400, 0, 1);
    if (p < 1) shownHead = head * (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
  }

  engine.update(dt);
  engine.draw(y, shownHead, now / 1000, dt);
  runTriggers(now);
  animateLetters(now, dt);
  animateShelves();
  if (dialog.open) paint(caseArt, now / 1000, dt);
  else arts.forEach((a) => paint(a, now / 1000, dt));
  requestAnimationFrame(frame);
}

async function start() {
  // Measure with the real fonts, but never leave the page blank waiting.
  try {
    await Promise.race([
      Promise.all([document.fonts.load('850 100px Anybody'), document.fonts.load('400 17px "Schibsted Grotesk"')]),
      new Promise((resolve) => setTimeout(resolve, 1800)),
    ]);
  } catch { /* fall back to system fonts */ }

  layout();
  laidOut = measure();
  if (window.scrollY < vh * 0.5 && !location.hash) introStart = performance.now();
  document.body.classList.add('is-ready');

  new ResizeObserver(queueLayout).observe($('main'));
  window.addEventListener('resize', queueLayout);
  document.fonts.addEventListener('loadingdone', () => { laidOut = null; queueLayout(); });
  calmQuery.addEventListener('change', (e) => {
    calm = engine.calm = e.matches;
    engine.dirty = true;
    arts.forEach((a) => (a.dirty = true));
  });

  last = performance.now();
  requestAnimationFrame(frame);
}

start();
