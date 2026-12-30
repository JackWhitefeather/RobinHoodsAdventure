// Screen, input and sound.
const W = 480, H = 270, FLOOR = 222;
const canvas = document.getElementById('c');
const g = canvas.getContext('2d');
let scale = 1;
function resize() {
  const cs = getComputedStyle(document.body);
  const aw = innerWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ah = innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  scale = Math.min(aw / W, ah / H);
  canvas.style.width = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
  const r = Math.min(4, Math.max(1, Math.ceil(scale * (devicePixelRatio || 1))));
  canvas.width = W * r; canvas.height = H * r;
  g.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', resize); resize();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function box(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
function circle(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function poly(pts, c) { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); }
function line(x1, y1, x2, y2, c, w = 1) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function text(s, x, y, size = 10, c = '#fff', align = 'center') {
  g.font = `bold ${size}px Georgia, serif`; g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.65)'; g.fillText(s, x + 1, y + 1);
  g.fillStyle = c; g.fillText(s, x, y);
}

// ---------- input ----------
const keys = {};                 // keyboard
const pointers = new Map();      // live fingers / mouse
let presses = [];                // one-shot presses this frame
let taps = [];                   // screen clicks this frame
let touchSeen = matchMedia('(pointer: coarse)').matches;
const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowDown: 'down', s: 'down',
  ArrowUp: 'jump', w: 'jump', ' ': 'jump', j: 'attack', x: 'attack', f: 'attack', Enter: 'ok', m: 'mute', Escape: 'map', 1: 'pick1', 2: 'pick2', 3: 'pick3', h: 'help' };
addEventListener('keydown', e => {
  const k = KEYMAP[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!k) return;
  e.preventDefault(); touchSeen = false;
  if (!e.repeat) presses.push(k);
  keys[k] = true; audioStart();
});
addEventListener('keyup', e => { const k = KEYMAP[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) keys[k] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; pointers.clear(); });

const BUTTONS = [
  { k: 'left', x: 34, y: 240, r: 24, label: '◀' },
  { k: 'right', x: 90, y: 240, r: 24, label: '▶' },
  { k: 'down', x: 62, y: 194, r: 18, label: '▼' },
  { k: 'jump', x: 446, y: 196, r: 23, label: '▲' },
  { k: 'attack', x: 404, y: 241, r: 23, label: '⚔' },
];
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); audioStart();
  if (e.pointerType !== 'mouse') touchSeen = true; else touchSeen = false;
  const p = toCanvas(e);
  if (e.pointerType === 'mouse' && e.button === 2) { presses.push(scene === 'dragon' ? 'jump' : 'attack'); return; }
  const ptr = { id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), mouse: e.pointerType === 'mouse', mode: 'free' };
  taps.push(ptr);
  if (!ptr.mouse) {
    const b = BUTTONS.find(b => Math.hypot(p.x - b.x, p.y - b.y) < b.r + 8);
    if (b) { ptr.mode = 'button'; ptr.k = b.k; presses.push(b.k); }
  }
  pointers.set(e.pointerId, ptr);
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
canvas.addEventListener('pointermove', e => {
  const ptr = pointers.get(e.pointerId); if (!ptr) return;
  Object.assign(ptr, toCanvas(e));
  if (ptr.mode === 'button' && (ptr.k === 'left' || ptr.k === 'right')) {   // thumb may slide between arrows
    const b = BUTTONS.find(b => Math.hypot(ptr.x - b.x, ptr.y - b.y) < b.r + 6);
    if (b && (b.k === 'left' || b.k === 'right')) ptr.k = b.k;
  }
});
function release(e) {
  const ptr = pointers.get(e.pointerId); if (!ptr) return;
  pointers.delete(e.pointerId);
  if (e.type === 'pointercancel') return;
  if (ptr.mode === 'aim') releaseArrow(ptr);
  else if (ptr.mouse && ptr.mode === 'free' && scene === 'play' && performance.now() - ptr.t < 200) presses.push('attack');
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// Merge keyboard, touch buttons and mouse steering for Robin at screen position (rx, ry = feet).
function readControls(rx, ry) {
  const c = { left: !!keys.left, right: !!keys.right, down: !!keys.down, jump: !!keys.jump, face: 0 };
  for (const p of pointers.values()) {
    if (p.mode === 'button') c[p.k] = true;
    else if (p.mouse && p.mode === 'free' && performance.now() - p.t > 130) {
      if (p.x > rx + 14) c.right = true;
      if (p.x < rx - 14) c.left = true;
      if (p.y < ry - 62) c.jump = true;
      if (p.y > ry + 6) c.down = true;
    }
    if (p.mouse && p.mode === 'free') c.face = p.x >= rx ? 1 : -1;
  }
  return c;
}

// ---------- sound ----------
let ac = null, muted = false, song = null, songStep = 0, songNext = 0;
function audioStart() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
}
function tone(freq, dur, type = 'square', vol = .06, slide = 0, when = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), a = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + dur);
}
const SFX = {
  swing: () => tone(500, .09, 'sawtooth', .04, -350), hit: () => tone(180, .12, 'square', .08, -100),
  hurt: () => tone(220, .3, 'sawtooth', .09, -170), clink: () => tone(1400, .07, 'triangle', .07, 300),
  jump: () => tone(260, .14, 'square', .03, 260), loose: () => tone(700, .15, 'triangle', .08, -500),
  get: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .18, 'square', .06, 0, i * .09)),
  roar: () => { tone(90, .9, 'sawtooth', .14, -50); tone(133, .9, 'square', .05, -80); },
  fire: () => tone(120, .25, 'sawtooth', .05, 200),
};
// Original tunes: semitones above the root, null = rest.
const SONGS = {
  title: { root: 220, beat: .24, m: [0,null,7,5,3,null,5,7,8,7,5,3,2,null,null,null, 0,3,7,12,10,null,7,5,3,5,2,3,0,null,null,null] },
  forest: { root: 262, beat: .17, m: [0,4,7,4,9,7,4,null,5,9,12,9,7,null,4,2, 0,4,7,12,11,9,7,null,5,4,2,7,0,null,null,null] },
  caves: { root: 196, beat: .26, m: [0,null,3,null,2,null,-1,null,0,3,7,6,3,null,null,null, -2,null,2,null,0,null,-4,null,-5,-1,2,3,0,null,null,null] },
  castle: { root: 220, beat: .16, m: [0,0,7,0,8,7,5,7,0,0,7,0,10,8,7,null, 5,5,12,5,13,12,10,8,7,8,5,7,3,2,0,null] },
  dragon: { root: 147, beat: .13, m: [0,0,12,0,1,0,12,0,0,0,13,12,8,7,6,7, 0,0,12,0,1,0,12,0,3,6,9,12,13,12,9,6] },
};
function setSong(name) { if (song !== SONGS[name]) { song = SONGS[name]; songStep = 0; songNext = 0; } }
function musicTick() {
  if (!ac || !song || muted || ac.state !== 'running') return;
  if (songNext < ac.currentTime) songNext = ac.currentTime + .05;
  while (songNext < ac.currentTime + .2) {
    const n = song.m[songStep % song.m.length], w = songNext - ac.currentTime;
    if (n !== null) tone(song.root * 2 ** (n / 12), song.beat * .95, 'triangle', .05, 0, w);
    if (songStep % 4 === 0) tone(song.root / 2 * 2 ** ((songStep % 16 < 8 ? 0 : 5) / 12), song.beat * 2, 'square', .018, 0, w);
    songStep++; songNext += song.beat;
  }
}
