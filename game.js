// Scenes, Robin, enemies and the travel map.
let scene = 'title', L = null, levelNo = 0, cam = 0, clock = 0, dialog = [], dialogDone = null, dialogAge = 0, banner = '', bannerT = 0, winT = 0, holdFor = .25;
const SAVE = 'greenwood-save';
const fresh = () => ({ done: 0, shield: 0, hasShield: false, bow: false, xp: 0, rank: 0, life: 0, str: 0, end: 0 });
let S = fresh();
try { Object.assign(S, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch (_) {}
function save() { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch (_) {} }

const P = { x: 40, y: FLOOR, vx: 0, vy: 0, w: 12, face: 1, ground: true, crouch: false, attack: 0, cool: 0, hp: 16, maxHp: 16, inv: 0, moving: false, safeX: 40, bow: false };
let enemies = [], shots = [], items = [], allies = [], boss = null, bossOn = false, cleared = false;

function say(lines, done, hold = .25) { holdFor = hold; dialog = lines.slice(); dialogDone = done || null; dialogAge = 0; }
function advance() {
  if (dialogAge < holdFor) return;
  dialog.shift(); dialogAge = 0;
  if (!dialog.length && dialogDone) { const d = dialogDone; dialogDone = null; d(); }
}

function startLevel(n, retry) {
  levelNo = n; L = LEVELS[n]; scene = 'play'; setSong(L.song);
  P.maxHp = maxLife();
  Object.assign(P, { x: 40, y: FLOOR, vx: 0, vy: 0, hp: P.maxHp, inv: 0, face: 1, safeX: 40, attack: 0, bow: false, crouch: false, ground: true });
  cam = touchSeen ? -130 : 0; winT = 0; shots = []; boss = null; bossOn = false; cleared = false; dialog = [];
  S.shield = S.hasShield ? 100 : 0;
  enemies = L.enemies.map(([type, x]) => makeEnemy(type, x));
  items = L.items.map(([k, x, y]) => ({ k, x, y }));
  allies = L.allies.map(([who, x, lines, gift]) => ({ who, x, lines, gift, met: false }));
  banner = `Level ${n + 1}: ${L.name}`; bannerT = 2.5;
  briefing = null; if (!retry) openBrief(true);
}
function makeEnemy(type, x) {
  const d = { toad: [2, 16, 16], imp: [2, 12, 28], bat: [1, 16, 10], knight: [4, 16, 38], boar: [1, 44, 36], guy: [1, 16, 40], sheriff: [1, 18, 42] }[type];
  return { type, x, y: type === 'bat' ? 130 : FLOOR, home: x, vx: 0, vy: 0, hp: d[0], w: d[1], h: d[2], face: -1, flash: 0, cool: rnd(.8, 2), strike: 0, guard: 'high', guardT: 1.5, ground: true, state: 'walk', stateT: 1.5, aimLow: false, moving: false };
}

function hurtBox() { const h = P.crouch ? 22 : 33; return { x: P.x - P.w / 2, y: P.y - h, w: P.w, h }; }
function damage(n, fromX, fire) {
  if (P.inv > 0 || (scene === 'dragon' && dr.won)) return;
  if (S.shield > 0) {                            // the magic shield soaks less and less as it dims
    n = Math.max(fire ? 0 : 1, Math.round(n * (1 - .8 * S.shield / 100)));
    S.shield = Math.max(0, S.shield - (fire ? 12 : 9) * (1 - .2 * S.end));
    SFX.clink();
  }
  P.hp -= n; P.inv = 1.1;
  if (n) SFX.hurt();
  P.x += (P.x < fromX ? -10 : 10);
  if (P.hp <= 0) fall();
}
function fall() {
  if (scene === 'dragon') say(["Robin falls... but the men of Sherwood drag him clear. Catch your breath and try again."], () => startDragon(true));
  else say(["Robin falls... but he rises again. Try once more."], () => startLevel(levelNo, true));
  P.hp = 0;
}

function movePlayer(dt, c, ground, plats, minX, maxX) {
  P.inv -= dt; P.attack -= dt; P.cool -= dt;
  P.crouch = c.down && P.ground;
  let dir = (c.right ? 1 : 0) - (c.left ? 1 : 0);
  if (dir) P.face = dir; else if (c.face && P.cool <= 0) P.face = c.face;
  P.moving = !!dir && !P.crouch;
  P.vx = P.moving && !(P.attack > 0 && P.ground) ? dir * 105 : 0;
  if (presses.includes('jump') || (c.jump && P.ground)) { if (P.ground) { P.vy = -325; P.ground = false; P.crouch = false; SFX.jump(); } }
  const oy = P.y;
  P.x = clamp(P.x + P.vx * dt, minX, maxX);
  P.vy = Math.min(480, P.vy + 850 * dt); P.y += P.vy * dt; P.ground = false;
  if (P.vy >= 0) {
    for (const [x, top, w] of plats) if (oy <= top + 1 && P.y >= top && P.x + 5 > x && P.x - 5 < x + w) { P.y = top; P.vy = 0; P.ground = true; }
    if (oy <= FLOOR + 1 && P.y >= FLOOR && ground.some(([a, b]) => P.x + 4 > a && P.x - 4 < b)) { P.y = FLOOR; P.vy = 0; P.ground = true; }
  }
}

function strikeBox() { return { x: P.face > 0 ? P.x + 6 : P.x - 32, y: P.y - (P.crouch ? 13 : 24), w: 26, h: 8 }; }
function gainXp(n) {
  S.xp += n;
  if (S.xp >= (S.rank + 1) * 60) { S.xp = 0; S.rank++; chooseAge = 0; SFX.get(); }
}
const bodyBox = e => ({ x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h });

function updateEnemy(e, dt) {
  e.flash -= dt; e.cool -= dt; e.strike -= dt;
  const dx = P.x - e.x, dist = Math.abs(dx);
  if (dist > 330 && e !== boss) return;
  e.moving = false;
  if (e.type === 'toad') {
    if (e.ground) { e.face = Math.sign(dx) || 1; if (e.cool <= 0 && dist < 180) { e.vy = -260; e.vx = e.face * 70; e.ground = false; e.cool = rnd(1, 1.8); } }
    else { e.vy += 850 * dt; const nx = e.x + e.vx * dt; if (L.ground.some(([a, b]) => nx > a + 6 && nx < b - 6)) e.x = nx; e.y += e.vy * dt; if (e.y >= FLOOR) { e.y = FLOOR; e.ground = true; } }
  } else if (e.type === 'imp') {
    e.face = Math.sign(dx) || 1;
    if (e.cool <= 0 && dist < 240) { shots.push({ x: e.x + e.face * 10, y: e.y - (e.aimLow ? 8 : 26), vx: e.face * 85 }); e.cool = rnd(2.8, 3.6); e.aimLow = Math.random() < .5; }
  } else if (e.type === 'bat') {
    e.face = Math.sign(dx) || 1;
    if (dist < 170) { e.x += e.face * 45 * dt; e.y += clamp(P.y - 16 - e.y, -1, 1) * 40 * dt; }
    e.y += Math.sin(clock * 5 + e.home) * 45 * dt;
  } else if (e.type === 'boar') {
    e.stateT -= dt;
    if (e.state === 'walk') { e.face = Math.sign(dx) || 1; if (e.stateT <= 0) { e.state = 'charge'; e.stateT = 3; SFX.roar(); } }
    else if (e.state === 'charge') { e.x += e.face * 190 * dt; e.moving = true; if (e.x < L.arena + 30 || e.x > L.length - 30) { e.x = clamp(e.x, L.arena + 30, L.length - 30); e.state = 'stun'; e.stateT = 1.8; SFX.hit(); } }
    else if (e.stateT <= 0) { e.state = 'walk'; e.stateT = 1; }
  } else {
    const boss_ = e.type !== 'knight', speed = e.type === 'guy' ? 68 : e.type === 'sheriff' ? 55 : 34;
    e.face = Math.sign(dx) || 1;
    e.guardT -= dt;
    if (e.guardT <= 0) { e.guard = P.crouch && Math.random() < .7 ? 'low' : Math.random() < .5 ? 'high' : 'low'; e.guardT = boss_ ? rnd(.8, 1.5) : rnd(1.5, 2.5); }
    if (dist > 30 && dist < 220) { const nx = e.x + e.face * speed * dt; if (L.ground.some(([a, b]) => nx > a + 8 && nx < b - 8)) { e.x = nx; e.moving = true; } }
    if (dist < 40 && e.cool <= 0) { e.strike = .25; e.cool = boss_ ? 1.3 : 1.8; if (Math.abs(P.y - e.y) < 30) { const low = e.guard === 'high', blocked = P.attack <= 0 && P.face === -e.face && P.crouch === low && P.ground; if (blocked) SFX.clink(); else damage(boss_ ? 3 : 2, e.x, false); } }
    if (e.type === 'sheriff' && dist > 70 && e.cool <= 0) { shots.push({ x: e.x + e.face * 12, y: e.y - (e.aimLow ? 8 : 26), vx: e.face * 120 }); e.cool = 2.4; e.aimLow = Math.random() < .5; }
    if (e.type === 'guy') { if (e.ground && dist < 90 && Math.random() < dt * .5) { e.vy = -250; e.ground = false; } if (!e.ground) { e.vy += 850 * dt; e.y += e.vy * dt; if (e.y >= FLOOR) { e.y = FLOOR; e.ground = true; } } }
  }
  if (e === boss) e.x = clamp(e.x, L.arena + 20, L.length - 20);
}

function hitEnemy(e) {
  if (e.flash > 0) return;
  if ((e.type === 'knight' || e.type === 'guy' || e.type === 'sheriff') && P.face === -e.face) {
    const low = P.crouch;
    if ((e.guard === 'low') === low) { SFX.clink(); e.flash = .25; return; }
  }
  const power = e.type === 'boar' && e.state !== 'stun' ? .5 : 1;
  e.hp -= power * (1 + S.str * .25); e.flash = .35; SFX.hit();
  if (e !== boss) e.x += P.face * 8;
  if (e.hp <= 0) {
    e.dead = true; gainXp(e === boss ? 60 : e.type === 'knight' ? 20 : 8);
    if (e === boss) { cleared = true; shots = []; winT = 1.5; P.inv = 9; banner = L.bossName + ' is beaten!'; bannerT = 1.5; }
    else if (Math.random() < .2) items.push({ k: 'heart', x: e.x, y: FLOOR });
  }
}

function collect(it) {
  it.dead = true; SFX.get();
  if (it.k === 'heart') { P.hp = Math.min(P.maxHp, P.hp + 6); return; }
  if (it.k === 'vial') { if (S.hasShield) S.shield = 100; P.hp = Math.min(P.maxHp, P.hp + 2); banner = 'Shield restored'; bannerT = 1.5; return; }
  if (it.k === 'shield') { S.hasShield = true; S.shield = 100; }
  if (it.k === 'bow') S.bow = true;
  S.done = Math.max(S.done, levelNo + 1); save();
  const prize = { shield: 'THE MAGIC SHIELD', bow: "MERLIN'S LONGBOW", key: 'THE TOWER KEY' }[it.k];
  const next = levelNo === 2 ? 'The dragon tower is next.' : `Level ${levelNo + 2} is now open.`;
  say([`YOU WON ${prize}! ${next}`, ...L.after], () => { if (levelNo === 2) startDragon(); else { scene = 'map'; setSong('title'); } }, 1);
}

function updatePlay(dt) {
  if (presses.includes('map')) { save(); scene = 'map'; setSong('title'); return; }
  const lock = bossOn && !cleared;
  const c = readControls(P.x - cam, P.y);
  movePlayer(dt, c, L.ground, L.plats, lock ? L.arena + 8 : 8, L.length - 8);
  if (P.y > H + 40) { P.hp -= 2; SFX.hurt(); P.x = P.safeX; P.y = FLOOR; P.vy = 0; P.inv = 1.5; if (P.hp <= 0) return fall(); }
  if (P.ground && P.y === FLOOR && L.ground.some(([a, b]) => P.x > a + 30 && P.x < b - 30)) P.safeX = P.x;
  if (presses.includes('attack') && P.cool <= 0) { P.attack = .18; P.cool = .3; SFX.swing(); }

  if (!bossOn && P.x > L.arena + 40) {
    bossOn = true; boss = makeEnemy(L.boss, L.length - 80); boss.hp = L.bossHp; enemies.push(boss); banner = L.bossName; bannerT = 2.5; SFX.roar();
  }
  if (winT > 0 && (winT -= dt) <= 0) return collect({ k: L.reward });
  for (const a of allies) if (!a.met && Math.abs(P.x - a.x) < 40) {
    a.met = true;
    if (a.gift === 'heal') P.hp = P.maxHp;
    say(a.lines, a.gift === 'arrows' ? () => { SFX.get(); banner = 'Received: holy silver arrows'; bannerT = 2.5; } : null);
  }
  for (const e of enemies) {
    updateEnemy(e, dt);
    if (P.attack > 0 && overlap(strikeBox(), bodyBox(e))) hitEnemy(e);
    if (!e.dead && overlap(hurtBox(), bodyBox(e)) && !(e.type === 'boar' && e.state === 'stun')) damage(e === boss ? 3 : 2, e.x, false);
    if (scene !== 'play' || dialog.length) break;
  }
  for (const s of shots) {
    s.x += s.vx * dt;
    if (P.attack > 0 && overlap(strikeBox(), { x: s.x - 5, y: s.y - 3, w: 10, h: 6 })) { s.dead = true; SFX.clink(); }
    else if (overlap(hurtBox(), { x: s.x - 4, y: s.y - 2, w: 8, h: 4 })) {
      const low = s.y > P.y - 16, facing = P.face === -Math.sign(s.vx);
      if (facing && P.attack <= 0 && low === P.crouch) SFX.clink(); else damage(2, s.x, false);
      s.dead = true;
    }
    if (Math.abs(s.x - P.x) > 400) s.dead = true;
  }
  for (const it of items) if (Math.abs(it.x - P.x) < 14 && Math.abs(it.y - P.y) < 26) { collect(it); if (dialog.length) break; }
  enemies = enemies.filter(e => !e.dead); shots = shots.filter(s => !s.dead); items = items.filter(i => !i.dead);
  const want = lock ? L.arena : clamp(P.x - W * .42, touchSeen ? -130 : 0, L.length - W);
  cam += (want - cam) * Math.min(1, dt * 8);
}

function hud() {
  text('ROBIN', 8, 10, 9, '#fff', 'left'); box(46, 7, P.maxHp * 4 + 2, 8, '#000'); box(47, 8, Math.max(0, P.hp) * 4, 6, '#e33');
  if (S.hasShield) { text('SHIELD', 8, 22, 9, '#9fdcff', 'left'); box(52, 19, 62, 8, '#000'); box(53, 20, Math.round(S.shield * .6), 6, '#4ab3ff'); }
  text(`Rank ${S.rank + 1}   XP ${S.xp}/${(S.rank + 1) * 60}   Life +${S.life}  Strength +${S.str}  Endurance +${S.end}`, 8, 34, 8, '#ffe070', 'left');
}

function drawPlay() {
  const t = clock;
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, L.sky[0]); grd.addColorStop(1, L.sky[1]);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (const [par, col, gap, base] of [[.25, L.far, 90, 190], [.5, L.near, 130, 215]]) {
    for (let i = -1; i < W / gap + 2; i++) {
      const x = i * gap - (cam * par) % gap, k = (i + Math.floor(cam * par / gap)) % 3, h = 60 + ((k + 3) % 3) * 18;
      if (L.deco === 'trees') { box(x + 18, base - h * .5, 10, h, col); circle(x + 23, base - h * .65, 34, col); circle(x + 2, base - h * .45, 22, col); }
      else if (L.deco === 'rocks') { poly([[x - 20, FLOOR], [x + 25, base - h], [x + 70, FLOOR]], col); poly([[x + 40, 0], [x + 55, h * .9 - 20], [x + 70, 0]], col); }
      else { box(x, base - h, 46, FLOOR - base + h, col); for (let j = 0; j < 46; j += 12) box(x + j, base - h - 8, 7, 8, col); box(x + 18, base - h + 16, 9, 14, par > .3 ? '#ffb84a' : col); }
    }
  }
  g.save(); g.translate(-Math.round(cam), 0);
  if (levelNo === 1) for (let x = Math.floor(cam / 16) * 16; x < cam + W + 16; x += 16) box(x, 250 + Math.sin(t * 2 + x) * 2, 16, 24, '#2f5a48');
  for (let [a, b] of L.ground) { if (a === 0) a = -140; box(a, FLOOR, b - a, H - FLOOR, L.dirt); box(a, FLOOR, b - a, 5, L.top); for (let x = a + 8; x < b - 4; x += 26) box(x, FLOOR + 14 + (x % 3) * 9, 6, 3, 'rgba(0,0,0,.25)'); }
  for (const [x, y, w] of L.plats) { box(x, y, w, 10, L.dirt); box(x, y, w, 4, L.top); }
  for (const a of allies) drawAlly(a.who, a.x, FLOOR, t);
  for (const it of items) drawPickup(it.k, it.x, it.y, t);
  for (const e of enemies) {
    drawEnemy(e, t);
    if (e.cool < 1 && (e.type === 'imp' || e.type === 'sheriff') && Math.abs(P.x - e.x) < 240) text(e.aimLow ? '▼ LOW' : '▲ HIGH', e.x, e.y - e.h - 14, 10, e.aimLow ? '#ffb060' : '#fff27a');
  }
  for (const s of shots) { box(s.x - 6, s.y - 1, 12, 2, '#f5e6a0'); box(s.vx > 0 ? s.x + 4 : s.x - 7, s.y - 2, 3, 4, '#3a5'); }
  if (P.inv <= 0 || Math.floor(t * 20) % 2) drawRobin(P, t);
  drawShieldAura(P, S.shield, t);
  g.restore();
  hud();
  if (boss && !cleared) { text(L.bossName, 380, 10, 9, '#ffb0a0'); box(330, 17, 100, 6, '#300'); box(330, 17, Math.max(0, boss.hp / L.bossHp) * 100, 6, '#e33'); }
  if (bannerT > 0) text(banner, W / 2, 56, 15, '#ffe070');
}

// Each new rank earns one upgrade, chosen by the player.
const maxLife = () => 16 + S.life * 4;
const UPGRADES = [
  { k: 'life', name: 'Life', note: 'Longer life bar', max: 99 },
  { k: 'str', name: 'Strength', note: 'Harder sword blows', max: 4 },
  { k: 'end', name: 'Endurance', note: 'Magic shield lasts longer', max: 3 },
];
let chooseAge = 0;
const owed = () => S.rank - S.life - S.str - S.end;
const choosing = () => !dialog.length && (scene === 'play' || scene === 'map') && owed() > 0;
const cardX = i => 40 + i * 140;
function updateChoice(dt) {
  chooseAge += dt;
  if (chooseAge < .8) return;                      // so fight taps do not pick by accident
  UPGRADES.forEach((u, i) => {
    const picked = presses.includes('pick' + (i + 1)) || taps.some(t => t.x > cardX(i) && t.x < cardX(i) + 120 && t.y > 100 && t.y < 190);
    if (!picked || owed() <= 0 || S[u.k] >= u.max) return;
    S[u.k]++; chooseAge = 0; SFX.get(); save();
    P.maxHp = maxLife(); P.hp = P.maxHp; P.inv = Math.max(P.inv, 1.5);
  });
}
function drawChoice() {
  box(0, 0, W, H, 'rgba(0,0,0,.7)');
  text('NEW RANK! Choose one', W / 2, 70, 20, '#ffe070');
  UPGRADES.forEach((u, i) => {
    const x = cardX(i), full = S[u.k] >= u.max;
    box(x, 100, 120, 90, full ? '#333' : '#2f5a34'); g.strokeStyle = '#caa45a'; g.lineWidth = 2; g.strokeRect(x, 100, 120, 90);
    text(u.name, x + 60, 122, 15); text(full ? 'Full' : u.note, x + 60, 146, 8.5, '#e8dcb0');
    text('now +' + S[u.k], x + 60, 170, 10, '#9fdcff');
  });
  text(touchSeen ? 'Tap your choice' : 'Click your choice, or press 1, 2 or 3', W / 2, 212, 11);
}

// Briefing card: shown when a level opens, and again from the ? button.
const BRIEFS = [
  { title: 'Level 1: Sherwood Forest', goal: 'Cross the forest and beat the Bramble Boar.',
    win: [['shield', 'Magic Shield: yours when the boar falls'], ['heart', 'Hearts: walk over them to heal'], ['ally', 'Yellow ! : walk up to a friend for help']],
    def: ['High dart: stand and face it', 'Low dart: duck or jump', 'A sword swing knocks darts down', 'Boar: jump its charge, then strike', 'while it sees stars'] },
  { title: 'Level 2: Caves and Marsh', goal: 'Beat Sir Guy and win back the longbow.',
    win: [['bow', "Merlin's Longbow: yours when Guy falls"], ['vial', 'Blue vial: walk over it to fill the shield'], ['heart', 'Hearts: walk over them to heal']],
    def: ['Magic shield covers you by itself', 'but weakens with every hit', 'Enemy shield high: duck and stab', 'Enemy shield low: stand and strike', 'Jump the gaps over the water'] },
  { title: 'Level 3: Nottingham Castle', goal: 'Beat the Sheriff and take the tower key.',
    win: [['key', 'Tower Key: yours when the Sheriff falls'], ['ally', 'Friar Tuck: silver arrows near the end'], ['vial', 'Blue vial: fills the magic shield'], ['heart', 'Hearts: walk over them to heal']],
    def: ['High dart: stand and face it', 'Low dart: duck or jump', 'Enemy shield high: duck and stab', 'Enemy shield low: stand and strike', 'Look for vials up on ledges'] },
  { title: 'The Dragon Tower', goal: 'Hit the gap in its belly 8 times. Free Miriam!',
    win: [['bow', 'Drag back from Robin, let go to shoot'], ['vial', 'Blue vial: run over it to fill the shield'], ['ally', 'Out of arrows? Tuck throws more']],
    def: ['Shoot only when it rears up', 'High fire: duck', 'Low fire: jump', 'Tail wave: jump', 'Keep moving from falling embers'] },
];
let briefing = null, briefAge = 0, briefFirst = false;
function openBrief(first) { briefing = scene === 'dragon' ? 3 : levelNo; briefAge = 0; briefFirst = first; }
const HELP = { x: 465, y: 14 };
function updateBrief(dt) {
  briefAge += dt;
  if (briefAge < .6) return;
  const hit = (x, w) => taps.some(t => t.x > x && t.x < x + w && t.y > 232 && t.y < 262);
  if (hit(30, 90)) { briefing = null; dialog = []; dialogDone = null; save(); scene = 'map'; setSong('title'); }
  else if (hit(180, 120) || presses.some(p => p === 'ok' || p === 'jump' || p === 'attack' || p === 'help')) briefing = null;
}
function drawBrief() {
  const b = BRIEFS[briefing];
  box(0, 0, W, H, 'rgba(12,9,4,.96)'); g.strokeStyle = '#caa45a'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10);
  text(b.title, W / 2, 20, 16, '#ffe070');
  text('Objective: ' + b.goal, W / 2, 40, 11);
  text('REWARDS AND PICKUPS', 20, 62, 10, '#9fdcff', 'left');
  b.win.forEach(([k, s], i) => {
    const y = 86 + i * 28;
    if (k === 'ally') { box(29, y - 9, 4, 10, '#ffd54a'); box(29, y + 4, 4, 4, '#ffd54a'); } else drawPickup(k, 31, y + 8, 0);
    text(s, 46, y, 9, '#fff', 'left');
  });
  text('STAYING ALIVE', 272, 62, 10, '#ffb0a0', 'left');
  b.def.forEach((s, i) => text(s, 272, 80 + i * 17, 10, '#fff', 'left'));
  text('Earn XP by winning fights. Each new rank: choose Life, Strength or Endurance.', W / 2, 190, 9, '#ffe070');
  text('CONTROLS', W / 2, 206, 9, '#9fdcff');
  text(touchSeen ? '◀ ▶ move   ▲ jump   ▼ duck   ⚔ strike   ? this menu'
    : 'Hold to walk · point high to jump, low to duck · right-click to strike · H this menu', W / 2, 220, 9.5);
  for (const [x, w, label, c] of [[30, 90, 'Map', '#5a4a2a'], [180, 120, briefFirst ? 'Start' : 'Resume', '#2f6a34']]) {
    box(x, 232, w, 30, c); g.strokeStyle = '#caa45a'; g.strokeRect(x, 232, w, 30); text(label, x + w / 2, 247, 13);
  }
}

const NODES = [{ x: 90, y: 175 }, { x: 240, y: 120 }, { x: 390, y: 80 }];
function updateMap() {
  for (const t of taps) NODES.forEach((n, i) => { if (i <= S.done && Math.hypot(t.x - n.x, t.y - n.y) < 34) startLevel(i); });
  if (presses.includes('ok') || presses.includes('attack')) startLevel(Math.min(S.done, 2));
  if (scene === 'map') for (const t of taps) {
    if (S.done >= 3 && Math.hypot(t.x - 440, t.y - 130) < 30) startDragon();
    if (t.x < 110 && t.y > 240) { S = fresh(); save(); scene = 'title'; }
  }
}
function drawMap() {
  box(0, 0, W, H, '#d8c48f'); g.strokeStyle = '#7a5a2a'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12);
  for (let i = 0; i < 26; i++) { const x = 30 + (i * 97) % 200, y = 60 + (i * 53) % 90; poly([[x - 7, y], [x, y - 14], [x + 7, y]], '#6b8a3a'); }
  g.setLineDash([6, 6]); line(90, 175, 240, 120, '#7a3a1a', 3); line(240, 120, 390, 80, '#7a3a1a', 3); g.setLineDash([]);
  text('The Road to Nottingham', W / 2, 28, 18, '#5a2a0a');
  NODES.forEach((n, i) => {
    const open = i <= S.done;
    circle(n.x, n.y, 18, i < S.done ? '#3a7a3a' : open ? '#b3261e' : '#8a8070');
    text(i < S.done ? '✓' : open ? String(i + 1) : '?', n.x, n.y, 16);
    text(LEVELS[i].name, n.x, n.y + 30, 10, '#fff');
  });
  if (S.done < 3) drawRobin({ x: NODES[S.done].x - 28, y: NODES[S.done].y + 4, face: 1, attack: 0 }, clock);
  else { circle(440, 130, 20, '#8a1c12'); text('🐉', 440, 131, 20); text('Tower', 440, 160, 10); }
  text(touchSeen ? 'Tap a red circle to travel' : 'Click a red circle to travel  ·  Esc returns here', W / 2, 232, 11, '#fff');
  text('Start over', 52, 252, 9, '#f8e8c0');
  if (S.hasShield) drawPickup('shield', 420, 250, clock);
  if (S.bow) drawPickup('bow', 450, 250, clock);
}

function victory() {
  scene = 'end'; setSong('title'); SFX.get();
  say(["The Ashen Wyrm crashes to the stones. The bars fall away.",
    "Miriam: You took your time, Robin Hood. I had nearly talked it into letting me go.",
    "Alan-a-Dale: Now THAT will make a song!"]);
}

function drawTitle() {
  box(0, 0, W, H, '#16301c');
  for (let i = 0; i < 12; i++) { const x = i * 46; box(x + 14, 120, 8, 110, '#0d2012'); circle(x + 18, 110 + (i % 3) * 14, 32, '#0d2012'); }
  box(0, FLOOR, W, 60, '#2a1c10');
  text("ROBINHOODS ADVENTURE", W / 2, 54, 30, '#ffe070');
  text('A Robin Hood adventure', W / 2, 84, 13, '#cfeecb');
  drawRobin({ x: 160, y: FLOOR, face: 1, attack: 0, bow: true }, clock); drawMiriam(330, FLOOR, clock); drawAlly('john', 100, FLOOR, clock);
  text(touchSeen ? 'Tap to begin' : 'Click to begin', W / 2, 140, 16);
  text(touchSeen ? 'Turn your phone sideways' : 'Hold the mouse button to walk · point high to jump, low to duck · right-click to strike', W / 2, 244, 10, '#e8dcb0');
  if (!touchSeen) text('Keys: arrows or WASD move · J strikes · M mutes', W / 2, 258, 9, '#b8ac80');
}
function drawDialog() {
  const s = dialog[0];
  box(30, 62, 420, 90, 'rgba(20,14,6,.93)'); g.strokeStyle = '#caa45a'; g.lineWidth = 2; g.strokeRect(30, 62, 420, 90);
  g.font = 'bold 13px Georgia, serif';
  const lines = ['']; for (const w of s.split(' ')) { const tryLine = (lines[lines.length - 1] + ' ' + w).trim(); if (g.measureText(tryLine).width > 392) lines.push(w); else lines[lines.length - 1] = tryLine; }
  lines.forEach((l, i) => text(l, W / 2, 100 - (lines.length - 1) * 8 + i * 17, 13));
  text(touchSeen ? 'tap ▸' : 'click ▸', 428, 141, 9, '#ffe070');
}

let last = performance.now();
function step(dt) {
  clock += dt; bannerT -= dt;
  if (presses.includes('mute')) muted = !muted;
  const playing = scene === 'play' || scene === 'dragon';
  if (briefing !== null) updateBrief(dt);
  else if (playing && (presses.includes('help') || taps.some(t => Math.hypot(t.x - HELP.x, t.y - HELP.y) < 20))) { taps.forEach(t => { t.mode = 'used'; }); openBrief(false); }
  else if (dialog.length) {
    dialogAge += dt;
    if (taps.length || presses.some(p => p === 'ok' || p === 'jump' || p === 'attack')) { taps.forEach(t => { if (t.mode === 'free') t.mode = 'used'; }); advance(); }
  } else if (choosing()) updateChoice(dt);
  else if (scene === 'title') {
    setSong('title'); if (taps.length || presses.includes('ok') || presses.includes('attack') || presses.includes('jump')) scene = 'map';
  } else if (scene === 'map') updateMap();
  else if (scene === 'play') updatePlay(dt);
  else if (scene === 'dragon') updateDragon(dt);
  else if (scene === 'end' && (taps.length || presses.includes('ok'))) scene = 'map';
  presses = []; taps = [];
}
function draw() {
  if (scene === 'title') drawTitle();
  else if (scene === 'map') drawMap();
  else if (scene === 'play') drawPlay();
  else if (scene === 'dragon') drawDragon(clock);
  else { box(0, 0, W, H, '#f0a860'); box(0, FLOOR, W, 60, '#3a6a30'); circle(240, 90, 40, '#ffe9a0');
    drawRobin({ x: 214, y: FLOOR, face: 1, attack: 0 }, clock); drawMiriam(250, FLOOR, clock); drawAlly('john', 120, FLOOR, clock); drawAlly('tuck', 160, FLOOR, clock); drawAlly('scarlet', 320, FLOOR, clock); drawAlly('alan', 365, FLOOR, clock);
    text('THE END', W / 2, 36, 30, '#5a1a0a'); }
  if (touchSeen && (scene === 'play' || scene === 'dragon') && !dialog.length && !choosing() && briefing === null)
    for (const b of BUTTONS) { if (scene === 'dragon' && b.k === 'attack') continue; circle(b.x, b.y, b.r, 'rgba(255,255,255,.18)'); text(b.label, b.x, b.y, b.r * .8); }
  if ((scene === 'play' || scene === 'dragon') && briefing === null) { circle(HELP.x, HELP.y, 11, 'rgba(0,0,0,.5)'); text('?', HELP.x, HELP.y, 14, '#ffe070'); }
  if (briefing !== null) drawBrief();
  else if (dialog.length) drawDialog();
  else if (choosing()) drawChoice();
}
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000); last = now;
  step(dt); draw(); musicTick();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
