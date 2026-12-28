// All characters are drawn here. (x, y) is the middle of the feet; f is facing, 1 = right.
function flip(x, y, f, fn) { g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(f, 1); fn(); g.restore(); }

function drawRobin(p, t) {
  flip(p.x, p.y, p.face, () => {
    const c = p.crouch ? 9 : 0, step = p.moving && p.ground ? Math.sin(t * 16) * 4 : 0;
    box(-6 + step, -10, 4, 10, '#5b3a1e'); box(2 - step, -10, 4, 10, '#4a2e17');
    box(-7, -23 + c, 14, c ? 14 - 1 : 14, '#2f7d32'); box(-7, -13 + (c ? 2 : 0), 14, 2, '#3b2410');
    box(-10, -24 + c, 4, 12, '#7a4a20');                                   // quiver
    box(-4, -31 + c, 9, 8, '#e8b98a'); box(2, -28 + c, 2, 2, '#222');
    poly([[-7, -27 + c], [-4, -36 + c], [5, -35 + c], [9, -30 + c], [-4, -30 + c]], '#1f5e24');
    line(-3, -34 + c, -11, -42 + c, '#d33', 2);                             // feather
    if (p.attack > 0) {
      box(6, -20 + c, 5, 3, '#e8b98a'); box(10, -21 + c, 2, 6, '#c9a227'); box(12, -19 + c, 17, 2, '#e9eef2');
    } else if (p.bow) {
      g.strokeStyle = '#caa45a'; g.lineWidth = 2; g.beginPath(); g.arc(4, -18 + c, 10, -1.3, 1.3); g.stroke();
    } else {
      circle(8, -17 + c, 5, '#8a5a2b'); circle(8, -17 + c, 2, '#c9a227');    // buckler
    }
  });
}

function drawAlly(who, x, y, t) {
  const b = Math.sin(t * 2) > .6 ? 1 : 0;
  flip(x, y, -1, () => {
    if (who === 'john') {
      box(-8, -14, 6, 14, '#4a3018'); box(2, -14, 6, 14, '#4a3018'); box(-11, -36 + b, 22, 23, '#6b4a2a');
      box(-6, -47 + b, 12, 11, '#e0ac7e'); box(-6, -40 + b, 12, 6, '#7a3f14'); box(14, -52, 3, 52, '#a9793f');
    } else if (who === 'tuck') {
      box(-11, -28 + b, 22, 28 - b, '#6e4b2a'); circle(0, -13, 12, '#6e4b2a'); box(-11, -15, 22, 2, '#e8dcb0');
      box(-6, -38 + b, 12, 11, '#eab58c'); box(-7, -39 + b, 14, 3, '#5a3a20'); box(-3, -40 + b, 6, 2, '#eab58c');
    } else {
      const col = { scarlet: '#b3202a', much: '#b89a58', alan: '#3553a4' }[who];
      box(-5, -11, 4, 11, '#333'); box(1, -11, 4, 11, '#333'); box(-7, -25 + b, 14, 15, col);
      box(-4, -33 + b, 9, 8, '#e8b98a'); box(-5, -36 + b, 11, 4, col);
      if (who === 'alan') { circle(8, -16, 6, '#a8692a'); line(8, -16, 16, -30, '#a8692a', 2); }
    }
  });
  box(x - 2, y - (who === 'john' ? 62 : 52) + b * 2, 4, 7, '#ffd54a'); box(x - 2, y - (who === 'john' ? 53 : 43) + b * 2, 4, 3, '#ffd54a');
}

function drawMiriam(x, y, t) {
  const b = Math.sin(t * 3) * .8;
  poly([[x - 9, y], [x + 9, y], [x + 4, y - 20], [x - 4, y - 20]], '#8e44ad');
  box(x - 4, y - 27 + b, 8, 8, '#f0c49c'); box(x - 6, y - 29 + b, 12, 4, '#c0621c'); box(x - 6, y - 26 + b, 3, 12, '#c0621c');
  box(x - 4, y - 31 + b, 8, 2, '#ffd54a');
}

function drawEnemy(e, t) {
  const hurt = e.flash > 0 && Math.floor(t * 30) % 2;
  if (hurt) g.globalAlpha = .4;
  flip(e.x, e.y, e.face, () => {
    if (e.type === 'toad') {
      const s = e.ground ? 0 : 3;
      circle(0, -7 - s, 9, '#6b8e23'); box(-10, -6, 20, 6 - s, '#556b2f'); circle(4, -15 - s, 3, '#e6e36a'); circle(4, -15 - s, 1, '#000');
      box(3, -6 - s, 7, 2, '#3b1f1f');
    } else if (e.type === 'imp') {
      box(-5, -18, 10, 14, '#4f7a3a'); circle(0, -22, 7, '#6fa34e'); box(2, -24, 3, 3, '#ff5030');
      poly([[-7, -26], [-3, -34], [-1, -27]], '#2f4d22'); poly([[1, -28], [6, -35], [6, -25]], '#2f4d22');
      box(-4, -4, 3, 4, '#2f4d22'); box(2, -4, 3, 4, '#2f4d22');
      if (e.cool < .5) line(4, e.aimLow ? -8 : -20, 14, e.aimLow ? -8 : -20, '#f5e6a0', 2);
    } else if (e.type === 'bat') {
      const flap = Math.sin(t * 20) * 7;
      poly([[0, -6], [-15, -10 - flap], [-8, -3]], '#3d2b52'); poly([[0, -6], [15, -10 - flap], [8, -3]], '#3d2b52');
      circle(0, -6, 5, '#53396e'); box(1, -8, 2, 2, '#ff4');
    } else if (e.type === 'boar') {
      const stun = e.state === 'stun';
      circle(-4, -20, 19, '#5a4030'); circle(14, -17, 13, '#6b4c38'); box(22, -16, 9, 10, '#8a6350');
      poly([[24, -8], [34, -20], [29, -6]], '#f3ecd0'); box(17, -23, 3, 3, stun ? '#888' : '#f22');
      for (let i = -18; i < 8; i += 6) poly([[i, -35], [i + 3, -46], [i + 7, -36]], '#3f6b2a');
      const s = e.state === 'charge' ? Math.sin(t * 30) * 4 : 0;
      box(-16 + s, -6, 6, 6, '#2b1d14'); box(8 - s, -6, 6, 6, '#2b1d14');
      if (stun) text('✶ ✶', 8, -44, 10, '#ff5');
    } else {                                              // knight, guy, sheriff
      const col = { knight: ['#7f8c99', '#55606b'], guy: ['#2b2b33', '#111'], sheriff: ['#7b1f2b', '#4d0f18'] }[e.type];
      const s = Math.sin(t * 8) * 3 * (e.moving ? 1 : 0);
      box(-7 + s, -12, 5, 12, col[1]); box(2 - s, -12, 5, 12, col[1]); box(-8, -29, 16, 18, col[0]);
      box(-6, -40, 12, 11, e.type === 'knight' ? '#9aa6b2' : '#d9a77c');
      if (e.type === 'knight') { box(0, -36, 6, 3, '#000'); box(1, -36, 2, 2, '#5ff'); }
      if (e.type === 'guy') { box(-7, -44, 14, 6, '#444'); box(2, -36, 2, 2, '#000'); box(-3, -31, 9, 3, '#222'); }
      if (e.type === 'sheriff') { box(-8, -45, 16, 6, '#222'); line(-6, -46, -12, -54, '#fff', 2); box(2, -36, 2, 2, '#000'); box(-2, -33, 9, 2, '#333'); box(-8, -20, 16, 2, '#ffd54a'); }
      const sy = e.guard === 'high' ? -36 : -18;
      box(7, sy, 6, 17, '#c9a227'); box(9, sy + 4, 2, 9, '#7a1f1f');
      const ay = e.guard === 'high' ? -10 : -28;
      box(5, ay, e.strike > 0 ? 24 : 10, 2, e.strike > 0 ? '#fff' : '#ccd');
    }
  });
  g.globalAlpha = 1;
}

function drawPickup(k, x, y, t) {
  y += Math.sin(t * 4 + x) * 2;
  if (k === 'heart') { circle(x - 3, y - 9, 4, '#e33'); circle(x + 3, y - 9, 4, '#e33'); poly([[x - 7, y - 8], [x + 7, y - 8], [x, y]], '#e33'); }
  else if (k === 'vial') { box(x - 2, y - 15, 4, 5, '#ddd'); circle(x, y - 6, 6, '#35d6e8'); circle(x - 2, y - 8, 2, '#fff'); }
  else if (k === 'shield') { poly([[x - 9, y - 20], [x + 9, y - 20], [x + 8, y - 8], [x, y], [x - 8, y - 8]], '#4ab3ff'); poly([[x, y - 17], [x + 5, y - 11], [x, y - 5], [x - 5, y - 11]], '#fff'); }
  else if (k === 'bow') { g.strokeStyle = '#ffd54a'; g.lineWidth = 3; g.beginPath(); g.arc(x - 4, y - 12, 12, -1.3, 1.3); g.stroke(); line(x - 1, y - 24, x - 1, y, '#fff'); }
  else if (k === 'key') { circle(x - 5, y - 8, 5, '#ffd54a'); circle(x - 5, y - 8, 2, '#543'); box(x, y - 9, 11, 3, '#ffd54a'); box(x + 7, y - 7, 3, 5, '#ffd54a'); }
}

function drawArrow(x, y, a, silver = true) {
  g.save(); g.translate(x, y); g.rotate(a);
  box(-14, -1, 16, 2, '#a9793f'); poly([[2, -3], [9, 0], [2, 3]], silver ? '#e8f6ff' : '#888'); box(-15, -3, 4, 6, '#fff');
  g.restore();
}

function drawShieldAura(p, charge, t) {
  if (charge <= 0) return;
  const k = charge / 100, y = p.y - (p.crouch ? 13 : 18);
  g.save(); g.globalAlpha = .25 + .65 * k; g.strokeStyle = '#6fd0ff'; g.lineWidth = 1 + 2 * k;
  if (k < .66) g.setLineDash(k < .33 ? [3, 7] : [10, 5]);                  // cracks as it weakens
  g.lineDashOffset = t * 14; g.beginPath(); g.ellipse(p.x, y, 18, p.crouch ? 17 : 24, 0, 0, 7); g.stroke();
  g.restore();
}
