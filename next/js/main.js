import { S, save, reset, day, km, fmtKm, walkMin, howFar, esc, TEST as FRESH } from './store.js';
import { icon } from './icons.js';
import { buildProgram, readPdf, today, last } from './training.js';
import { CAMPAIGNS, MORE, SLOTS, campaignOf, campaignsOf, picks, resolve, passed, slotsOpen } from './campaigns.js';
import { loadWorld, addLayers, DIST, districtAt, isUnlocked, unlock, dname, center, minisFor, miniSpec, setTarget, unlockedCount, ANCH, byId } from './world.js';
import { loadScout, moves, exploreMove, gymState, WIN, timing, KIND } from './director.js';

const $ = s => document.querySelector(s);
const qs = new URLSearchParams(location.search);
const TEST = qs.has('test');                      // ?test lets you tap the map to move (for trying it away from Miami)
const DOWNTOWN = { x: -80.1918, y: 25.7743 };

/* ---------------- location ---------------- */
let me = { ...DOWNTOWN, acc: 0, sim: true }, gotGps = false;
if (qs.get('sim')) { const [x, y] = qs.get('sim').split(',').map(Number); me = { x, y, acc: 0, sim: true }; }
function startGps() {
  if (!navigator.geolocation || qs.get('sim')) return;
  navigator.geolocation.watchPosition(p => {
    me = { x: p.coords.longitude, y: p.coords.latitude, acc: p.coords.accuracy || 50, sim: false };
    if (!gotGps) { gotGps = true; map && map.jumpTo({ center: [me.x, me.y] }); }
    tick();
  }, () => tick(), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}

/* ---------------- map ---------------- */
let map, meMk, list = [], sel = 0, focus = null; // focus: a mini spot or a district shown in the card instead of the moves
async function boot() {
  const [geo, style] = await Promise.all([loadWorld(), fetch('https://tiles.openfreemap.org/styles/dark').then(r => r.json()), loadScout()]);
  // darker, cleaner base + 3D buildings
  for (const l of style.layers) {
    if (l.type === 'background') l.paint = { 'background-color': '#0a0b12' };
    if (l.id === 'water') l.paint['fill-color'] = '#0b1a2e';
  }
  style.layers.push({ id: 'building-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
    paint: { 'fill-extrusion-color': '#1b1d2a', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 } });
  // keep the real points of interest loaded (invisible) so districts can be filled with spots
  style.layers.push({ id: 'poi-data', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 13, paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
  style.projection = { type: 'globe' };
  style.sky = { 'sky-color': '#050814', 'horizon-color': '#1b2a52', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-color': '#0a1022', 'fog-ground-blend': 0.25,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.6, 9, 0] };
  const intro = !sessionStorage.getItem('vm-intro'); sessionStorage.setItem('vm-intro', '1');
  map = new maplibregl.Map({ container: 'map', style, center: [me.x, me.y], zoom: intro ? 1.4 : 14.3, pitch: intro ? 0 : 50, bearing: intro ? 0 : -18, maxPitch: 70, minZoom: 0.8,
    attributionControl: { compact: true }, pixelRatio: Math.min(devicePixelRatio || 1, 2), fadeDuration: 0 });
  map.on('load', () => {
    addLayers(map, geo);
    map.addSource('route', { type: 'geojson', data: line() });
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 4, 'line-dasharray': [0.1, 1.8], 'line-opacity': 0.95 } });
    map.on('click', 'fog', e => { if (e.defaultPrevented) return; const f = byId(e.features[0].id); if (f) showDistrict(f); });
    map.on('click', e => { if (TEST && e.originalEvent.altKey) { me = { x: e.lngLat.lng, y: e.lngLat.lat, acc: 5, sim: true }; tick(); } });
    map.on('idle', () => { refreshMinis(); });
    meMk = new maplibregl.Marker({ element: el('div', 'me' + (me.sim ? ' sim' : '')) }).setLngLat([me.x, me.y]).addTo(map);
    tick(); render();
    if (intro) setTimeout(() => map.flyTo({ center: [me.x, me.y], zoom: 14.3, pitch: 50, bearing: -18, duration: 4200, curve: 1.6, essential: true }), 600);
    if (!S.onboarded) setTimeout(onboarding, intro ? 4400 : 0);
    else if (!picks(S).length) setTimeout(() => chooseCampaign(() => toast(campaignOf(S).n + ' · campaign started')), intro ? 4400 : 400);
  });
  map.on('zoom', () => { const z = map.getZoom(); document.body.classList.toggle('far', z < 13); document.body.classList.toggle('space', z < 6); document.body.classList.toggle('mid', z < 11); });
  startGps();
  setInterval(tick, 30000);
  // coming back from Apple Maps: get a fresh fix right away so arrival is checked the moment you open the app
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.geolocation && !qs.get('sim')) navigator.geolocation.getCurrentPosition(p => { me = { x: p.coords.longitude, y: p.coords.latitude, acc: p.coords.accuracy || 50, sim: false }; tick(); }, () => tick(), { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }); });
}
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

/* ---------------- the loop ---------------- */
let lastIds = '';
function tick() {
  if (!map) return;
  meMk && meMk.setLngLat([me.x, me.y]) && meMk.getElement().classList.toggle('sim', me.sim);
  $('#banner').hidden = !me.sim || !S.onboarded;
  $('#banner').textContent = qs.get('sim') || TEST ? 'TEST LOCATION' : 'Waiting for your location…';
  list = moves(me);
  const ids = list.map(m => m.id).join();
  if (ids !== lastIds) { lastIds = ids; if (sel >= list.length) sel = 0; drawPins(); }
  arrival(); refreshMinis(); slotCheck();
  route(); render();
}
const cur = () => focus && focus.kind === 'mini' ? focus : list[sel];

// GPS arrival: being there is the only way to complete something.
function near(m) { const r = (m.r || 0.09) + Math.min(me.acc || 0, 120) / 2000; return !me.sim || TEST || qs.get('sim') ? km(me, m) <= r : false; }
function arrival() {
  for (const m of list) {
    if (!near(m) || S.done[m.id]) continue;
    if (m.kind === 'gym') { if (!S.checkin || S.checkin.d !== day()) { S.checkin = { d: day(), at: Date.now() }; save(); toast('Checked in at ' + S.gym.n); sel = list.indexOf(m); focus = null; } continue; }
    if (m.soon) continue;
    complete(m); return;
  }
  const f = districtAt(me.x, me.y);
  if (f && isUnlocked(f)) for (const s of S.minis[f.id] || []) {
    const id = 'mini:' + f.id + ':' + s.n;
    if (!S.done[id] && near(s)) { S.done[id] = Date.now(); S.visits.push({ id, n: s.n, x: s.x, y: s.y, d: f.id, at: Date.now() }); save();
      const L = S.minis[f.id], n = L.filter(z => S.done['mini:' + f.id + ':' + z.n]).length;
      toast('Found ' + s.n + ' · ' + n + '/' + L.length + ' in ' + dname(f)); drawPins(); }
  }
}
function slotCheck() {
  const o = slotsOpen(S); if (S.slotsSeen == null) { S.slotsSeen = o; save(); return; }
  if (o <= S.slotsSeen) return; S.slotsSeen = o; save();
  setTimeout(() => { const u = $('#unlock'); u.innerHTML = '<div><small>CHARACTER PROGRESSION</small><b>New campaign slot</b><em>Slot ' + o + ' of 4 · add another character</em></div>'; u.hidden = false; buzz([30, 60, 30]);
    setTimeout(() => { u.hidden = true; if (picks(S).length < o) chooseCampaign(() => toast(resolve(picks(S)[picks(S).length - 1]).n + ' added'), true, picks(S).length); }, 2700); }, 3200);
}
function complete(m) {
  S.done[m.id] = Date.now(); S.visits.push({ id: m.id, n: m.p, x: m.x, y: m.y, at: Date.now() });
  if (S.way === m.id) S.way = null;
  save();
  const f = districtAt(m.x, m.y);
  if (f && unlock(f)) cinematic(f); else toast('Mission complete · ' + m.t);
  focus = null; lastIds = ''; tick();
}
function cinematic(f) {
  const n = (ANCH[f.id] || []).length;
  const u = $('#unlock'); u.innerHTML = '<div><small>DISTRICT UNLOCKED</small><b>' + esc(dname(f)) + '</b><em>' + unlockedCount() + ' of ' + DIST.length + ' · new spots to find</em></div>';
  u.hidden = false; buzz([30, 60, 30]);
  const b = f.bb; map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, pitch: 55, duration: 1800 });
  setTimeout(() => { u.hidden = true; minisFor(f, true); drawPins(); const n = (S.minis[f.id] || []).length; if (n) { const L = S.minis[f.id].map(z => ({ z, d: km(me, z) })).sort((a, b) => a.d - b.d), z = L[0].z, sp = miniSpec(z.c); focus = { id: 'mini:' + f.id + ':' + z.n, kind: 'mini', c: '#3fe0d0', k: 'You’re in · ' + n + ' spots to find', t: sp[2](z.n), h: sp[3], x: z.x, y: z.y, p: z.n, ic: sp[0], did: f.id }; drawMinis(); render(); } }, 2700);
}

/* ---------------- pins ---------------- */
let pinMk = [], miniMk = [];
function drawPins() {
  pinMk.forEach(m => m.remove()); pinMk = [];
  list.forEach((m, i) => {
    const tm = m.win && !m.win.always && !m.win.span ? (new Date() < m.win.go ? pinTime(m) : 'LIVE') : '';
    const e = el('div', 'pw' + (i === sel && !focus ? ' main sel' : i === 0 ? ' main' : '') + (tm === 'LIVE' ? ' live' : ''), '<div class="pin"><span>' + icon(m.ic) + '</span></div>' + (tm ? '<em>' + tm + '</em>' : ''));
    e.style.setProperty('--c', m.c);
    e.onclick = ev => { ev.stopPropagation(); focus = null; sel = i; S.way = S.way; render(); drawPins(); fly(m); };
    pinMk.push(new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat([m.x, m.y]).addTo(map));
  });
  setTarget((list[sel] || {}).did ?? null);
  drawMinis();
}
function drawMinis() {
  miniMk.forEach(m => m.remove()); miniMk = [];
  for (const id of Object.keys(S.unlocked)) for (const s of S.minis[id] || []) {
    const mid = 'mini:' + id + ':' + s.n, sp = miniSpec(s.c);
    const e = el('div', 'mini' + (S.done[mid] ? ' done' : '') + (focus && focus.id === mid ? ' sel' : ''), S.done[mid] ? icon('check') : icon(sp[0]));
    e.style.setProperty('--c', '#3fe0d0');
    e.onclick = ev => { ev.stopPropagation(); focus = { id: mid, kind: 'mini', c: '#3fe0d0', k: dname(byId(id)) + ' · spot', t: sp[2](s.n), h: sp[3], x: s.x, y: s.y, p: s.n, ic: sp[0], did: +id }; render(); drawMinis(); fly(s); };
    miniMk.push(new maplibregl.Marker({ element: e }).setLngLat([s.x, s.y]).addTo(map));
  }
}
let mt = 0;
function refreshMinis() { // fill spots for unlocked districts once their tiles are on screen
  if (Date.now() - mt < 4000) return; mt = Date.now();
  let changed = false;
  for (const id of Object.keys(S.unlocked)) { const f = byId(id); if (!f) continue; const had = (S.minis[id] || []).length; if (had < 3) { minisFor(f); if ((S.minis[id] || []).length !== had) changed = true; } }
  if (changed) drawMinis();
}
function pinTime(m) { const g = m.win.go, now = new Date(); const h = g.toLocaleTimeString(undefined, { hour: 'numeric', minute: g.getMinutes() ? '2-digit' : undefined });
  return day(g) === day(now) ? h : g.toLocaleDateString(undefined, { weekday: 'short' }) + ' ' + h; }
function fly(p) { map.flyTo({ center: [p.x, p.y], zoom: Math.max(map.getZoom(), 15), offset: [0, -90], duration: 900 }); }

/* ---------------- waypoint ---------------- */
const line = () => { const m = S.way && [...list, focus].find(x => x && x.id === S.way); return { type: 'FeatureCollection', features: m ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[me.x, me.y], [m.x, m.y]] } }] : [] }; };
function route() { const s = map && map.getSource('route'); s && s.setData(line()); }

/* ---------------- the card ---------------- */
function render() {
  const c = $('#card'), m = cur();
  if (!S.onboarded) { c.innerHTML = ''; return; }
  if (focus && focus.kind === 'district') return;
  if (!m) { c.style.setProperty('--c', '#9aa0ae'); c.innerHTML = '<div class="k">' + icon('spark', 'ki') + 'Nothing for ' + esc((campaignOf(S) || { n: 'you' }).n) + ' yet</div><div class="t">No filler. Your next mission lands here.</div><div class="h">Only real, timed things for your campaign within a ' + (RANGES.find(r => r[0] === (S.range || 35)) || [0, '30 min'])[1] + ' drive show up. Widen your range or switch campaign in your profile.</div>'; return; }
  const d = km(me, m), g = m.kind === 'gym' && S.checkin && S.checkin.d === day();
  const tl = timing(m), live = tl && tl.startsWith('Live');
  const go = g ? '<button class="btn go" data-a="log">' + (S.prog ? 'Start workout' : 'Set up your workout') + '</button>'
    : S.way === m.id ? '<button class="btn go" data-a="dir">Directions ↗</button>' : '<button class="btn go" data-a="way">Set waypoint</button>';
  c.style.setProperty('--c', m.c);
  c.innerHTML = '<div class="k">' + icon(m.ic, 'ki') + esc(m.k) + '<span class="r">' + howFar(d) + '</span></div>' +
    '<div class="t">' + esc(m.t) + '</div><div class="h">' + esc(m.h) + '</div>' +
    (tl ? '<div class="when' + (live ? ' live' : '') + '">' + (live ? '<i></i>' : icon('clock')) + esc(tl) + (m.need ? '<span>' + esc(m.need) + '</span>' : '') + '</div>' : m.need ? '<div class="when">' + esc(m.need) + '</div>' : '') +
    '<div class="more"><div class="w">' + esc(m.w || '') + '</div>' +
    (m.chk ? '<div class="chk">' + icon('clock') + esc(m.chk) + '</div>' : '') +
    '<div class="meta"><span>' + icon('pin') + esc(m.p) + ' · ' + fmtKm(d) + '</span>' + (m.src ? '<a href="' + esc(m.src) + '" target="_blank" rel="noopener">' + icon('check') + (m.ver ? 'Verified ' + new Date(m.ver + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' : '') + esc(m.srcn || 'Source') + ' ↗</a>' : '') + '</div>' +
    (m.sid ? '<button class="nh" data-a="nh">Not happening? Tell us</button>' : '') + '</div>' +
    '<div class="row">' + go + (focus ? '<button class="btn sm ghost" data-a="back">Back</button>' : (list.length > 1 ? '<button class="btn sm ghost" data-a="next" aria-label="Next">›</button>' : '')) + '</div>' +
    (!focus && list.length > 1 ? '<div class="dots">' + list.map((_, i) => '<b class="' + (i === sel ? 'on' : '') + '"></b>').join('') + '</div>' : '');
}
$('#card').addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); const m = cur();
  if (!a) { $('#card').classList.toggle('open'); return; }
  const act = a.dataset.a;
  if (act === 'way') { S.way = m.id; save(); route(); render(); fly(m); toast('Waypoint set'); }
  else if (act === 'dir') window.open('https://maps.apple.com/?daddr=' + m.y + ',' + m.x + '&dirflg=' + (km(me, m) < 1.2 ? 'w' : 'd'), '_blank');
  else if (act === 'next') { sel = (sel + 1) % list.length; drawPins(); render(); fly(list[sel]); }
  else if (act === 'back') { focus = null; render(); drawMinis(); }
  else if (act === 'log') S.prog ? workoutSheet() : programSheet(() => workoutSheet());
  else if (act === 'nh') { if (confirm('Report “' + m.t + '” as not happening? It disappears from your map.')) { S.hidden[m.sid] = Date.now(); if (S.way === m.id) S.way = null; save(); lastIds = ''; tick(); toast('Thanks. Hidden and flagged for a re-check'); } }
  else if (act === 'find') { const f = byId(a.dataset.d), A = ANCH[f.id]; if (A && A.length) { const mv = exploreMove(f, A[0]); list.unshift(mv); list = list.slice(0, 3); sel = 0; focus = null; drawPins(); render(); fly(mv); } }
});
// swipe between moves
let sx = null;
$('#card').addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
$('#card').addEventListener('touchend', e => {
  if (sx == null || focus) return; const dx = e.changedTouches[0].clientX - sx; sx = null;
  if (Math.abs(dx) > 50 && list.length > 1) { sel = (sel + (dx < 0 ? 1 : -1) + list.length) % list.length; drawPins(); render(); fly(list[sel]); }
});

function showDistrict(f) {
  const c = $('#card'), u = isUnlocked(f), A = ANCH[f.id] || [], L = S.minis[f.id] || [];
  focus = { kind: 'district', id: f.id }; setTarget(f.id);
  const found = L.filter(s => S.done['mini:' + f.id + ':' + s.n]).length;
  c.style.setProperty('--c', u ? '#ffd23f' : '#9aa0ae');
  c.innerHTML = '<div class="k"><i></i>' + (u ? 'Unlocked · ' + found + '/' + L.length + ' spots found' : 'Locked district') + '<span class="r">' + fmtKm(km(me, center(f))) + '</span></div>' +
    '<div class="t">' + esc(dname(f)) + '</div>' +
    '<div class="h">' + (u ? 'Walk in to find its spots. They light up on the map.' : A.length ? 'Known for ' + A.slice(0, 2).map(a => a.n).join(' and ') + '.' : 'Quiet on the map. Go explore and see what’s there.') + '</div>' +
    '<div class="row">' + (!u && A.length ? '<button class="btn go" data-a="find" data-d="' + f.id + '">Find a move here</button>' : '') + '<button class="btn sm ghost" data-a="back">Close</button></div>';
}

/* ---------------- sheets ---------------- */
function sheet(html, onClick) {
  const s = $('#sheet'); s.innerHTML = '<div class="grab"></div>' + html; s.hidden = false; $('#sheet-bg').hidden = false;
  s.onclick = e => { const a = e.target.closest('[data-a]'); if (a) onClick(a.dataset.a, a, e); };
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet-bg').hidden = true; }
$('#sheet-bg').onclick = () => { if (S.onboarded) closeSheet(); };

const RANGES = [[15, '15 min'], [35, '30 min'], [50, '45 min'], [120, 'Anywhere']];
const chipsR = () => '<div class="chips">' + RANGES.map(([v, t]) => '<button class="chip' + ((S.range || 35) === v ? ' on' : '') + '" data-a="r" data-k="' + v + '">' + t + '</button>').join('') + '</div>';
function onboarding(step = 0) {
  if (step === 0) return sheet('<h2>Your city is the open world.</h2><p>Pick who you’re playing as. The game sends you to real things happening for that character, then you unlock the city district by district.</p><div class="row"><button class="btn go" data-a="n">Choose your campaign</button></div>', () => { closeSheet(); chooseCampaign(() => onboarding(2)); });
  if (step === 2) return rangeSheet(() => onboarding(3));
  if (step === 3) return gymSheet(() => S.gym ? programSheet(() => onboarding(4)) : onboarding(4));
  if (step === 4) { S.onboarded = true; save(); closeSheet(); lastIds = ''; tick(); const c = campaignOf(S); toast(c ? c.n + ' · campaign started' : 'Campaign started'); }
}
function rangeSheet(after) {
  const draw = () => sheet('<h2>How far will you go?</h2><p>For a mission worth it. Drive time from wherever you are.</p>' + chipsR() + '<div class="row"><button class="btn go" data-a="n">Next</button></div>',
    (a, b) => { if (a === 'r') { S.range = +b.dataset.k; save(); draw(); } else if (a === 'n') after(); });
  draw();
}

/* ---------------- campaign select (character select) ---------------- */
function chooseCampaign(after, canClose, slot = 0) {
  const P = picks(S), cur = P[slot], taken = new Set(P.filter((_, i) => i !== slot).map(c => c.id));
  const box = $('#select'), LIST = CAMPAIGNS.filter(c => !taken.has(c.id));
  let pick = cur && LIST.find(c => c.id === cur.id) ? cur.id : LIST[0].id, custom = cur && !CAMPAIGNS.some(c => c.id === cur.id) ? cur : null;
  const card = c => '<article class="cc" data-id="' + c.id + '" style="--c:' + c.c + '"><div class="art">' + icon(c.ic) + '</div><small>Campaign</small><h2>' + esc(c.n) + '</h2><p>' + esc(c.tag) + '</p>' +
    '<ul>' + c.m.map(x => '<li>' + icon('spark') + esc(x) + '</li>').join('') + '</ul></article>';
  const other = '<article class="cc other" data-id="other" style="--c:#ffd23f"><div class="art">' + icon('search') + '</div><small>Not listed?</small><h2>Something else</h2>' +
    '<input id="cq" type="search" placeholder="Search: DJ, chef, photographer…" autocomplete="off" aria-label="Search campaigns"><div class="res"></div></article>';
  box.innerHTML = '<header><span>' + (slot ? 'Campaign slot ' + (slot + 1) : 'Choose your campaign') + '</span>' + (canClose ? '<button class="x" data-a="close" aria-label="Close">×</button>' : '') + '</header>' +
    '<div class="rail">' + LIST.map(card).join('') + other + '</div><div class="pips">' + [...LIST, 0].map((_, i) => '<b></b>').join('') + '</div>' +
    '<button class="btn go play" data-a="play"></button>';
  box.hidden = false;
  const rail = box.querySelector('.rail'), cards = [...rail.children], play = box.querySelector('.play'), pips = [...box.querySelectorAll('.pips b')];
  const sync = () => {
    const i = Math.round(rail.scrollLeft / (cards[1].offsetLeft - cards[0].offsetLeft)), c = cards[Math.max(0, Math.min(cards.length - 1, i))];
    pips.forEach((p, j) => p.classList.toggle('on', j === i)); cards.forEach(x => x.classList.toggle('on', x === c));
    if (c.dataset.id === 'other') { play.disabled = !custom; play.textContent = custom ? 'Play as The ' + custom.n : 'Search for your campaign'; box.style.setProperty('--c', '#ffd23f'); }
    else { pick = c.dataset.id; const C = CAMPAIGNS.find(x => x.id === pick); play.disabled = false; play.textContent = 'Play as ' + C.n; box.style.setProperty('--c', C.c); }
  };
  let raf; rail.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
  const start = cards.findIndex(x => x.dataset.id === (custom ? 'other' : pick));
  requestAnimationFrame(() => { rail.scrollLeft = start * (cards[1].offsetLeft - cards[0].offsetLeft); sync(); });
  cards.forEach((c, i) => c.addEventListener('click', e => { if (!c.classList.contains('on') && !e.target.closest('input,.res')) c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }));
  const q = box.querySelector('#cq'), res = box.querySelector('.res');
  const list = () => { const t = q.value.trim().toLowerCase(); const hits = MORE.filter(m => !t || m[0].toLowerCase().includes(t)).slice(0, t ? 5 : 6);
    res.innerHTML = hits.map(m => '<button class="r' + (custom && custom.n === m[0] ? ' on' : '') + '" data-n="' + esc(m[0]) + '">' + icon(m[1]) + esc(m[0]) + '</button>').join('') +
      (t && !hits.some(m => m[0].toLowerCase() === t) ? '<button class="r new" data-n="' + esc(q.value.trim()) + '" data-c="1">' + icon('spark') + 'Start “' + esc(q.value.trim()) + '” campaign</button>' : ''); };
  q.addEventListener('input', list); list();
  res.addEventListener('click', e => { const b = e.target.closest('.r'); if (!b) return; const n = b.dataset.n.slice(0, 40);
    custom = { id: 'x-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), n: n.replace(/^the /i, '').replace(/^./, m => m.toUpperCase()), custom: !!b.dataset.c }; list(); sync(); });
  box.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') { box.hidden = true; return; }
    if (a.dataset.a === 'play' && !a.disabled) { const onOther = cards.find(x => x.classList.contains('on')).dataset.id === 'other';
      P[slot] = onOther ? custom : { id: pick }; S.campaigns = P.filter(Boolean); delete S.campaign; save(); buzz(20); box.hidden = true; lastIds = ''; tick(); after && after(); } };
}
let GYMS = null;
async function gymSheet(after) {
  GYMS = GYMS || await fetch('data/gyms.json').then(r => r.json()).catch(() => []);
  const near = GYMS.map(g => ({ ...g, d: km(me, g) })).sort((a, b) => a.d - b.d).slice(0, 8);
  const ready = S.gym && S.win;
  const draw = () => sheet('<h2>Your gym</h2><p>Pick the one you actually go to. It becomes a permanent waypoint, whatever campaigns you play.</p>' +
    '<h3>Gyms nearest you</h3><div class="list">' + near.map((g, i) => '<button class="li' + (S.gym && S.gym.n === g.n ? ' on' : '') + '" data-a="g" data-i="' + i + '"><span class="ic">' + icon('gym') + '</span><span><b>' + esc(g.n) + '</b><small>' + esc(g.a || '') + '</small></span><span class="end">' + (S.gym && S.gym.n === g.n ? icon('check') : fmtKm(g.d)) + '</span></button>').join('') + '</div>' +
    '<h3>When do you train?</h3><div class="chips">' + Object.keys(WIN).map(k => '<button class="chip' + (S.win === k ? ' on' : '') + '" data-a="w" data-k="' + k + '">' + k[0].toUpperCase() + k.slice(1) + ' ' + WIN[k][0] + '–' + WIN[k][1] + 'h</button>').join('') + '</div>' +
    '<div class="row"><button class="btn go" data-a="n"' + (S.gym && S.win ? '' : ' disabled') + '>' + (S.gym && S.win ? 'Lock it in' : S.gym ? 'Pick your training time' : 'Pick your gym') + '</button></div>' +
    '<button class="nh" data-a="none">I don’t train at a gym</button>',
    (a, b) => { if (a === 'w') { S.win = b.dataset.k; save(); draw(); } else if (a === 'g') { const g = near[+b.dataset.i]; S.gym = { n: g.n, x: g.x, y: g.y, a: g.a }; save(); draw(); }
      else if (a === 'n' && S.gym && S.win) { toast(S.gym.n + ' locked in'); after(); } else if (a === 'none') { S.gym = null; S.win = null; save(); after(); } });
  draw();
}
const LV = [['new', 'New to lifting'], ['some', '1–3 years'], ['pro', '3+ years']];
function programSheet(after) {
  let days = 4, lv = 'some', prev = null;
  const show = p => p.days.map(d => '<div class="day"><b>' + esc(d.n) + '</b><small>' + d.ex.map(x => esc(x.n)).join(' · ') + '</small></div>').join('');
  const draw = () => sheet(prev ? '<h2>' + esc(prev.name) + '</h2><p>' + (prev.src === 'pdf' ? 'Read from your PDF. It stays on this phone only. Fix anything wrong by building one instead, or re-upload.' : 'Built for your campaigns. Standard, proven lifts; your characters decide the extra work.') + '</p><div class="prog">' + show(prev) + '</div>' +
      '<div class="row"><button class="btn go" data-a="use">Use this program</button><button class="btn sm ghost" data-a="back">Back</button></div>'
    : '<h2>Your workout</h2><p>So there’s something to do once you’re there: today’s exercises, and every set logged against last time.</p>' +
      '<div class="opt"><button class="li" data-a="pdf"><span class="ic">' + icon('pen') + '</span><span><b>I have a program</b><small>Upload the PDF. Read on this phone, never uploaded anywhere.</small></span></button></div>' +
      '<h3>Or build one for me · days a week</h3><div class="chips">' + [2, 3, 4, 5, 6].map(n => '<button class="chip' + (days === n ? ' on' : '') + '" data-a="d" data-k="' + n + '">' + n + '</button>').join('') + '</div>' +
      '<h3>Experience</h3><div class="chips">' + LV.map(([k, t]) => '<button class="chip' + (lv === k ? ' on' : '') + '" data-a="l" data-k="' + k + '">' + t + '</button>').join('') + '</div>' +
      '<div class="row"><button class="btn go" data-a="gen">Build my program</button></div><button class="nh" data-a="skip">Skip for now</button><input id="pdf-in" type="file" accept="application/pdf" hidden>',
    async (a, b) => {
      if (a === 'd') { days = +b.dataset.k; draw(); } else if (a === 'l') { lv = b.dataset.k; draw(); }
      else if (a === 'gen') { prev = buildProgram(days, lv); draw(); }
      else if (a === 'back') { prev = null; draw(); }
      else if (a === 'use') { S.prog = prev; save(); toast('Program set · ' + prev.days.length + ' days'); after(); }
      else if (a === 'skip') after();
      else if (a === 'pdf') { const inp = $('#pdf-in'); inp.onchange = async () => { const f = inp.files[0]; if (!f) return; toast('Reading your program…');
          try { const D = await readPdf(f); if (!D.length) { toast('Couldn’t find exercises with sets and reps in that PDF'); return; }
            prev = { name: f.name.replace(/\.pdf$/i, ''), src: 'pdf', days: D, next: 0, made: Date.now() }; draw(); } catch (e) { toast('Couldn’t read that PDF'); } }; inp.click(); }
    });
  draw();
}
function workoutSheet() {
  const D = today(); if (!D) return programSheet(() => workoutSheet());
  const log = S.live && S.live.d === day() ? S.live : (S.live = { d: day(), n: D.n, sets: {} });
  const row = (x, i) => { const L = last(x.n), done = log.sets[x.n] || [];
    return '<div class="ex"><div class="eh"><b>' + esc(x.n) + '</b><small>' + x.s + ' × ' + esc(x.r) + (L && !x.t ? ' · last: ' + L.map(z => z.w + '×' + z.r).join(', ') : '') + '</small></div><div class="sets">' +
      Array.from({ length: x.s }, (_, j) => { const d = done[j], p = (L && L[j]) || (L && L[L.length - 1]) || {};
        return x.t ? '<button class="set t' + (d ? ' on' : '') + '" data-a="t" data-i="' + i + '" data-j="' + j + '">' + (d ? icon('check') : (j + 1)) + '</button>'
          : '<div class="set' + (d ? ' on' : '') + '"><input inputmode="decimal" placeholder="' + (p.w || 'lb') + '" value="' + (d ? d.w : '') + '" data-i="' + i + '" data-j="' + j + '" data-f="w"><span>×</span><input inputmode="numeric" placeholder="' + (p.r || String(x.r).split(/[–-]/)[0]) + '" value="' + (d ? d.r : '') + '" data-i="' + i + '" data-j="' + j + '" data-f="r"><button data-a="ok" data-i="' + i + '" data-j="' + j + '">' + icon('check') + '</button></div>'; }).join('') + '</div></div>'; };
  const n = () => Object.values(log.sets).reduce((a, x) => a + x.filter(Boolean).length, 0);
  const draw = () => { sheet('<h2>' + esc(D.n) + '</h2><p>' + esc(S.gym ? S.gym.n : '') + ' · ' + esc(S.prog.name) + '</p>' + D.ex.map(row).join('') +
      '<div class="row"><button class="btn go" data-a="fin"' + (n() ? '' : ' disabled') + '>Finish workout · ' + n() + ' sets</button></div>',
    (a, b) => { const x = D.ex[+b.dataset.i], j = +b.dataset.j;
      if (a === 't') { const L = log.sets[x.n] = log.sets[x.n] || []; L[j] = L[j] ? null : { w: 0, r: x.r }; save(); keep(); }
      else if (a === 'ok') { const sh = $('#sheet'), q = f => sh.querySelector('input[data-i="' + b.dataset.i + '"][data-j="' + j + '"][data-f="' + f + '"]');
        const w = q('w').value || q('w').placeholder, r = q('r').value || q('r').placeholder; if (!(+w >= 0) || !(+r > 0)) return toast('Enter weight and reps');
        const L = log.sets[x.n] = log.sets[x.n] || []; L[j] = { w: +w, r: +r }; save(); buzz(10); keep(); }
      else if (a === 'fin') { const sets = {}; for (const k in log.sets) { const v = log.sets[k].filter(Boolean); if (v.length) sets[k] = v; }
        S.logs.push({ at: Date.now(), day: D.n, sets, gym: S.gym && S.gym.n }); S.prog.next = (S.prog.next || 0) + 1; S.done['gym:' + day()] = Date.now(); S.live = null; save(); closeSheet();
        const wk = S.logs.filter(l => Date.now() - l.at < 7 * 864e5).length; toast('Workout done · ' + n() + ' sets · ' + wk + ' this week'); lastIds = ''; tick(); } }); };
  const keep = () => { const sc = $('#sheet').scrollTop; draw(); $('#sheet').scrollTop = sc; };
  draw();
}
function profile() {
  const CS = campaignsOf(S), pc = passed(S), open = slotsOpen(S);
  const wk = S.logs.filter(l => Date.now() - l.at < 7 * 864e5).length, spots = S.visits.filter(v => v.id.startsWith('mini:')).length;
  const U = Object.keys(S.unlocked).map(byId).filter(Boolean);
  sheet('<h2>' + (CS.length ? CS.map(c => '<span style="color:' + c.c + '">' + esc(c.short) + '</span>').join(' · ') : 'You') + '</h2><div class="stats"><div class="stat"><b>' + U.length + '</b><small>districts</small></div><div class="stat"><b>' + spots + '</b><small>spots found</small></div><div class="stat"><b>' + wk + '</b><small>workouts this week</small></div></div>' +
    '<h3>Campaigns · ' + pc + ' missions passed</h3><div class="list">' + SLOTS.map((need, i) => {
      const c = CS[i];
      if (c) return '<button class="li" data-a="slot" data-i="' + i + '"><span class="ic" style="color:' + c.c + ';background:' + c.c + '22">' + icon(c.ic) + '</span><span><b>' + esc(c.n) + '</b><small>Slot ' + (i + 1) + ' · tap to swap</small></span></button>';
      if (i < open) return '<button class="li" data-a="slot" data-i="' + CS.length + '"><span class="ic">' + icon('spark') + '</span><span><b>Add a campaign</b><small>Slot ' + (i + 1) + ' is open</small></span></button>';
      return '<div class="li locked"><span class="ic">' + icon('lock') + '</span><span><b>Slot ' + (i + 1) + ' locked</b><small>Pass ' + need + ' missions to unlock · ' + Math.min(pc, need) + '/' + need + '</small></span><span class="bar"><i style="width:' + Math.round(Math.min(pc, need) / need * 100) + '%"></i></span></div>';
    }).join('') + '</div>' +
    '<h3>Friends</h3><p class="note">Friends on your map, and seeing where they’re heading, switch on once accounts are connected.</p>' +
    '<h3>Unlocked</h3><div class="list">' + (U.length ? U.map(f => { const L = S.minis[f.id] || []; return '<button class="li" data-a="d" data-d="' + f.id + '"><span class="ic">' + icon('map') + '</span><span><b>' + esc(dname(f)) + '</b><small>' + L.filter(s => S.done['mini:' + f.id + ':' + s.n]).length + '/' + L.length + ' spots found</small></span></button>'; }).join('') : '<p class="note">None yet. Your first move unlocks one.</p>') + '</div>' +
    '<h3>Settings</h3><div class="list">' +
    '<button class="li" data-a="int"><span class="ic">' + icon('car') + '</span><span><b>Range</b><small>' + (RANGES.find(r => r[0] === (S.range || 35)) || [0, '30 min'])[1] + ' drive</small></span></button>' +
    '<button class="li" data-a="gym"><span class="ic">' + icon('gym') + '</span><span><b>Gym & window</b><small>' + esc(S.gym ? S.gym.n + ' · ' + S.win : 'Not set') + '</small></span></button>' +
    '<button class="li" data-a="prog"><span class="ic">' + icon('pen') + '</span><span><b>Your program</b><small>' + esc(S.prog ? S.prog.name + ' · next: ' + today().n : 'Not set') + '</small></span></button>' +
    '<button class="li" data-a="reset"><span class="ic">' + icon('reset') + '</span><span><b>Start over</b><small>' + (FRESH ? 'Test mode: every launch is a new save' : 'Clears everything on this device') + '</small></span></button></div>' +
    '<p class="note">Places: © OpenStreetMap contributors. Districts: City of Miami GIS, Miami-Dade County GIS.</p>',
    (a, b) => {
      if (a === 'd') { closeSheet(); const f = byId(b.dataset.d); map.fitBounds([[f.bb[0], f.bb[1]], [f.bb[2], f.bb[3]]], { padding: 80 }); showDistrict(f); }
      else if (a === 'slot') { closeSheet(); const i = +b.dataset.i; chooseCampaign(() => toast(resolve(picks(S)[i]).n + (i ? ' added' : ' · campaign set')), true, i); }
      else if (a === 'int') { rangeSheet(() => { closeSheet(); lastIds = ''; tick(); }); }
      else if (a === 'gym') gymSheet(() => { closeSheet(); lastIds = ''; tick(); });
      else if (a === 'prog') programSheet(() => { closeSheet(); lastIds = ''; tick(); });
      else if (a === 'reset') { if (FRESH || confirm('Start over? This clears your districts and progress on this device.')) reset(); }
    });
}
$('#me-btn').onclick = profile;
$('#dist-pill').onclick = profile;
$('#world').onclick = () => { if (!map) return; const out = map.getZoom() > 5; map.flyTo(out ? { center: [me.x, me.y], zoom: 1.6, pitch: 0, bearing: 0, duration: 2600, essential: true } : { center: [me.x, me.y], zoom: 14.3, pitch: 50, bearing: -18, duration: 3200, curve: 1.6, essential: true }); };
$('#locate').onclick = () => map && map.flyTo({ center: [me.x, me.y], zoom: 15, pitch: 50, duration: 800 });
setInterval(() => { const n = unlockedCount(); $('#dist-n').textContent = n; $('#dist-pill small').textContent = n === 1 ? ' district' : ' districts'; }, 1000);

setInterval(() => { if (map && document.visibilityState === 'visible' && !focus) render(); }, 15000);
let tt;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2600); }
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch { } }

window.VM = { S, get me() { return me; }, set me(v) { me = v; tick(); }, tick, get list() { return list; }, get map() { return map; }, DIST };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
boot();
