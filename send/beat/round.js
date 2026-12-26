// The 30 second hoop round. Plain JS with no React, so it can be tested in Node.
// The screen calls tick() 60 times a second and reads what happened from g.events.
// The same file runs on chitzy.in (chitzy-web/send/beat/round.js). Change both, or scores stop being fair.
export const SECONDS = 30;
export const GOLD_LIFE = 190;  // frames a gold character stays
export const BOMB_LIFE = 230;  // frames until a bomb goes off
const GRAVITY = 0.62;
const AIR = 0.985;
const LAST = 300;              // the last 5 seconds count double

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export const onFire = (g) => g.run >= 3;
export const inLast = (g) => g.left <= LAST;

// practice: three plain throws, no clock.
export function createRound(faces, practice = false) {
  return {
    faces, practice, f: 0, ready: 80, left: SECONDS * 60, wait: 0, over: false,
    score: 0, run: 0, bestRun: 0, hits: 0,
    rack: [null, null, null], refill: [15, 15, 15], fly: [], made: 0,
    phase: 0, sway: 0, hoopX: 0, events: [], k: 1,
  };
}

// Sizes for this screen. Safe to call again when the space changes.
export function fitRound(g, w, h) {
  g.w = w; g.h = h;
  g.k = clamp(h / 620, 0.7, 1);              // small phones get a smaller hoop
  g.half = 78 * g.k;
  g.rim = 68 + 104 * g.k;                    // the timer sits above the hoop
  g.r = clamp(w * 0.103, 30, 44) * (g.k < 0.85 ? 0.9 : 1);
  g.slotY = h - g.r - 26;
  g.hoopX = hoopIn(g, 0);
  g.rack.forEach((b, i) => { if (b && !b.held) { b.r = g.r; b.x = slotX(g, i); b.y = g.slotY; } });
}
const slotX = (g, i) => g.w * (0.2 + 0.3 * i);

// The hoop stands still for 3 baskets, then sways wider and faster.
const pace = (g) => 0.012 + Math.min(0.022, g.hits * 0.0011);
export const hoopIn = (g, frames) => g.w / 2 + g.sway * Math.sin(g.phase + pace(g) * frames);

function spawn(g, i) {
  const has = (kind) => g.rack.some(b => b && b.kind === kind);
  const n = ++g.made, z = Math.random();
  const kind = g.practice ? '' : n > 5 && z < 0.13 && !has('gold') ? 'gold' : n > 7 && z > 0.86 && !has('bomb') ? 'bomb' : '';
  g.rack[i] = {
    id: n, slot: i, kind, face: Math.floor(Math.random() * g.faces), born: g.f,
    x: slotX(g, i), y: g.slotY, r: g.r, vx: 0, vy: 0, a: 0, spin: 0,
    held: false, up: false, falling: false, wild: false, done: false,
  };
  g.events.push({ type: 'change' });
}

function boom(g, why) {
  const lost = Math.min(3, g.score);
  g.run = 0; g.score -= lost;
  g.events.push({ type: 'boom', why, lost });
}

function basket(g, b) {
  if (b.kind === 'bomb') { b.gone = true; boom(g, 'Boom!'); return; }
  g.hits++; g.run++; g.bestRun = Math.max(g.bestRun, g.run);
  const points = g.practice ? 1 : (b.kind === 'gold' ? 3 : 1) * (onFire(g) ? 2 : 1) * (inLast(g) ? 2 : 1);
  g.score += points;
  g.events.push({ type: 'in', points, gold: b.kind === 'gold', lit: g.run === 3, late: g.left === 0 });
}

export function tick(g) {
  g.f++;
  if (g.rack.every(b => !b) && g.made === 0) [0, 1, 2].forEach(i => spawn(g, i));
  if (g.ready > 0) { if (--g.ready === 0) g.events.push({ type: 'go' }); return; }
  if (g.left > 0 && !g.practice) {
    g.left--;
    if (g.left === LAST) g.events.push({ type: 'last' });
    if (g.left === 0) { g.rack = [null, null, null]; g.events.push({ type: 'time' }); }
  }
  g.phase += pace(g);
  const wide = g.hits < 3 ? 0 : Math.max(0, g.w / 2 - g.half - 14) * Math.min(1, 0.35 + g.hits * 0.05);
  g.sway += (wide - g.sway) * 0.02;
  g.hoopX = hoopIn(g, 0);

  if (g.left > 0) {
    for (let i = 0; i < 3; i++) {
      const b = g.rack[i];
      if (!b) { if (!g.practice && ++g.refill[i] > 14) { g.refill[i] = 0; spawn(g, i); } continue; }
      const age = g.f - b.born;
      if (b.kind === 'gold' && age > GOLD_LIFE && !b.held) { g.rack[i] = null; g.events.push({ type: 'change' }); continue; }
      if (b.kind === 'bomb' && age > BOMB_LIFE) { b.held = false; g.rack[i] = null; boom(g, 'Too slow!'); continue; }
      if (!b.held) { b.x += (slotX(g, i) - b.x) * 0.25; b.y += (g.slotY - b.y) * 0.25; }
    }
  }

  for (const b of g.fly) {
    const wasY = b.y;
    b.vy += GRAVITY; b.vx *= AIR; b.x += b.vx; b.y += b.vy;
    b.a += b.vx * 0.7 + b.spin;
    if (!b.falling && b.vy > 0) { b.falling = true; g.events.push({ type: 'change' }); }
    if (!b.wild) {
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.6; }
      if (b.x > g.w - b.r) { b.x = g.w - b.r; b.vx = -Math.abs(b.vx) * 0.6; }
    }
    if (b.up && b.vy > 0 && wasY < g.rim && b.y >= g.rim) {
      const dx = b.x - g.hoopX;
      if (Math.abs(dx) < g.half - b.r * 0.38) {
        b.up = false; b.done = true; b.vx = -dx * 0.05; b.vy *= 0.4;
        basket(g, b);
      } else if (!b.rimmed && Math.abs(dx) < g.half + b.r * 0.6) { // hits the rim once
        b.rimmed = true; b.y = g.rim - 1; b.vy *= -0.42; b.vx = Math.sign(dx) * rnd(3, 6);
      }
    }
    if (b.up && b.vy > 0 && b.y > g.rim + 30) {
      b.up = false;
      if (b.kind !== 'bomb') { g.events.push({ type: 'miss', out: onFire(g) }); g.run = 0; }
    }
    if (b.y > g.h + b.r * 2 || b.x < -b.r * 3 || b.x > g.w + b.r * 3) {
      if (!b.gone && b.kind === 'bomb') { g.score++; g.events.push({ type: 'safe' }); }
      b.gone = true;
    }
  }
  if (g.fly.some(b => b.gone)) { g.fly = g.fly.filter(b => !b.gone); g.events.push({ type: 'change' }); }

  // Characters still in the air when the time ends still count.
  const ended = g.practice ? g.rack.every(b => !b) : g.left === 0;
  if (ended && !g.fly.some(b => b.up || b.kind === 'bomb') && ++g.wait > 55 && !g.over) {
    g.over = true; g.events.push({ type: 'over' });
  }
}

const isUp = (vx, vy) => vy < -5 && Math.abs(vx) < -vy * 2.2;

// The finger let go. Returns false if it was too gentle: the character goes back to its place.
export function toss(g, b, vx, vy) {
  b.held = false;
  if (g.ready > 0 || g.left <= 0 || g.rack[b.slot] !== b) return false;
  const up = isUp(vx, vy);
  if (!up && !(b.kind === 'bomb' && Math.hypot(vx, vy) > 5)) return false;
  g.rack[b.slot] = null; g.refill[b.slot] = 0;
  b.vx = vx; b.vy = vy; b.spin = rnd(-3, 3);
  if (up) {
    // A strong enough flick always gets high enough; the player has to aim. A nearly right
    // throw is bent towards where the hoop will be, and less so as the run grows.
    const rise = (px) => Math.sqrt(2 * GRAVITY * Math.max(1, px));
    const need = rise(b.y - g.rim + b.r + 28);
    b.vy = -clamp(-vy, need, need * 1.12);
    b.up = true;
    if (b.kind !== 'bomb') {
      let y = b.y, v = b.vy, reach = 0, keep = 1, n = 0;
      while (n < 400) { n++; v += GRAVITY; y += v; keep *= AIR; reach += keep; if (v > 0 && y >= g.rim) break; }
      const off = hoopIn(g, n) - (b.x + b.vx * reach);
      if (Math.abs(off) < g.half * 2) b.vx += (off / reach) * Math.max(0.42, 0.82 - g.run * 0.045);
    }
  } else b.wild = true;
  g.fly.push(b);
  g.events.push({ type: 'change' });
  return true;
}

// The character nearest to a finger, or null.
export function grab(g, x, y) {
  let best = null, near = g.r * 1.7;
  for (const b of g.rack) {
    if (!b) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < near) { near = d; best = b; }
  }
  return best;
}
