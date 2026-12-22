// The director decides what's worth getting up for, right now. You never fill in a list.
// Order: your gym window (if it's open) → real things happening (news, events) → the nearest district you haven't unlocked.
import { S, day, km } from './store.js';
import { DIST, ANCH, districtAt, isUnlocked, dname, center, miniSpec } from './world.js';

export let SCOUT = [];
export async function loadScout() {
  try { SCOUT = (await fetch('data/scout.json').then(r => r.json())).items || []; } catch { SCOUT = []; }
}

export const WIN = { morning: [6, 10], midday: [11, 14], evening: [17, 21] };
export function gymState(now = new Date()) {
  if (!S.gym) return null;
  const [s, e] = WIN[S.win] || WIN.morning, h = now.getHours() + now.getMinutes() / 60;
  const done = S.logs.some(l => day(new Date(l.at)) === day(now));
  if (done) return { done: true };
  if (h < s - 1 || h >= e) return null;
  const left = Math.max(0, (e - h) * 60);
  return { open: h >= s, left: Math.round(left), s, e };
}
const fmtLeft = m => m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60 ? Math.round(m % 60) + 'm' : '') : Math.round(m) + 'm';

const live = (it, t) => it.days ? it.days.includes(t) : (it.from <= t && t <= (it.to || it.from));
const soon = (it, t, n = 10) => { const d = new Date(t); d.setDate(d.getDate() + n); const lim = day(d); return (it.days ? it.days[0] : it.from) > t && (it.days ? it.days.some(x => x > t && x <= lim) : it.from <= lim); };

export function moves(me) {
  const t = day(), out = [], likes = new Set(S.interests);
  const g = gymState();
  if (g && !g.done) out.push({
    id: 'gym:' + t, kind: 'gym', c: '#a98bff', k: g.open ? 'Gym window · ' + fmtLeft(g.left) + ' left' : 'Gym window opens ' + g.s + ':00',
    t: 'Train at ' + S.gym.n, h: g.open ? 'Your window is closing. Go now, it’s ' + fmtLeft(g.left) + '.' : 'Get ready. Your window starts soon.',
    w: 'Check in when you get there, then log what you trained.', x: S.gym.x, y: S.gym.y, p: S.gym.n, ic: '🏋️'
  });
  // real things happening
  const sc = [];
  for (const it of SCOUT) {
    const id = 'scout:' + it.id; if (S.done[id] || S.skip[id] === t) continue;
    const now = live(it, t), up = !now && soon(it, t);
    if (!now && !up) continue;
    const f = districtAt(it.x, it.y), d = km(me, it);
    const s = (now ? 10 : 0) + (it.i || []).filter(i => likes.has(i)).length * 3 + (f && !isUnlocked(f) ? 2 : 0) - d / 3;
    sc.push({ s, m: { id, kind: 'scout', c: '#ff4fa3', k: now ? (it.st === 'news' ? 'New in Miami' : 'Happening today') : 'Coming ' + when(it, t),
      t: it.t, h: it.h, w: it.w, x: it.x, y: it.y, p: it.p, src: it.src, st: it.st, ic: '✦', soon: up, did: f && f.id } });
  }
  sc.sort((a, b) => b.s - a.s).slice(0, 2).forEach(v => out.push(v.m));
  // explore: nearest locked districts with a real landmark to go to
  const near = DIST.filter(f => !isUnlocked(f) && (ANCH[f.id] || []).length)
    .map(f => ({ f, d: km(me, center(f)) })).filter(v => v.d < 12).sort((a, b) => a.d - b.d);
  for (const { f } of near) {
    if (out.length >= 3) break;
    const A = ANCH[f.id].filter(a => !a.n.toLowerCase().includes(f.properties.n.toLowerCase())); if (!A.length) continue;
    const R = A.filter(a => likes.has(miniSpec(a.c)[1])), a = (R[0] || A[0]);
    const id = 'x:' + f.id + ':' + a.n; if (S.done[id] || S.skip[id] === t) continue;
    out.push(exploreMove(f, a));
  }
  return out.slice(0, 3);
}
export function exploreMove(f, a) {
  const sp = miniSpec(a.c);
  return { id: 'x:' + f.id + ':' + a.n, kind: 'explore', c: '#ffd23f', k: 'Unlock ' + dname(f), t: sp[2](a.n), h: sp[3],
    w: 'Get there and ' + dname(f) + ' opens up on your map, with its best spots to find.', x: a.x, y: a.y, p: a.n, ic: sp[0], did: f.id };
}
function when(it, t) {
  const d = it.days ? it.days.find(x => x > t) : it.from, dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
