// The last fight: drag, aim and loose silver arrows at the missing scale.
const CHINK = { x: 340, y: 156 };
let dr = null;
function startDragon(retry) {
  scene = 'dragon'; setSong('dragon');
  dr = { hp: 8, state: 'idle', t: 2, rear: 0, shots: 24, arrows: [], fire: [], waves: [], cycle: 0, vial: null, vialT: 7, resupply: 0, msg: '', msgT: 0, low: false, spit: 0, won: false };
  P.maxHp = maxLife();
  Object.assign(P, { x: 165, y: FLOOR, vx: 0, vy: 0, face: 1, hp: P.maxHp, inv: 1, attack: 0, bow: true, ground: true, crouch: false });
  S.shield = 100;
  say(["The Ashen Wyrm coils at the top of the tower. Behind it, Miriam!",
    touchSeen ? "Put your finger on Robin, drag back, and let go to shoot. Your other thumb moves, jumps and ducks."
      : "Press on Robin, drag back and release to shoot. Move with A and D, jump with W or right-click, duck with S.",
    "Shoot the glowing gap in its belly when it rears up. Jump the tail and low fire. Duck high fire."]);
  briefing = null; if (!retry) openBrief(true);
}
function note(m) { dr.msg = m; dr.msgT = 1.6; }
function nearRobin(p) { return Math.hypot(p.x - P.x, p.y - (P.y - 18)) < 48; }
function aimVector(p) {
  const dx = p.sx - p.x, dy = p.sy - p.y, len = Math.hypot(dx, dy), sp = 170 + Math.min(len, 80) * 5.2;
  return { len, vx: len ? dx / len * sp : 0, vy: len ? dy / len * sp : 0 };
}
function releaseArrow(p) {
  if (scene !== 'dragon' || dialog.length) return;
  const a = aimVector(p);
  if (a.len < 10 || dr.shots <= 0) return;
  dr.shots--; SFX.loose();
  dr.arrows.push({ x: P.x + 4, y: P.y - (P.crouch ? 12 : 20), vx: a.vx, vy: a.vy });
  P.face = a.vx >= 0 ? 1 : -1;
}
function updateDragon(dt) {
  for (const t of taps) if (t.mode === 'free' && nearRobin(t)) t.mode = 'aim';
  movePlayer(dt, readControls(P.x, P.y), [[0, W]], [], 145, 275);
  const rage = dr.hp <= 4, spd = rage ? 1.35 : 1;
  dr.msgT -= dt; dr.t -= dt * spd;
  if (dr.won) { if (dr.t <= 0) victory(); return; }

  if (dr.t <= 0) {
    if (dr.state === 'idle') {
      const next = ['breath', 'rear', 'tail', 'rear'][dr.cycle++ % 4];
      dr.state = next;
      if (next === 'breath') { dr.t = 2.6; dr.low = Math.random() < .5; note(dr.low ? 'LOW FIRE: JUMP!' : 'HIGH FIRE: DUCK!'); SFX.roar(); }
      if (next === 'tail') { dr.t = 1.8; dr.waves.push({ x: 300, delay: .7 }); if (rage) dr.waves.push({ x: 300, delay: 1.5 }); note('TAIL: JUMP!'); }
      if (next === 'rear') { dr.t = 3.6; dr.spit = 1.1; note('NOW! The gap in its belly!'); }
    } else { dr.state = 'idle'; dr.t = 1.1; }
  }
  dr.rear += ((dr.state === 'rear' ? 1 : 0) - dr.rear) * Math.min(1, dt * 6);

  if (dr.state === 'breath' && dr.t < 1.9 && dr.t > .3) {
    dr.spit -= dt;
    if (dr.spit <= 0) { dr.spit = .09; SFX.fire(); dr.fire.push({ x: 300, y: dr.low ? FLOOR - 8 : FLOOR - 29, vx: -250 * spd, vy: rnd(-3, 3), r: 5 }); }
  }
  if (dr.state === 'rear') {                    // embers keep Robin moving while he aims
    dr.spit -= dt;
    if (dr.spit <= 0) { dr.spit = rage ? .75 : 1.15; SFX.fire(); const T = 1.1; dr.fire.push({ x: 320, y: 70, vx: (P.x - 320) / T, vy: (FLOOR - 10 - 70 - 150 * T * T) / T, g: 300, r: 6 }); }
  }

  const hb = hurtBox();
  for (const f of dr.fire) {
    f.x += f.vx * dt; f.y += f.vy * dt; if (f.g) f.vy += f.g * dt;
    if (overlap(hb, { x: f.x - f.r + 2, y: f.y - f.r + 2, w: f.r * 2 - 4, h: f.r * 2 - 4 })) { damage(2, f.x, true); f.dead = true; }
    if (f.y > FLOOR || f.x < -10) f.dead = true;
  }
  for (const w of dr.waves) {
    if (w.delay > 0) { w.delay -= dt; continue; }
    w.x -= 210 * spd * dt;
    if (overlap(hb, { x: w.x - 8, y: FLOOR - 12, w: 16, h: 12 })) damage(2, w.x, false);
    if (w.x < -20) w.dead = true;
  }
  for (const a of dr.arrows) {
    for (let i = 0; i < 4 && !a.dead; i++) {     // small steps so fast arrows cannot skip the gap
      const s = dt / 4; a.vy += 300 * s; a.x += a.vx * s; a.y += a.vy * s;
      if (dr.rear > .6 && Math.hypot(a.x - CHINK.x, a.y - CHINK.y) < 13) {
        a.dead = true; dr.hp--; SFX.roar(); SFX.hit(); note('A TRUE SHOT!');
        dr.state = 'idle'; dr.t = 1; dr.fire = [];
        if (dr.hp <= 0) { dr.won = true; dr.t = 2.5; dr.waves = []; note('THE WYRM FALLS!'); }
      } else if (dragonHit(a.x, a.y)) { a.dead = true; SFX.clink(); note('The scales turn it aside'); }
      if (a.y > FLOOR || a.x > W + 20 || a.x < -20) a.dead = true;
    }
  }
  dr.fire = dr.fire.filter(f => !f.dead); dr.arrows = dr.arrows.filter(a => !a.dead); dr.waves = dr.waves.filter(w => !w.dead);

  dr.vialT -= dt;
  if (!dr.vial && dr.vialT <= 0 && (S.shield < 65 || P.hp < P.maxHp / 2)) dr.vial = { x: rnd(150, 270), life: 8 };
  if (dr.vial) {
    dr.vial.life -= dt;
    if (Math.abs(dr.vial.x - P.x) < 14 && P.y > FLOOR - 24) { S.shield = 100; P.hp = Math.min(P.maxHp, P.hp + 4); SFX.get(); note('Shield restored!'); dr.vial = null; dr.vialT = 9; }
    else if (dr.vial.life <= 0) { dr.vial = null; dr.vialT = 5; }
  }
  if (dr.shots <= 0 && !dr.arrows.length) { dr.resupply += dt; if (dr.resupply > 2.5) { dr.shots = 12; dr.resupply = 0; SFX.get(); note('Friar Tuck throws you more arrows!'); } }
}
function dragonHit(x, y) {
  const lift = dr.rear * 28;
  return ((x - 385) / 55) ** 2 + ((y - (170 - lift)) / (42 + lift / 3)) ** 2 < 1 || Math.hypot(x - 320, y - (112 - lift * 1.6)) < 24;
}
function drawDragon(t) {
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#140a1e'); grd.addColorStop(1, '#5a2418');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  circle(60, 45, 16, '#f0e6c0');
  for (let x = 0; x < W; x += 40) { box(x, 92, 26, 16, '#2a2230'); box(x, 106, 40, 116, '#2a2230'); }
  for (let y = 120; y < FLOOR; y += 14) line(0, y, W, y, '#1d1722');
  box(0, FLOOR, W, H - FLOOR, '#4a4450'); for (let x = 0; x < W; x += 32) line(x, FLOOR, x, H, '#332e3a', 2);

  const lift = dr.rear * 28, breathe = Math.sin(t * 2.5) * 2;
  g.save(); if (dr.won) { g.translate(0, (2.5 - dr.t) * 22); g.globalAlpha = Math.max(0, dr.t / 2.5); }
  poly([[420, 190], [478, 212], [465, 222], [405, 210]], '#4b5a3c');                               // tail
  poly([[380, 150 - lift], [440, 40 - lift + breathe], [455, 100 - lift], [478, 90 - lift], [440, 165 - lift]], '#5a2f35');  // wing
  g.fillStyle = '#56703f'; g.beginPath(); g.ellipse(385, 170 - lift, 55, 42 + lift / 3, 0, 0, 7); g.fill();
  g.fillStyle = '#c9b56b'; g.beginPath(); g.ellipse(360, 180 - lift, 28, 32 + lift / 3, -.35, 0, 7); g.fill();
  for (let i = 0; i < 6; i++) line(336, 160 - lift + i * 9, 376, 168 - lift + i * 9, '#a38f4c');
  box(352, 196 - lift / 2, 16, 26 + lift / 2, '#465c33'); box(400, 195, 18, 27, '#465c33');
  const hx = 320 + (dr.state === 'breath' && dr.t < 1.9 ? -8 : 0), hy = dr.state === 'breath' ? (dr.low ? 196 : 180) : 112 - lift * 1.6 + breathe;
  g.strokeStyle = '#56703f'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(368, 148 - lift); g.quadraticCurveTo(350, hy - 30, hx + 8, hy); g.stroke(); g.lineCap = 'butt';
  circle(hx, hy, 17, '#63804a'); poly([[hx - 8, hy - 8], [hx - 34, hy + 2], [hx - 8, hy + 8]], '#63804a');
  poly([[hx + 4, hy - 14], [hx + 20, hy - 30], [hx + 14, hy - 9]], '#e8dcb0');
  circle(hx - 6, hy - 4, 3, dr.hp <= 4 ? '#ff3020' : '#ffd020');
  if (dr.state === 'breath' && dr.t > 1.9) circle(hx - 30, hy + 4, 4 + (2.6 - dr.t) * 8, 'rgba(255,150,30,.8)');
  if (dr.rear > .6 && !dr.won) {
    const pulse = 8 + Math.sin(t * 10) * 2;
    circle(CHINK.x, CHINK.y, pulse + 3, 'rgba(255,230,120,.35)'); circle(CHINK.x, CHINK.y, pulse - 1, '#b3261e'); circle(CHINK.x, CHINK.y, 3, '#ffdf6a');
  }
  g.restore();
  box(428, 90, 52, 8, '#6a6070'); drawMiriam(456, 90, t);                  // Miriam, caged on her ledge
  if (!dr.won) { box(438, 54, 37, 4, '#8a8a92'); for (let i = 0; i < 4; i++) line(440 + i * 11, 56, 440 + i * 11, 90, '#b0b0ba', 1.5); }

  if (dr.vial) drawPickup('vial', dr.vial.x, FLOOR, t);
  for (const w of dr.waves) if (w.delay <= 0) { poly([[w.x - 12, FLOOR], [w.x, FLOOR - 14], [w.x + 12, FLOOR]], '#6b8a4a'); box(w.x + 8, FLOOR - 4, 14, 4, '#caa'); }
  for (const f of dr.fire) { circle(f.x, f.y, f.r + 2, '#e2571e'); circle(f.x, f.y, f.r - 2, '#ffd54a'); }
  if (P.inv <= 0 || Math.floor(t * 20) % 2) drawRobin(P, t);
  drawShieldAura(P, S.shield, t);
  for (const a of dr.arrows) drawArrow(a.x, a.y, Math.atan2(a.vy, a.vx));

  for (const p of pointers.values()) if (p.mode === 'aim') {
    const a = aimVector(p); if (a.len < 10) continue;
    const ox = P.x + 4, oy = P.y - (P.crouch ? 12 : 20);
    line(p.sx, p.sy, p.x, p.y, 'rgba(255,255,255,.3)'); circle(p.x, p.y, 7, 'rgba(255,255,255,.25)');
    drawArrow(ox, oy, Math.atan2(a.vy, a.vx));
    for (let i = 1; i <= 9; i++) { const s = i * .045; circle(ox + a.vx * s, oy + a.vy * s + 150 * s * s, 1.6, `rgba(255,255,255,${1 - i / 11})`); }
  }
  hud();
  text('Silver arrows: ' + dr.shots, W / 2, 34, 9, '#e8f6ff');
  text('ASHEN WYRM', 400, 10, 9, '#ffb0a0'); box(350, 17, 100, 6, '#300'); box(350, 17, Math.max(0, dr.hp) * 12.5, 6, '#e33');
  if (dr.msgT > 0) text(dr.msg, W / 2, 52, 14, '#ffe070');
}
