// The director decides what's worth getting up for, right now. You never fill in a list.
// Every mission needs a real hook: it's timed (you have to be there at that moment), it's new, it's a big crowd,
// or it's the thing this city is famous for. No filler: if nothing clears that bar, the card says so.
import { S, day, km, driveMin } from './store.js';
import { districtAt, dname, miniSpec } from './world.js';
import { campaignsOf } from './campaigns.js';

export let SCOUT = [], EVENTS = [];
export async function loadScout() {
  const get = f => fetch(f).then(r => r.json()).then(j => j.items || []).catch(() => []);
  [SCOUT, EVENTS] = await Promise.all([get('data/scout.json'), get('data/events.json')]);
}

// mission types: colour, icon, how it's labelled
export const KIND = {
  run:    { c: '#3ee08f', ic: 'run',    k: 'Run club' },
  event:  { c: '#9b7bff', ic: 'event',  k: 'Big event' },
  launch: { c: '#ff4fa3', ic: 'launch', k: 'Just launched' },
  iconic: { c: '#ffb020', ic: 'iconic', k: 'Only in Miami' },
  gym:    { c: '#4fb3ff', ic: 'gym',    k: 'Gym window' },
};

export const WIN = { morning: [6, 10], midday: [11, 14], evening: [17, 21] };
export function gymState(now = new Date()) {
  if (!S.gym) return null;
  const done = S.logs.some(l => day(new Date(l.at)) === day(now));
  return done ? { done: true } : { open: true };
}
const today_ = S => S.prog.days[(S.prog.next || 0) % S.prog.days.length];
// The gym is the one staple across every campaign: always there, always the same colour, never the headline.
export const GYM_C = '#b8f400';
export const fmtLeft = m => m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 >= 1 ? ' ' + Math.round(m % 60) + 'm' : '') : Math.max(1, Math.round(m)) + 'm';

/* ---------- time windows ---------- */
const at = (d, hm) => { const [h, m] = hm.split(':').map(Number); const x = new Date(d); x.setHours(h, m || 0, 0, 0); return x; };
const ymd = s => new Date(s + 'T00:00:00');
// Every upcoming window for an item in the next 14 days: {s,e,go,key} (go = the moment it actually starts)
function windows(it, now, days) {
  const out = [], early = (it.early ?? 20) * 6e4, lim = new Date(now); lim.setDate(lim.getDate() + (days || (it.at ? 45 : 14)));   // big one-off events: plan up to 45 days out
  const push = (go, e, key) => out.push({ s: new Date(go - early), go, e, key });
  if (it.rec) {
    for (let i = -1; i <= 14; i++) { const d = new Date(now); d.setDate(d.getDate() + i);
      for (const r of [].concat(it.rec)) if (r.dow.includes(d.getDay())) { const go = at(d, r.at); push(go, new Date(+go + r.dur * 6e4), day(d)); } }
  } else if (it.at) {
    push(new Date(it.at), new Date(it.end || +new Date(it.at) + 3 * 36e5), 'x');
  } else if (it.from) {           // multi-day: open for the whole span (optionally only between hrs)
    const d0 = ymd(it.from), d1 = ymd(it.to || it.from);
    if (it.hrs) for (let d = new Date(d0); d <= d1; d.setDate(d.getDate() + 1)) push(at(d, it.hrs[0] + ':00'), at(d, it.hrs[1] + ':00'), 'x');
    else { const e = new Date(d1); e.setHours(23, 59); out.push({ s: d0, go: d0, e, key: 'x', span: true }); }
  } else out.push({ s: new Date(0), go: new Date(0), e: new Date(8.6e15), key: 'x', always: true });
  return out.filter(w => w.e > now && w.s < lim);
}
const clock = d => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
const short = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const dayName = (d, now) => { const a = day(d), tm = new Date(now); tm.setDate(tm.getDate() + 1);
  return a === day(now) ? 'Today' : a === day(tm) ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };
// The line that tells you WHEN: "Live now · until 8:15 PM", "Starts in 1h 20m", "Thu, Jan 14 · 7:30 PM"
export function timing(m, now = new Date()) {
  const w = m.win; if (w && (w.span || w.always) && m.label) return m.label;
  if (!w || w.always) return null;
  if (w.span) return now >= w.s ? (day(w.e) === day(now) ? 'Last day' : 'Until ' + short(w.e)) : dayName(w.s, now) + (day(w.s) !== day(w.e) ? ' – ' + short(w.e) : '');
  if (now >= w.s) return now < w.go ? 'Starts in ' + fmtLeft((w.go - now) / 6e4) + ' · get there' : 'Live now · until ' + clock(w.e);
  const mins = (w.go - now) / 6e4;
  if (mins < 12 * 60) return 'Starts in ' + fmtLeft(mins) + ' · ' + clock(w.go);
  return dayName(w.go, now) + ' · ' + clock(w.go);
}
export const isLive = (m, now = new Date()) => !m.win || m.win.always || (now >= m.win.s && now <= m.win.e);

/* ---------- the picks ---------- */
export function moves(me, now = new Date()) {
  const cps = campaignsOf(S), t = day(now), out = [], likes = new Set([...S.interests, ...cps.flatMap(c => c.i)]), range = S.range || 35;
  const g = gymState(now), lead = cps[0];
  const GT = { fighter: ['Fight camp', 'Bag rounds and strength. Build the engine before fight night.'], athlete: ['Training day', 'Power and speed work, then the lifts.'] };
  if (g && !g.done) { const [gk, gh] = (lead && GT[lead.id]) || ['Training day', 'Today’s session is ready. Get in, log every set.'];
    out.push({ id: 'gym:' + t, kind: 'gym', role: 'main', state: 'live', ...KIND.gym, c: GYM_C, ic: 'gym', staple: true,
      k: (lead ? lead.short + ' · ' : '') + gk, t: S.prog ? today_(S).n : 'Train', h: gh,
      w: 'Walk in and you’re checked in. Then start the workout and log each set.', x: S.gym.x, y: S.gym.y, p: S.gym.n, pr: 1 }); }
  const sc = [];
  for (const it of SCOUT) {
    const K = KIND[it.kind]; if (!K || S.hidden[it.id]) continue;
    const cp = cps.find(c => (it.cp || []).some(x => c.tags.includes(x)));
    if (cps.length && !cp) continue;   // only missions for the characters you're playing
    const d = km(me, it); if (driveMin(d) > range) continue;
    const w = windows(it, now).find(w => !S.done['scout:' + it.id + ':' + w.key]); if (!w) continue;
    const id = 'scout:' + it.id + ':' + w.key; if (S.skip[id] === t) continue;
    const live = w.always || (now >= w.s && now <= w.e), hrs = (w.go - now) / 36e5;
    const f = districtAt(it.x, it.y), o = (cp && it.per && it.per[cp.id]) || {};   // the same event reads differently per character
    const role = o.side || it.side ? 'side' : 'main', state = live ? 'live' : hrs < 3 ? 'soon' : 'up';
    const hit = (it.i || []).filter(i => likes.has(i)).length;
    let s = hit - driveMin(d) / 10 + (state === 'live' ? (role === 'main' ? 100 : 60) : state === 'soon' ? 50 : 20 - hrs / 24);
    sc.push({ s, m: { id, sid: it.id, kind: it.kind, ...K, ...(cp ? { c: cp.c, ic: cp.ic, cp: cp.id } : {}), k: (cp ? cp.short + ' · ' : '') + (o.kk || it.kk || K.k), role, state, ...(state === 'up' ? { cc: cp ? cp.c : K.c, c: '#80858f' } : {}), t: o.t || it.t, h: o.h || it.h, w: o.w || it.w, x: it.x, y: it.y, p: it.p, r: it.r,
      src: it.src, srcn: it.srcn, ver: it.ver, chk: it.chk, st: it.st, need: it.need, label: it.label, win: w, soon: !live, did: f && f.id } });
  }
  sc.sort((a, b) => b.s - a.s);
  const N = 5, per = {}, picked = new Set();   // live things first, every character gets a turn, then what's coming up
  for (const { m } of sc) { if (out.length >= N) break; const key = (m.cp || m.kind) + m.state; if ((per[key] = (per[key] || 0) + 1) > 1) continue; out.push(m); picked.add(m.id); }
  for (const { m } of sc) { if (out.length >= N) break; if (!picked.has(m.id)) out.push(m); }
  if (out.some(m => m.kind !== 'gym')) out.forEach(m => { if (m.kind === 'gym') m.role = 'side'; });   // the gym is never the main mission when anything else is on
  const rank = m => m.pr || (m.state === 'live' ? (m.role === 'main' ? 100 : 60) : m.state === 'soon' ? 50 : 10);
  return out.sort((a, b) => rank(b) - rank(a));
}

// Only used when you tap a locked district and ask for a reason to go: its best-known real spot.
export function exploreMove(f, a) {
  const sp = miniSpec(a.c);
  return { id: 'x:' + f.id + ':' + a.n, kind: 'explore', c: '#ffd23f', ic: sp[0], k: 'Unlock ' + dname(f), t: sp[2](a.n), h: sp[3],
    w: 'Get there and ' + dname(f) + ' opens up on your map, with its best spots to find.', x: a.x, y: a.y, p: a.n, did: f.id };
}

/* ---------- World Events ----------
   Careers give progression, World Events give discovery. Open to every player whatever their campaign, shown in gold,
   never the headline, and they never replace your career mission. Only real, listed events; gone once they're over. */
export const WORLD_C = '#FFD166', WORLD_XP = 400;
const WCAT = { supercar: ['car', 'Supercar'], launch: ['launch', 'Launch'], popup: ['spark', 'Pop-up'], tech: ['launch', 'Tech'],
  film: ['film', 'Premiere'], culture: ['iconic', 'Culture'] };
export function worldEvents(me, now = new Date()) {
  const out = [];
  for (const it of EVENTS) {
    if (S.hidden[it.id]) continue;
    const d = km(me, it); if (driveMin(d) > 75) continue;           // the whole metro, not just your usual range
    const w = windows(it, now, 60).find(w => !S.done['world:' + it.id + ':' + w.key]); if (!w) continue;   // over = gone
    const live = now >= w.s && now <= w.e, [ic, k] = WCAT[it.cat] || ['star', 'Event'], f = districtAt(it.x, it.y);
    out.push({ id: 'world:' + it.id + ':' + w.key, sid: it.id, kind: 'world', role: 'world', c: WORLD_C, ic, k: 'World Event · ' + k,
      state: live ? 'live' : (w.go - now) / 36e5 < 3 ? 'soon' : 'up', soon: !live, t: it.hook || it.t, h: '', w: '', p: it.addr || it.p, x: it.x, y: it.y, r: it.r,
      cost: it.cost, src: it.link, srcn: it.linkn, ver: it.ver, chk: it.chk, win: w, ev: it, did: f && f.id });
  }
  return out.sort((a, b) => a.win.go - b.win.go);
}
