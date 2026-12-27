import { S, save, reset, day, km, fmtKm, walkMin, howFar, esc, TEST as FRESH , LIGHT, setTheme } from './store.js';
import { icon } from './icons.js';
import { buildProgram, readPdf, today, last } from './training.js';
import { CAMPAIGNS, MORE, SLOTS, XP, campaignOf, campaignsOf, picks, resolve, passed, slotsOpen } from './campaigns.js';
import { loadWorld, addLayers, DIST, districtAt, isUnlocked, unlock, dname, center, minisFor, miniSpec, setTarget, unlockedCount, ANCH, byId } from './world.js';
import { unsafe, REFUSE } from './safety.js';
import { loadScout, moves, exploreMove, gymState, WIN, timing, KIND, GYM_C, worldEvents, WORLD_XP } from './director.js';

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
    me = { x: p.coords.longitude, y: p.coords.latitude, acc: p.coords.accuracy || 50, spd: p.coords.speed, sim: false };
    if (!gotGps) { gotGps = true; map && map.jumpTo({ center: [me.x, me.y] }); }
    tick();
  }, () => tick(), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}

/* ---------------- map ---------------- */
// GTA-style camera: the tilt follows the zoom. Zoomed out it's flat and top-down; zooming in it leans smoothly into 3D,
// one continuous move, and it stops before the camera reaches the rooftops.
const MAXZ = 17;
let flat2d = false;   // 2D View: stay top-down at every zoom
const pitchFor = z => { if (flat2d) return 0; const t = Math.min(1, Math.max(0, (z - 11) / 5)); return Math.round(58 * t * t * (3 - 2 * t) * 10) / 10; };
// Light map = a clean illustration in the GTA 6 colour philosophy: lavender-grey land, periwinkle blocks,
// bright turquoise water, mint parks, sand-yellow beaches, near-white roads. Close up it tilts into soft 3D blocks.
const GL = { land: '#c6c5d0', block: '#bcbccb', road: '#eceaf1', roadEdge: '#b2b1c0', minor: '#e1e0e8', bldg: '#8a9cc0', bldgFlat: '#a3b0cc',
  water: '#4cb8d6', ocean: '#2f97c2', park: '#86c4a0', wood: '#7cb995', sand: '#f1dc93', label: '#666a7c' };
// GTA night: the map from the trailer. Navy land, blue-violet blocks, emerald parks, purple water.
const GD = { land: '#252a4d', block: '#2b3157', road: '#9496ad', roadEdge: '#4b4f72', minor: '#5d6184', bldg: '#4f5d96', bldgFlat: '#3d487b', water: '#393a7a', ocean: '#10122b', park: '#0f7f57', wood: '#0c6c4b', sand: '#7d7150', label: '#d6d8ea' };
const G = LIGHT ? GL : GD;
function gtaPaint(l) {
  const id = l.id, P = l.paint || (l.paint = {});
  if (/^park$|landcover_wood|landcover_grass/.test(id)) { P['fill-color'] = /wood/.test(id) ? G.wood : G.park; P['fill-opacity'] = 1; }
  else if (id === 'landuse_residential') { P['fill-color'] = G.block; }
  else if (id === 'waterway') P['line-color'] = G.water;
  else if (id === 'building') { P['fill-color'] = G.bldgFlat; P['fill-outline-color'] = G.bldg; }
  else if (/casing/.test(id) && l.type === 'line') P['line-color'] = G.roadEdge;
  else if (/(major|motorway)_(inner|bridge_inner)|^highway_motorway_inner/.test(id)) P['line-color'] = G.road;
  else if (/highway_minor|highway_path|subtle/.test(id)) P['line-color'] = G.minor;
  else if (/^road_area_pier|^road_pier/.test(id)) P[l.type === 'fill' ? 'fill-color' : 'line-color'] = G.land;
  else if (/^label_|highway-name|water_name|waterway_line_label/.test(id) && l.type === 'symbol') { P['text-color'] = /water/.test(id) ? (LIGHT ? '#1d6f8f' : '#a9b3ff') : G.label; P['text-halo-color'] = LIGHT ? 'rgba(255,255,255,0.55)' : 'rgba(16,18,43,0.7)'; }
}
let map, meMk, list = [], sel = 0, focus = null, extra = [], map_moved = () => {}, closed = false;   // closed: you shut the panel to look around; any pin brings it back   // extra: moves you asked for ("Find a move here"); they stay until done or closed
 // focus: a mini spot or a district shown in the card instead of the moves
async function boot() {
  const [geo, style] = await Promise.all([loadWorld(), fetch('https://tiles.openfreemap.org/styles/positron').then(r => r.json()), loadScout()]);
  // darker, cleaner base + 3D buildings
  for (const l of style.layers) {
    if (l.type === 'background') l.paint = { 'background-color': G.land };
    if (l.id === 'water') l.paint['fill-color'] = ['interpolate', ['linear'], ['zoom'], 8, G.ocean, 13, G.water];
    gtaPaint(l);
  }
  style.layers.splice(style.layers.findIndex(l => l.id === 'waterway'), 0,
    { id: 'beach', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': G.sand } },
    { id: 'beach-use', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', filter: ['==', ['get', 'class'], 'beach'], paint: { 'fill-color': G.sand } });
  // GTA-soft skyline: low blocks true to size, towers squashed so the camera never ends up inside one
  style.layers.push({ id: 'building-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
    paint: { 'fill-extrusion-color': G.bldg, 'fill-extrusion-vertical-gradient': true, 'fill-extrusion-height': ['let', 'h', ['coalesce', ['get', 'render_height'], 8], ['case', ['<=', ['var', 'h'], 30], ['var', 'h'], ['+', 30, ['*', ['-', ['var', 'h'], 30], 0.3]]]], 'fill-extrusion-base': ['let', 'b', ['coalesce', ['get', 'render_min_height'], 0], ['case', ['<=', ['var', 'b'], 30], ['var', 'b'], ['+', 30, ['*', ['-', ['var', 'b'], 30], 0.3]]]], 'fill-extrusion-opacity': LIGHT ? 1 : 0.85 } });
  // keep the real points of interest loaded (invisible) so districts can be filled with spots
  style.layers.push({ id: 'poi-data', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 13, paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
  style.projection = { type: 'globe' };
  style.sky = LIGHT ? { 'sky-color': '#8fc3ff', 'horizon-color': '#dcebff', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-color': '#eef3fa', 'fog-ground-blend': 0.25, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.6, 9, 0] } : { 'sky-color': '#050814', 'horizon-color': '#1b2a52', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-color': '#0a1022', 'fog-ground-blend': 0.25,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.6, 9, 0] };
  const intro = !sessionStorage.getItem('vm-intro'); sessionStorage.setItem('vm-intro', '1');
  map = new maplibregl.Map({ container: 'map', style, center: [me.x, me.y], zoom: intro ? 1.4 : 14.3, pitch: intro ? 0 : pitchFor(14.3), bearing: intro ? 0 : -18, maxPitch: 60, minZoom: 0.8, maxZoom: MAXZ,
    attributionControl: { compact: true }, pixelRatio: Math.min(devicePixelRatio || 1, 2), fadeDuration: 0 });
  map.on('load', () => { watchGl();
    addLayers(map, geo);
    map.addSource('route', { type: 'geojson', data: line() });
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 4, 'line-dasharray': [0.1, 1.8], 'line-opacity': 0.95 } });
    map.on('click', 'fog', e => { if (e.defaultPrevented || Date.now() < quietUntil) return; const f = byId(e.features[0].id); if (f) showDistrict(f); });
    map.on('click', e => { if (TEST && e.originalEvent.altKey) { me = { x: e.lngLat.lng, y: e.lngLat.lat, acc: 5, sim: true }; tick(); } });
    map.on('idle', () => { refreshMinis(); }); map.on('pitchend', () => map_moved()); map_moved(); bar();
    // pinch/scroll zoom: lean the camera every frame without interrupting the gesture; animations carry their own pitch
    map.touchPitch.disable();
    map.on('zoom', () => { if (map.isEasing()) return; const p = pitchFor(map.getZoom()), t = map.transform; if (Math.abs(t.pitch - p) < 0.05) return; t.setPitch ? t.setPitch(p) : (t.pitch = p); map.triggerRepaint(); });
    map.on('zoomend', () => { const p = pitchFor(map.getZoom()); if (Math.abs(map.getPitch() - p) > 0.5 && !map.isEasing()) map.easeTo({ pitch: p, duration: 300 }); });
    meMk = new maplibregl.Marker({ element: el('div', 'me' + (me.sim ? ' sim' : '')) }).setLngLat([me.x, me.y]).addTo(map);
    tick(); render();
    if (intro) setTimeout(() => map.flyTo({ center: [me.x, me.y], zoom: 14.3, pitch: pitchFor(14.3), bearing: -18, duration: 4200, curve: 1.6, essential: true }), 600);
    if (!S.onboarded) setTimeout(onboarding, intro ? 4400 : 0);
    else if (!picks(S).length) setTimeout(() => chooseCampaign(() => toast(campaignOf(S).n + ' · campaign started')), intro ? 4400 : 400);
  });
  map.on('zoom', () => { const z = map.getZoom(); document.body.classList.toggle('far', z < 13); document.body.classList.toggle('space', z < 6); document.body.classList.toggle('mid', z < 11); });
  startGps();
  setInterval(tick, 30000);
  // coming back from Apple Maps: get a fresh fix right away so arrival is checked the moment you open the app
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.geolocation && !qs.get('sim')) navigator.geolocation.getCurrentPosition(p => { me = { x: p.coords.longitude, y: p.coords.latitude, acc: p.coords.accuracy || 50, spd: p.coords.speed, sim: false }; tick(); }, () => tick(), { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }); });
}
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

/* ---------------- the loop ---------------- */
let lastIds = '';
const DAILY = 4;
const doneToday = () => Object.entries(S.done).filter(([k, t]) => /^(scout|x):/.test(k) && day(new Date(t)) === day()).length;
function tick() {
  if (!map) return;
  meMk && meMk.setLngLat([me.x, me.y]) && meMk.getElement().classList.toggle('sim', me.sim);
  $('#banner').hidden = !me.sim || !S.onboarded;
  $('#banner').textContent = qs.get('sim') || TEST ? 'TEST LOCATION' : 'Waiting for your location…';
  extra = extra.filter(m => !S.done[m.id]);
  let career = [...extra, ...moves(me).filter(m => !extra.some(x => x.id === m.id))];
  // Daily limit: after DAILY missions the career board rests until tomorrow. The gym and dated World Events stay.
  if (doneToday() >= DAILY) career = [{ id: 'rest', kind: 'rest' }, ...career.filter(m => m.kind === 'gym')];
  list = [...career, ...worldEvents(me)];   // World Events sit alongside, after your career missions: never the headline
  headsUp();
  const ids = list.map(m => m.id).join();
  if (ids !== lastIds) { const first = !lastIds; lastIds = ids; if (sel >= list.length) sel = 0; drawPins();
    if (first && list[sel] && !woMk && !focus) setTimeout(() => { if (!document.body.classList.contains('revealing')) fly(list[sel]); }, 400); }   // open on the headline mission, not on an empty map
  arrival(); refreshMinis(); slotCheck();
  route(); render();
}
const cur = () => focus && focus.kind === 'mini' ? focus : list[sel];

// GPS arrival: being there is the only way to complete something.
function near(m) { const r = (m.r || 0.09) + Math.min(me.acc || 0, 120) / 2000; return !me.sim || TEST || qs.get('sim') ? km(me, m) <= r : false; }
// Being there means staying there: driving past doesn't count. You have to be within range, not moving at
// driving speed, for a few minutes (missions 5 min, spots 3 min). Step away and the clock starts over.
const DWELL = { mission: 5 * 6e4, spot: 3 * 6e4 }, here = {}, need_ = {};
const moving = () => me.spd != null && me.spd > 4;   // over ~14 km/h: in a car, not on foot
function stayed(id, need) {
  if (moving()) { delete here[id]; return false; }
  if (!here[id]) { here[id] = Date.now(); need_[id] = need; toast('You’re here. Stay ' + Math.round(need / 6e4) + ' min to count it.'); }
  return Date.now() - here[id] >= need;
}
const stayLeft = m => here[m.id] && near(m) ? Math.max(0, here[m.id] + need_[m.id] - Date.now()) : null;
function arrival() {
  for (const m of list) { if (m.kind === 'rest') continue;
    if (!near(m)) { delete here[m.id]; continue; }
    if (S.done[m.id]) continue;
    if (m.kind === 'gym') { if (!S.checkin || S.checkin.d !== day()) { S.checkin = { d: day(), at: Date.now() }; save(); toast('Checked in at ' + S.gym.n); } continue; }
    if (m.soon || m.state === 'up') continue;
    if (!stayed(m.id, DWELL.mission)) continue;
    delete here[m.id]; complete(m); return;
  }
  const f = districtAt(me.x, me.y);
  // Open the app inside a locked district (on foot, real GPS) and it unlocks right there, with its spots.
  if (f && !isUnlocked(f) && !moving() && (!me.sim || qs.get('sim')) && S.onboarded && $('#sheet').hidden && !document.querySelector('#unlock:not([hidden])')) { if (unlock(f)) { cinematic(f); return; } }
  // one spot at a time: the one you picked, or else the closest. Sitting in a food court doesn't clear six spots at once.
  const cand = f ? (S.minis[f.id] || []).filter(z => near(z) && !S.done['mini:' + f.id + ':' + z.n]).sort((a, b) => km(me, a) - km(me, b)) : [];
  const pick = cand.find(z => focus && focus.id === 'mini:' + f.id + ':' + z.n) || cand[0];
  if (f) for (const s of S.minis[f.id] || []) {   // the whole map is open: spots count anywhere
    const id = 'mini:' + f.id + ':' + s.n;
    if (!near(s) || s !== pick) { delete here[id]; continue; }
    if (!S.done[id] && stayed(id, DWELL.spot)) { delete here[id]; S.done[id] = Date.now(); S.visits.push({ id, n: s.n, x: s.x, y: s.y, d: f.id, at: Date.now() }); save();
      const L = S.minis[f.id], n = L.filter(z => S.done['mini:' + f.id + ':' + z.n]).length;
      gainXP(XP.spot); toast('Found ' + s.n + ' · ' + n + '/' + L.length + ' in ' + dname(f) + ' · +' + XP.spot + ' XP'); drawPins(); }
  }
}
function slotCheck() {
  const o = slotsOpen(S); if (S.slotsSeen == null) { S.slotsSeen = o; save(); return; }
  if (o <= S.slotsSeen) return; S.slotsSeen = o; save();
  setTimeout(() => { const u = $('#unlock'); u.innerHTML = '<div><small>CHARACTER PROGRESSION</small><b>New campaign slot</b><em>Slot ' + o + ' of 4 · add another character</em></div>'; u.hidden = false; buzz([30, 60, 30]);
    setTimeout(() => { u.hidden = true; if (picks(S).length < o) chooseCampaign(() => toast(resolve(picks(S)[picks(S).length - 1]).n + ' added'), true, picks(S).length); }, 2700); }, 3200);
}
// XP: the number top right. It adds up from everything you actually do, and opens campaign slots.
function gainXP(n) {
  if (!n) return; S.xp = (S.xp || 0) + n; save();
  const e = el('div', 'xp-pop', '+' + n + ' XP'); document.body.appendChild(e); setTimeout(() => e.remove(), 2200); bar && bar();
}
// Gym momentum: sessions with no more than 2 days between them build a streak; each one in a row adds a little.
function gymStreak() {
  const days = [...new Set(S.logs.map(l => day(new Date(l.at))))].sort().reverse(); let n = 0, prev = new Date(day() + 'T12:00');
  for (const d of days) { const t = new Date(d + 'T12:00'); if ((prev - t) / 864e5 > 2.5) break; n++; prev = t; }
  return n;   // sessions already in the current streak, before today's
}
function complete(m) {
  S.done[m.id] = Date.now(); S.visits.push({ id: m.id, n: m.p, x: m.x, y: m.y, at: Date.now() });
  if (S.way === m.id) S.way = null;
  if (m.kind === 'world') { gainXP(WORLD_XP); missionPassed(m.ev.short || m.t, '+' + WORLD_XP + ' XP · you were there', m.c, 'WORLD EVENT'); focus = null; sel = 0; lastIds = ''; tick(); return; }
  save();
  const f = districtAt(m.x, m.y), xp = m.kind === 'explore' ? XP.explore : m.role === 'side' ? XP.side : XP.main;
  gainXP(xp);
  if (f && unlock(f)) cinematic(f); else toast('Mission complete · ' + m.t + ' · +' + xp + ' XP');
  focus = null; lastIds = ''; tick();
}
// District title art: shown once, the first time a district unlocks. 12 transparent @3x wordmarks (1170×780).
const ART = [[/wynwood/i, 'wynwood'], [/sunny isles/i, 'sunny-isles-beach'], [/^brickell key$/i, 'brickell-key'], [/coral gables/i, 'coral-gables'],
  [/little haiti/i, 'little-haiti'], [/key biscayne/i, 'key-biscayne'], [/overtown/i, 'overtown'], [/aventura/i, 'aventura'],
  [/design district/i, 'design-district'], [/little havana/i, 'little-havana'], [/^midtown$/i, 'midtown'], [/surfside/i, 'surfside']];
const artFor = f => ART.find(a => a[0].test(f.properties.n));
setTimeout(() => ART.forEach(a => { if (a[1]) new Image().src = 'assets/districts/' + a[1] + '.webp'; }), 4000);   // preload once the map is up
function cinematic(f) {
  const n = (ANCH[f.id] || []).length;
  const u = $('#unlock'), a = artFor(f), more = a ? '<em class="dsub">New missions available</em>' : '<em>' + unlockedCount() + ' of ' + DIST.length + ' · new missions available</em>';
  u.classList.toggle('art', !!a); document.body.classList.add('revealing'); gainXP(XP.district);
  u.innerHTML = !a ? '<div><small>DISTRICT UNLOCKED</small><b>' + esc(dname(f)) + '</b>' + more + '</div>'
    : '<div><small class="du">DISTRICT UNLOCKED</small>' + '<img class="dart" src="assets/districts/' + a[1] + '.webp" width="390" height="260" alt="' + esc(dname(f)) + '">' + more + '</div>';
  u.hidden = false; buzz([30, 60, 30]);
  const b = f.bb; { const cam = map.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80 }); map.flyTo({ ...cam, zoom: Math.min(cam.zoom, MAXZ), pitch: pitchFor(cam.zoom), duration: 1800 }); }
  setTimeout(() => { u.hidden = true; document.body.classList.remove('revealing'); minisFor(f, true); drawPins(); const n = (S.minis[f.id] || []).length; if (n) { const L = S.minis[f.id].map(z => ({ z, d: km(me, z) })).sort((a, b) => a.d - b.d), z = L[0].z, sp = miniSpec(z.c); focus = { id: 'mini:' + f.id + ':' + z.n, kind: 'mini', c: '#3fe0d0', k: 'You’re in · ' + n + ' spots to find', t: sp[2](z.n), h: sp[3], x: z.x, y: z.y, p: z.n, ic: sp[0], did: f.id }; drawMinis(); render(); } }, a ? 3800 : 2700);
}

/* ---------------- pins ---------------- */
let pinMk = [], miniMk = [];
function drawPins() {
  pinMk.forEach(m => m.remove()); pinMk = [];
  list.forEach((m, i) => { if (m.kind === 'rest') return;
    const tm = m.win && !m.win.always && (!m.win.span || m.kind === 'world') ? (new Date() < m.win.go ? (m.kind === 'world' && day(m.win.go) !== day() ? m.win.go.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : pinTime(m)) : 'LIVE') : '';
    const e = el('div', 'pw' + (i === sel && !focus ? ' main sel' : i === 0 ? ' main' : '') + (tm === 'LIVE' ? ' live' : '') + (m.state === 'up' ? ' up' : '') + (m.kind === 'gym' ? ' gym' : '') + (m.kind === 'world' ? ' world c-world' : m.kind === 'gym' ? ' c-gym' : ' c-career'), '<div class="pin"><span>' + icon(m.ic) + '</span></div>' + (tm ? '<em>' + tm + '</em>' : '') + (i === sel && !focus ? '<u>' + fmtKm(km(me, m)) + '</u>' : ''));
    e.style.setProperty('--c', m.c);
    e.onclick = ev => { ev.stopPropagation(); closed = false; if (woMk && m.kind !== 'gym') woClose(); focus = null; sel = i; S.way = S.way; render(); drawPins(); fly(m); };
    pinMk.push(new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat([m.x, m.y]).addTo(map));
  });
  setTarget((list[sel] || {}).did ?? null);
  drawMinis();
  if (S.live && S.live.d === day() && S.gym && S.prog && !woMk && atGym()) woPanel(false);   // a workout in progress comes back when you're at your gym
}
function spotFocus(id, s) { closed = false; const sp = miniSpec(s.c); focus = { id: 'mini:' + id + ':' + s.n, kind: 'mini', c: '#3fe0d0', k: dname(byId(id)) + ' · spot', t: sp[2](s.n), h: sp[3], x: s.x, y: s.y, p: s.n, ic: sp[0], did: +id }; render(); drawMinis(); }
function drawMinis() {
  miniMk.forEach(m => m.remove()); miniMk = [];
  for (const id of Object.keys(S.minis)) for (const s of S.minis[id] || []) {
    const mid = 'mini:' + id + ':' + s.n, sp = miniSpec(s.c);
    const e = el('div', 'mini c-spot' + (S.done[mid] ? ' done' : '') + (focus && focus.id === mid ? ' sel' : ''), S.done[mid] ? icon('check') : icon(sp[0]));
    e.style.setProperty('--c', '#3fe0d0');
    e.onclick = ev => { ev.stopPropagation(); spotFocus(id, s); fly(s); };
    miniMk.push(new maplibregl.Marker({ element: e }).setLngLat([s.x, s.y]).addTo(map));
  }
}
let mt = 0;
function refreshMinis() { // the whole map is open: fill spots for the districts on screen once you're zoomed in
  if (Date.now() - mt < 4000 || !map || map.getZoom() < 14) return; mt = Date.now();
  const b = map.getBounds(); let changed = false;
  for (const f of DIST) { const [x0, y0, x1, y1] = f.bb; if (x1 < b.getWest() || x0 > b.getEast() || y1 < b.getSouth() || y0 > b.getNorth()) continue;
    const had = (S.minis[f.id] || []).length; if (had < 3) { minisFor(f); if ((S.minis[f.id] || []).length !== had) changed = true; } }
  if (changed) drawMinis();
}

function pinTime(m) { const g = m.win.go, now = new Date(); const h = g.toLocaleTimeString(undefined, { hour: 'numeric', minute: g.getMinutes() ? '2-digit' : undefined });
  return day(g) === day(now) ? h : g.toLocaleDateString(undefined, { weekday: 'short' }) + ' ' + h; }
function fly(p) { if (!p || p.x == null) return; const z = Math.min(MAXZ, Math.max(map.getZoom(), 15)); map.flyTo({ center: [p.x, p.y], zoom: z, pitch: pitchFor(z), padding: { top: Math.round(innerHeight * 0.5), bottom: 30, left: 0, right: 0 }, duration: 900 }); }

/* ---------------- waypoint ---------------- */
const line = () => { const m = S.way && [...list, focus].find(x => x && x.id === S.way); return { type: 'FeatureCollection', features: m ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[me.x, me.y], [m.x, m.y]] } }] : [] }; };
function route() { const s = map && map.getSource('route'); s && s.setData(line()); }

/* ---------------- the card ---------------- */
// Missions use the objective-panel look and sit above their own waypoint on the map. Districts/spots without a pin fall back to the bottom.
let cardMk = null;
function placeCard(m) { const c = $('#card'); if (!map) return;
  if (m && m.x != null && (!focus || focus.kind === 'mini')) { if (!cardMk) { const h = el('div', 'cardpin'); cardMk = new maplibregl.Marker({ element: h, anchor: 'bottom', offset: [0, -60] }).setLngLat([m.x, m.y]).addTo(map);
      ['pointerdown', 'wheel', 'dblclick'].forEach(t => h.addEventListener(t, ev => ev.stopPropagation(), { passive: true })); map.on('move', () => cardMk && sidestep(cardMk, $('#card'), -60)); }
    if (c.parentElement !== cardMk.getElement()) cardMk.getElement().appendChild(c);
    cardMk.setLngLat([m.x, m.y]); c.classList.add('float'); requestAnimationFrame(() => sidestep(cardMk, c, -60)); }
  else { if (c.parentElement !== document.body) document.body.appendChild(c); c.classList.remove('float'); } }
const HOURGLASS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9"/><path class="sand-t" d="M9 6.5h6l-3 3.5z" fill="currentColor" stroke="none"/><path class="sand-b" d="M8.5 19.5c1-1.8 2.2-2.6 3.5-2.6s2.5.8 3.5 2.6z" fill="currentColor" stroke="none"/><path class="sand-s" d="M12 11v6"/></svg>';
function render() {
  const c = $('#card'), m = cur();
  if (m && m.kind === 'rest') { placeCard(null); if (closed) { c.innerHTML = ''; return; }
    const mid = new Date(); mid.setHours(24, 0, 0, 0); const left = mid - Date.now(), h = Math.floor(left / 36e5), mn = Math.floor(left % 36e5 / 6e4);
    c.style.setProperty('--c', '#9aa0ae');
    c.innerHTML = '<button class="gp-x" data-a="close" aria-label="Close">×</button><div class="gp-h"><span class="gp-ic hg">' + HOURGLASS + '</span><div class="gp-tw"><div class="gp-t">You’re good for today</div><div class="gp-st"><i class="sq"></i>' + DAILY + ' missions done</div></div></div>' +
      '<dl class="gp-rows"><div><dt>NEXT BATCH</dt><dd class="mu">in ' + (h ? h + 'h ' : '') + mn + 'm</dd></div></dl>' + (list.length > 1 ? '<div class="dots">' + list.map((_, i) => '<b' + (i === sel ? ' class="on"' : '') + '></b>').join('') + '</div>' : '');
    return; }
  placeCard(m);
  if (!S.onboarded) { c.innerHTML = ''; return; }
  if (focus && focus.kind === 'district') return;
  if (closed) { c.innerHTML = ''; return; }
  if (!m) { c.style.setProperty('--c', '#9aa0ae'); c.innerHTML = '<div class="gp-h"><span class="gp-ic">' + icon('spark') + '</span><div class="gp-t">Nothing for ' + esc((campaignOf(S) || { n: 'you' }).n) + ' yet</div></div><div class="gp-hk">No filler. Your next mission lands here. Widen your range or switch campaign in your profile.</div>'; return; }
  const d = km(me, m), tl = timing(m), live = m.state === 'live' || (tl && tl.startsWith('Live'));
  if (S.way !== m.id) { S.way = m.id; save(); route(); }   // selecting a mission is setting its waypoint
  const wo = S.live && S.live.d === day(), W = m.kind === 'world', E = m.ev || {};
  const go = (m.kind === 'gym' && d > 0.25 && !wo ? '<button class="btn go nav sm2" data-a="dir" aria-label="Directions">' + icon('car') + '</button>' : '') + (m.kind === 'gym' ? '<button class="btn go plus" data-a="log" aria-label="Start workout">' + (wo ? '<span class="ptime">' + (clockLeft() < 0 ? '+' + mmss(-clockLeft()) : mmss(clockLeft())) + '</span>' : '+') + '</button>'
    : d > 0.25 ? '<button class="btn go nav" data-a="dir" aria-label="Directions">' + icon('car') + '</button>' : '');   // no directions when you're already there
  c.style.setProperty('--c', m.cc || m.c);
  const role = W ? 'World Event · ' + m.k.split(' · ')[1] : m.kind === 'mini' ? m.k : (m.state === 'up' ? 'Upcoming' : m.role === 'side' ? 'Side mission' : 'Main mission') + ' · ' + m.k.split(' · ')[0];
  const sl = m.kind !== 'gym' && !S.done[m.id] ? stayLeft(m) : null;
  const place = m.kind === 'gym' ? (S.gym ? S.gym.n : '') : W ? m.p : m.t.includes((m.p || '').split(',')[0]) ? '' : (m.p || '').split(',')[0];
  // the rows: when · entry · distance, values coloured like GTA's (green = good to go)
  const when = sl != null ? ['You’re here · ' + mmss(sl) + ' left', 'ok'] : m.kind === 'gym' ? [wo ? 'Workout running' : 'Today', wo ? 'ok' : ''] : W ? [evWhen(m), live ? 'ok' : ''] : m.kind === 'mini' ? null : live ? [tl && tl.startsWith('Live') ? tl : 'Live now', 'ok'] : tl ? [tl, ''] : null;
  const fee = W ? E.cost : m.need, entry = fee ? [/not announced/i.test(fee) ? 'TBA' : fee, /free/i.test(fee) ? 'ok' : /tba|not announced/i.test(fee) ? 'mu' : 'gold'] : null;
  const row = (k, v) => v ? '<div><dt>' + k + '</dt><dd class="' + v[1] + '">' + esc(v[0]) + '</dd></div>' : '';
  c.innerHTML = '<button class="gp-x" data-a="close" aria-label="Close">×</button><div class="gp-h"><span class="gp-ic">' + icon(m.ic) + '</span><div class="gp-tw"><div class="gp-t">' + esc(m.t) + '</div>' +
      '<div class="gp-st">' + (live ? '<i class="dot"></i>' : '<i class="sq"></i>') + esc(role) + '</div></div>' + go + '</div>' +
    (m.h && m.kind !== 'gym' && !W ? '<div class="gp-hk">' + esc(m.h) + '</div>' : '') +
    (place ? '<div class="gp-pl">' + icon('pin') + esc(place) + '</div>' : '') +
    '<dl class="gp-rows">' + row('When', when) + row('Entry', entry) + row('Distance', [howFar(d), '']) + '</dl>' +
    '<div class="more">' + (m.w ? '<div class="gp-w">' + esc(m.w) + '</div>' : '') + (m.chk ? '<div class="chk">' + icon('clock') + esc(m.chk) + '</div>' : '') +
      (W && E.link ? '<a class="btn ev-go" href="' + esc(E.link) + '" target="_blank" rel="noopener">' + (/rsvp/i.test(E.cost || '') ? 'RSVP' : 'Tickets & info') + ' · ' + esc(E.short || E.t) + ' ↗</a>'
        : m.src ? '<a class="gp-src" href="' + esc(m.src) + '" target="_blank" rel="noopener">' + icon('check') + (m.ver ? 'Verified ' + new Date(m.ver + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' : '') + esc(m.srcn || 'Source') + ' ↗</a>' : '') +
      (m.sid ? '<button class="nh" data-a="nh">Not happening? Tell us</button>' : '') +
      (focus ? '<button class="nh" data-a="back">Back</button>' : sel && list[0] && list[0] !== m ? '<button class="nh" data-a="career">Back to ' + esc(list[0].t) + '</button>' : '') + '</div>' +
    (!focus && list.length > 1 ? '<div class="dots">' + list.map((_, i) => '<b data-a="dot" data-i="' + i + '" class="' + (i === sel ? 'on' : '') + '"></b>').join('') + '</div>' : '');
}
$('#card').addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); const m = cur();
  if (!a) { $('#card').classList.toggle('open'); return; }
  const act = a.dataset.a;
  if (act === 'way') { S.way = m.id; save(); route(); render(); fly(m); toast('Waypoint set'); }
  else if (act === 'dir') openDirections(m);
  else if (act === 'dot') { sel = +a.dataset.i; drawPins(); render(); fly(list[sel]); }
  else if (act === 'next') { sel = (sel + 1) % list.length; drawPins(); render(); fly(list[sel]); }
  else if (act === 'close') { closed = true; $('#card').classList.remove('open'); render(); return; }
  else if (act === 'back') { focus = null; render(); drawMinis(); }
  else if (act === 'career') { sel = 0; drawPins(); render(); fly(list[0]); }
  else if (act === 'log') S.prog ? workoutSheet() : programSheet(() => workoutSheet());
  else if (act === 'nh') { if (confirm('Report “' + m.t + '” as not happening? It disappears from your map.')) { S.hidden[m.sid] = Date.now(); if (S.way === m.id) S.way = null; save(); lastIds = ''; tick(); toast('Thanks. Hidden and flagged for a re-check'); } }
  else if (act === 'find') { const f = byId(a.dataset.d), A = ANCH[f.id]; if (A && A.length) { const mv = { ...exploreMove(f, A[0]), role: 'side', state: 'live' }; extra = [mv, ...extra.filter(x => x.id !== mv.id)]; focus = null; lastIds = ''; tick(); sel = list.findIndex(x => x.id === mv.id); drawPins(); render(); fly(mv); } }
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
      (t && unsafe(t) ? '<p class="refuse">' + REFUSE + '</p>' :
       t && !hits.some(m => m[0].toLowerCase() === t) ? '<button class="r new" data-n="' + esc(q.value.trim()) + '" data-c="1">' + icon('spark') + 'Start “' + esc(q.value.trim()) + '” campaign</button>' : ''); };
  q.addEventListener('input', list); list();
  res.addEventListener('click', e => { const b = e.target.closest('.r'); if (!b || unsafe(b.dataset.n)) return; const n = b.dataset.n.slice(0, 40);
    custom = { id: 'x-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), n: n.replace(/^the /i, '').replace(/^./, m => m.toUpperCase()), custom: !!b.dataset.c }; list(); sync(); });
  box.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') { box.hidden = true; return; }
    if (a.dataset.a === 'play' && !a.disabled) { const onOther = cards.find(x => x.classList.contains('on')).dataset.id === 'other';
      P[slot] = onOther ? custom : { id: pick }; S.campaigns = P.filter(Boolean); delete S.campaign; save(); buzz(20); box.hidden = true; lastIds = ''; tick(); after && after(); } };
}
let GYMS = null;
const NOTGYM = /yoga|pilates|barre|dance|spin|cycl|stretch|massage|spa\b|physical therapy|chiro|swim|tennis|golf|climb/i;
async function gymSheet(after) {
  GYMS = GYMS || await fetch('data/gyms.json').then(r => r.json()).catch(() => []);
  if (!gotGps && !qs.get('sim') && navigator.geolocation) {   // never list gyms from a guessed spot
    sheet('<h2>Set your gym</h2><p>Finding where you are…</p>', () => {});
    const t0 = Date.now(); await new Promise(res => { const w = setInterval(() => { if (gotGps || Date.now() - t0 > 12000) { clearInterval(w); res(); } }, 300); });
  }
  const all = GYMS.map(g => ({ ...g, d: km(me, g) })).sort((a, b) => a.d - b.d);
  const near = all.filter(g => g.d < 8 && !NOTGYM.test(g.n)).slice(0, 3);
  let shown = near;
  const item = (g, i) => '<button class="li big" data-a="g" data-i="' + i + '"><span class="ic">' + icon('gym') + '</span><span><b>' + esc(g.n) + '</b><small>' + howFar(g.d) + '</small></span></button>';
  sheet('<h2>Set your gym</h2><input id="gq" class="q" placeholder="Search your gym" autocomplete="off"><div class="list" id="gl">' + near.map(item).join('') + '</div>' +
    '<button class="li big" data-a="here"><span class="ic">' + icon('pin') + '</span><span><b>I’m at my gym right now</b><small>Not listed? Use this spot</small></span></button>' +
    '<button class="nh" data-a="none">I don’t go to a gym</button>',
    (a, b) => {
      if (a === 'g') { const g = shown[+b.dataset.i]; S.gym = { n: g.n, x: g.x, y: g.y, a: g.a }; save(); buzz(15); after(); }
      else if (a === 'here') { if (me.sim && !qs.get('sim')) return toast('Waiting for your location…'); const n = ($('#gq').value.trim() || prompt('Gym name?') || '').trim(); if (!n) return;
        S.gym = { n, x: me.x, y: me.y, own: 1 }; save(); buzz(15); toast(n + ' saved as your gym'); after(); }
      else if (a === 'none') { S.gym = null; save(); after(); } });
  const q = $('#gq'); q.oninput = () => { const v = q.value.trim().toLowerCase();
    shown = v ? all.filter(g => g.n.toLowerCase().includes(v)).slice(0, 8) : near;
    $('#gl').innerHTML = shown.length ? shown.map(item).join('') : '<p class="note">Not in our list. If you’re there now, tap below.</p>'; };
}
function programSheet(after) {
  const lead = campaignOf(S);
  sheet('<h2>Your program</h2><div class="list">' +
    '<button class="li big" data-a="gen"><span class="ic">' + icon(lead ? lead.ic : 'gym') + '</span><span><b>Build my program</b><small>Made for ' + esc(lead ? lead.n : 'you') + '</small></span></button>' +
    '<button class="li big" data-a="pdf"><span class="ic">' + icon('pen') + '</span><span><b>Upload my PDF</b><small>Use the program you already follow</small></span></button></div>' +
    '<button class="nh" data-a="skip">Later</button><input id="pdf-in" type="file" accept="application/pdf" hidden>',
    (a) => {
      if (a === 'gen') { S.prog = buildProgram(4, 'some'); save(); toast('Program ready · ' + S.prog.days.length + ' days a week'); after(); }
      else if (a === 'skip') after();
      else if (a === 'pdf') { const inp = $('#pdf-in'); inp.onchange = async () => { const f = inp.files[0]; if (!f) return; toast('Reading your program…');
          try { const D = await readPdf(f); if (!D.length) return toast('Couldn’t find sets and reps in that PDF');
            S.prog = { name: f.name.replace(/\.pdf$/i, ''), src: 'pdf', days: D, next: 0, made: Date.now() }; save(); toast('Program loaded · ' + D.length + ' days'); after(); } catch (e) { toast('Couldn’t read that PDF'); } }; inp.click(); }
    });
}
const CLOCK = 60;   // minutes from walking in to finishing
// A real workout takes real time: under this it doesn't count. About 1.5 min per set, between 20 and 35 min.
const woMin = D => Math.min(35, Math.max(20, D.ex.reduce((a, x) => a + (x.s || 3), 0) * 1.5));
const clockLeft = () => S.live && S.live.at ? S.live.at + CLOCK * 6e4 - Date.now() : CLOCK * 6e4;
// Inside your gym, by GPS: within ~80 m of it (a little more if the fix is fuzzy indoors, never more than 120 m).
const atGym = () => !!S.gym && !(me.sim && !qs.get('sim')) && km(me, S.gym) - Math.min(me.acc || 0, 40) / 1000 < 0.08;
// A workout only passes if you actually spent it there: at least half the session (min 1 min, max 15 min needed).
const gymNeed = () => { const el = (Date.now() - S.live.at) / 1000; return Math.max(60, Math.min(900, el * 0.5)); };
const mmss = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
let clockT, woMk = null, quietUntil = 0;   // quietUntil: swallow the map tap that lands under a panel as it closes
// The workout lives on the map: a floating objective panel pinned above your gym, like an in-world mission HUD.
function workoutSheet() {
  const D = today(); if (!D) return programSheet(() => workoutSheet());
  if (!S.live || S.live.d !== day()) S.live = { d: day(), n: D.n, ok: {}, at: Date.now(), inSec: 0 };
  S.live.ok = S.live.ok || {}; S.live.open = true; save(); closeSheet();
  woPanel(true);
}
/* Objective panel: the standard UI for every checklist mission. It floats above the mission's waypoint on the map,
   keeps the city interactive, and only presents: the mission decides what the items are and what finishing means. */
function objPanel(o) {   // o: { at:[x,y], title, icon, color, items:[{id,n,sub}], done:Set-like obj, open, target(ms left) fn, foot fn, onToggle(id,on), onCollapse(open) }
  let mk = o.mk, prevPct = null;
  if (!mk) { const e = el('div', 'wo'); mk = new maplibregl.Marker({ element: e, anchor: 'bottom', offset: [0, -58] }).setLngLat(o.at).addTo(map);
    e.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'tog') { o.open = !o.open; o.onCollapse(o.open); draw(); }
      else if (b.dataset.a === 'x') { const id = b.dataset.id, on = !o.done[id]; o.done[id] = on; if (on) haptic(); mark(b, on); o.onToggle(id, on); } });
    ['touchstart', 'pointerdown', 'wheel', 'dblclick'].forEach(t => e.addEventListener(t, ev => ev.stopPropagation(), { passive: true }));
    map.on('move', () => mk.getElement().isConnected && clear()); }
  const n = () => o.items.filter(x => o.done[x.id]).length;
  function draw(popId) { const e = mk.getElement(), pct = Math.round(n() / o.items.length * 100), L = o.target();
    const order = o.items;
    e.style.setProperty('--c', o.color);
    e.innerHTML = '<div class="wo-p' + (o.open ? '' : ' min') + '"><div class="wo-h"><span class="wo-ic">' + icon(o.icon) + '</span><b>' + esc(o.title) + '</b>' +
      '<span class="wo-t' + (L < 0 ? ' over' : L < 10 * 6e4 ? ' low' : '') + '" data-clk>' + (L < 0 ? '+' + mmss(-L) : mmss(L)) + '</span><button class="wo-x" data-a="tog" aria-label="' + (o.open ? 'Collapse' : 'Expand') + '">' + (o.open ? '–' : '+') + '</button></div>' +
      '<div class="wo-g"><span>OBJECTIVES</span><span>' + n() + '/' + o.items.length + '</span></div><div class="wo-bar"><i style="width:' + (prevPct ?? pct) + '%"></i></div>' +
      (o.open ? '<div class="wo-l">' + order.map(x => '<button class="wo-r' + (o.done[x.id] ? ' on' : '') + (x.id === popId ? ' pop' : '') + '" data-a="x" data-id="' + esc(x.id) + '"><span class="wo-b">' + (o.done[x.id] ? icon('check') : '') + '</span><span><b>' + esc(x.n) + '</b><small>' + esc(x.sub) + '</small></span></button>').join('') + '</div>' +
        '<div class="wo-f">' + esc(o.foot(L)) + '</div>' : '') + '</div>';
    if (prevPct !== null && prevPct !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { const i = e.querySelector('.wo-bar i'); if (i) i.style.width = pct + '%'; }));
    prevPct = pct; requestAnimationFrame(clear); }
  function mark(row, on) { const e = mk.getElement(), pct = Math.round(n() / o.items.length * 100);
    row.classList.toggle('on', on); row.classList.remove('pop'); void row.offsetWidth; if (on) row.classList.add('pop');
    row.querySelector('.wo-b').innerHTML = on ? icon('check') : '';
    e.querySelector('.wo-g span:last-child').textContent = n() + '/' + o.items.length; e.querySelector('.wo-bar i').style.width = pct + '%'; prevPct = pct;
    if (on) { const nx = [...e.querySelectorAll('.wo-r:not(.on)')][0], l = e.querySelector('.wo-l');
      if (nx && l) setTimeout(() => { const top = nx.offsetTop - l.offsetTop - 6; if (top > l.scrollTop + l.clientHeight - nx.offsetHeight || top < l.scrollTop) l.scrollTo({ top, behavior: 'smooth' }); }, 380); } }
  function flip(redraw) { const e = mk.getElement(), list = e.querySelector('.wo-l'), sc = list ? list.scrollTop : 0, before = {};
    e.querySelectorAll('.wo-r').forEach(r => before[r.dataset.id] = r.getBoundingClientRect().top);
    redraw(); const l2 = e.querySelector('.wo-l'); if (l2) l2.scrollTop = sc;
    e.querySelectorAll('.wo-r').forEach(r => { const t0 = before[r.dataset.id]; if (t0 == null) return; const dy = t0 - r.getBoundingClientRect().top; if (!dy) return;
      r.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }); }
  function clear() { sidestep(mk, mk.getElement().querySelector('.wo-p'), -58); }
  draw();
  return { mk, draw, tick() { const c = mk.getElement().querySelector('[data-clk]'); if (!c) return; const L = o.target(); if ((L < 0) !== c.classList.contains('over')) return draw();
    c.textContent = L < 0 ? '+' + mmss(-L) : mmss(L); c.classList.toggle('low', L >= 0 && L < 10 * 6e4);
    const f = mk.getElement().querySelector('.wo-f'); if (f) { const t = o.foot(L); if (f.textContent !== t) f.textContent = t; f.classList.toggle('away', !!o.away && o.away()); } } };
}
function sidestep(mk, p, oy) { if (!p || !p.isConnected) return; const cur = mk.getOffset().x; p.style.removeProperty('--ax');
  const r = p.getBoundingClientRect(), L = r.left - cur, Rt = r.right - cur; let dx = 0;
  for (const id of ['world', 'locate']) { const c = document.getElementById(id); if (!c || c.offsetParent === null) continue; const q = c.getBoundingClientRect();
    if (r.bottom > q.top - 8 && r.top < q.bottom + 8 && Rt > q.left - 8) dx = Math.min(dx, q.left - 8 - Rt); }
  dx = Math.max(dx, 8 - L);
  // Nudge only to keep the panel readable while its pin is on screen. It never follows the camera:
  // the shift is capped so the arrow still points at the pin, and a pin off screen takes its panel with it.
  const ax = (L + Rt) / 2, lim = (Rt - L) / 2 - 26;
  if (ax < 0 || ax > innerWidth) dx = 0; else dx = Math.max(-lim, Math.min(lim, dx));
  if (dx !== cur) mk.setOffset([dx, oy]); p.style.setProperty('--ax', (-dx) + 'px'); }
function haptic() { buzz(12); try { const t = document.createElement('input'); t.type = 'checkbox'; t.setAttribute('switch', ''); t.style.cssText = 'position:fixed;opacity:0;pointer-events:none'; document.body.appendChild(t); const l = document.createElement('label'); l.appendChild(t); document.body.appendChild(l); l.click(); l.remove(); } catch { } }   // iOS 18 Safari gives a light tap for switch toggles; vibrate() elsewhere
let woP = null;
function woPanel(fly) {
  const D = today(), log = S.live; if (!D || !log || !S.gym) return;
  const cp = campaignOf(S), col = GYM_C, total = D.ex.length;
  const pass = () => { if (!S.live) return; clearInterval(clockT);
    const el = Date.now() - S.live.at, ts = S.live.ts || {}, fail = why => { S.live = null; save(); woClose(); sel = 0; missionPassed(D.n, why, '#ff3b47', 'MISSION FAILED'); lastIds = ''; tick(); };
    if (el > CLOCK * 6e4) return fail('Out of time · ' + CLOCK + ' min is the limit');
    if (el < woMin(D) * 6e4) return fail('Too fast · ' + Math.round(el / 6e4) + ' min isn’t a real workout');
    // each exercise needs time for its sets (about 45 s per set at the least); ticking them off in a burst doesn't count
    const order = D.ex.map(x => [x, ts[x.n] || 0]).sort((a, b) => a[1] - b[1]); let prev = 0, rushed = 0;
    for (const [x, t] of order) { if (t - prev < (x.s || 3) * 45e3) rushed++; prev = t; }
    if (rushed > D.ex.length / 2) return fail('Checked off too fast · log each one as you finish it');
    if ((S.live.inSec || 0) < gymNeed()) { S.live = null; save(); woClose(); sel = 0; missionPassed(D.n, 'You weren’t at your gym', '#ff3b47', 'MISSION FAILED'); lastIds = ''; tick(); return; }
    const st = gymStreak(), gx = XP.gym + Math.min(XP.streakMax, st * XP.streakStep);
    const L = clockLeft(), sets = {}; D.ex.forEach(x => sets[x.n] = Array.from({ length: x.s }, () => ({ r: x.r })));
    S.logs.push({ at: Date.now(), day: D.n, sets, gym: S.gym && S.gym.n, min: Math.round((CLOCK * 6e4 - L) / 6e4), splits: D.ex.map(x => [x.n, Math.round((ts[x.n] || 0) / 6e4)]) });   // splits: minute each exercise was finished, kept for the AI review S.prog.next = (S.prog.next || 0) + 1; S.done['gym:' + day()] = Date.now(); S.live = null; save();
    woClose(); sel = 0; gainXP(gx); missionPassed(D.n, '+' + gx + ' XP' + (st ? ' · ' + (st + 1) + ' in a row' : '') + ' · ' + (L >= 0 ? mmss(L) + ' under target' : mmss(-L) + ' over target'), '#22c55e'); lastIds = ''; tick(); };
  if (!woP) woP = objPanel({ at: [S.gym.x, S.gym.y], title: D.n, icon: 'gym', color: col, open: log.open !== false, done: log.ok,
    items: D.ex.map(x => ({ id: x.n, n: x.n, sub: x.s + ' sets × ' + x.r })),
    target: clockLeft, foot: L => !atGym() ? 'Not at ' + S.gym.n + '. Only time there counts.' : L < 0 ? 'Out of time.' : L < 10 * 6e4 ? 'Under 10 minutes left. Finish strong.' : 'At your gym · target ' + CLOCK + ' min',
    away: () => !atGym(),
    onToggle: (id, on) => { const t = log.ts || (log.ts = {}); if (on) t[id] = Date.now() - log.at; else delete t[id]; save(); if (D.ex.every(x => log.ok[x.n])) setTimeout(pass, 650); }, onCollapse: open => { log.open = open; save(); } });
  woMk = woP.mk; document.body.classList.add('working');
  clearInterval(clockT); clockT = setInterval(() => { if (!S.live) return clearInterval(clockT); if (clockLeft() < 0) return pass(); woP && woP.tick(); }, 1000);   // the clock running out ends it: pass() fails it as out of time
  if (fly) map.easeTo({ center: [S.gym.x, S.gym.y], zoom: 16.4, pitch: pitchFor(16.4), padding: { top: Math.round(innerHeight * 0.64), bottom: 20 }, duration: 1200 });
}
// Directions. On iPhone/iPad, hand off with the maps:// scheme: the app stays put underneath.
// (window.open from a Home Screen app left an empty white window behind when you came back.)
function openDirections(m) {
  const q = 'daddr=' + m.y + ',' + m.x + '&dirflg=' + (km(me, m) < 1.2 ? 'w' : 'd');
  if (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) location.href = 'maps://?' + q;
  else window.open('https://www.google.com/maps/dir/?api=1&destination=' + m.y + ',' + m.x + '&travelmode=' + (km(me, m) < 1.2 ? 'walking' : 'driving'), '_blank', 'noopener');
}
// Coming back from another app: iOS may have dropped the 3D map's graphics while we were away. Recover instead of showing white.
let glLost = false;
addEventListener('pageshow', e => { if (e.persisted && glLost) location.reload(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (glLost || (map && !map.getCanvas().isConnected))) location.reload(); });
function watchGl() { const c = map && map.getCanvas(); if (!c) return; c.addEventListener('webglcontextlost', () => { glLost = true; }); c.addEventListener('webglcontextrestored', () => { glLost = false; map.triggerRepaint(); }); }
// Time at your gym counts every second a workout is in progress, panel open or not.
setInterval(() => { if (!S.live || !S.gym || S.live.d !== day()) return; if (atGym()) { S.live.inSec = (S.live.inSec || 0) + 1; if (S.live.inSec % 15 === 0) save(); if (!woMk && !focus && map) woPanel(false); } }, 1000);
function woClose() { quietUntil = Date.now() + 900; if (woMk) { woMk.remove(); woMk = null; } woP = null; document.body.classList.remove('working'); map.easeTo({ padding: { top: 0, bottom: 0 }, duration: 600 }); }
// "Sun, Jan 17 · 11 AM–5 PM" in one glance
function evWhen(m) {
  const e = m.ev, now = new Date(), T = d => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined }).replace(' ', '\u202f');
  if (m.state === 'live') return 'Live now · until ' + T(m.win.e);
  const g = m.win.go, dd = day(g) === day(now) ? 'Today' : g.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const span = e.from && e.to && e.from !== e.to ? '–' + new Date(e.to + 'T00:00').toLocaleDateString(undefined, { day: 'numeric' }) : '';
  return dd + span + (e.at ? ' · ' + T(new Date(e.at)) + '–' + T(new Date(e.end)) : e.hrs ? ' · ' + T(new Date(2000, 0, 1, e.hrs[0])) + '–' + T(new Date(2000, 0, 1, e.hrs[1])) : ' · time TBA');
}
// When, where, what it costs, where to get in: every World Event says all four, or says it isn't announced.
function evInfo(m) {
  const e = m.ev, a = e.at ? new Date(e.at) : new Date(e.from + 'T00:00'), b = e.end ? new Date(e.end) : e.to ? new Date(e.to + 'T00:00') : a;
  const D = { weekday: 'short', month: 'short', day: 'numeric' }, T = d => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
  const date = a.toLocaleDateString(undefined, D) + (day(a) !== day(b) ? ' – ' + b.toLocaleDateString(undefined, D) : '');
  const time = e.at ? T(a) + ' – ' + T(b) : e.hrs ? T(new Date(2000, 0, 1, e.hrs[0])) + ' – ' + T(new Date(2000, 0, 1, e.hrs[1])) + (e.from !== e.to ? ' daily' : '') : 'Not announced yet';
  const r = (k, v) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>';
  return '<dl class="ev">' + r('Date', date) + r('Time', time) + r('Where', e.p) + r('Entry', e.cost || 'Not announced yet') + '</dl>' +
    (e.link ? '<a class="btn ev-go" href="' + esc(e.link) + '" target="_blank" rel="noopener">' + (/rsvp/i.test(e.cost || '') ? 'RSVP' : 'Tickets & details') + ' · ' + esc(e.linkn || 'Official page') + ' ↗</a>' : '');
}
// Heads-up, in the app: a World Event in the next 3 days gets one mention a day when you open the map.
function headsUp() {
  if (!S.onboarded || document.body.classList.contains('revealing')) return;
  const now = new Date(), S_ = S.heads || (S.heads = {});
  const e = list.find(m => m.kind === 'world' && m.state !== 'live' && (m.win.go - now) < 3 * 864e5 && S_[m.sid] !== day());
  if (!e) return; S_[e.sid] = day(); save();
  setTimeout(() => toast('World Event · ' + e.t + ' · ' + (timing(e) || '')), 2500);
}
function missionPassed(t, sub, col, head = 'MISSION PASSED') {
  const u = $('#passed'); u.style.setProperty('--c', col); u.innerHTML = '<div><b>' + head + '</b><i></i><span>' + esc(t) + '</span><em>' + esc(sub) + '</em></div>';
  u.hidden = false; u.classList.remove('go'); void u.offsetWidth; u.classList.add('go'); buzz([40, 80, 40, 80, 120]);
  setTimeout(() => { u.hidden = true; }, 3600);
}
function profile() {
  const CS = campaignsOf(S), pc = passed(S), open = slotsOpen(S);
  const wk = S.logs.filter(l => Date.now() - l.at < 7 * 864e5).length, spots = S.visits.filter(v => v.id.startsWith('mini:')).length;
  const U = Object.keys(S.unlocked).map(byId).filter(Boolean);
  sheet('<h2>' + (CS.length ? CS.map(c => '<span style="color:' + c.c + '">' + esc(c.short) + '</span>').join(' · ') : 'You') + '</h2><div class="stats"><div class="stat"><b>' + U.length + '</b><small>districts</small></div><div class="stat"><b>' + spots + '</b><small>spots found</small></div><div class="stat"><b>' + wk + '</b><small>workouts this week</small></div></div>' +
    '<h3>Campaigns · ' + (S.xp || 0).toLocaleString() + ' XP</h3><div class="list">' + SLOTS.map((need, i) => {
      const c = CS[i];
      if (c) return '<button class="li" data-a="slot" data-i="' + i + '"><span class="ic" style="color:' + c.c + ';background:' + c.c + '22">' + icon(c.ic) + '</span><span><b>' + esc(c.n) + '</b><small>Slot ' + (i + 1) + ' · tap to swap</small></span></button>';
      if (i < open) return '<button class="li" data-a="slot" data-i="' + CS.length + '"><span class="ic">' + icon('spark') + '</span><span><b>Add a campaign</b><small>Slot ' + (i + 1) + ' is open</small></span></button>';
      return '<div class="li locked"><span class="ic">' + icon('lock') + '</span><span><b>Slot ' + (i + 1) + ' locked</b><small>' + need.toLocaleString() + ' XP to unlock · ' + Math.min(S.xp || 0, need).toLocaleString() + '/' + need.toLocaleString() + '</small></span><span class="bar"><i style="width:' + Math.round(Math.min(S.xp || 0, need) / need * 100) + '%"></i></span></div>';
    }).join('') + '</div>' +
    '<h3>Friends</h3><p class="note">Friends on your map, and seeing where they’re heading, switch on once accounts are connected.</p>' +
    '<h3>Unlocked</h3><div class="list">' + (U.length ? U.map(f => { const L = S.minis[f.id] || []; return '<button class="li" data-a="d" data-d="' + f.id + '"><span class="ic">' + icon('map') + '</span><span><b>' + esc(dname(f)) + '</b><small>' + L.filter(s => S.done['mini:' + f.id + ':' + s.n]).length + '/' + L.length + ' spots found</small></span></button>'; }).join('') : '<p class="note">None yet. Your first move unlocks one.</p>') + '</div>' +
    '<h3>Settings</h3><div class="list">' +
    '<button class="li" data-a="int"><span class="ic">' + icon('car') + '</span><span><b>Range</b><small>' + (RANGES.find(r => r[0] === (S.range || 35)) || [0, '30 min'])[1] + ' drive</small></span></button>' +
    '<button class="li" data-a="gym"><span class="ic">' + icon('gym') + '</span><span><b>Your gym</b><small>' + esc(S.gym ? S.gym.n : 'Not set') + '</small></span></button>' +
    '<button class="li" data-a="prog"><span class="ic">' + icon('pen') + '</span><span><b>Your program</b><small>' + esc(S.prog ? S.prog.name + ' · next: ' + today().n : 'Not set') + '</small></span></button>' +
    '<button class="li" data-a="theme"><span class="ic">' + icon('spark') + '</span><span><b>Look</b><small>' + (LIGHT ? 'Light · tap for dark' : 'Dark · tap for light') + '</small></span></button>' +
    '<button class="li" data-a="reset"><span class="ic">' + icon('reset') + '</span><span><b>Start over</b><small>' + (FRESH ? 'Test mode: every launch is a new save' : 'Clears everything on this device') + '</small></span></button></div>' +
    '<p class="note">Places: © OpenStreetMap contributors. Districts: City of Miami GIS, Miami-Dade County GIS.</p>',
    (a, b) => {
      if (a === 'd') { closeSheet(); const f = byId(b.dataset.d); map.fitBounds([[f.bb[0], f.bb[1]], [f.bb[2], f.bb[3]]], { padding: 80 }); showDistrict(f); }
      else if (a === 'slot') { closeSheet(); const i = +b.dataset.i; chooseCampaign(() => toast(resolve(picks(S)[i]).n + (i ? ' added' : ' · campaign set')), true, i); }
      else if (a === 'int') { rangeSheet(() => { closeSheet(); lastIds = ''; tick(); }); }
      else if (a === 'gym') gymSheet(() => S.gym && !S.prog ? programSheet(() => { closeSheet(); lastIds = ''; tick(); }) : (closeSheet(), lastIds = '', tick()));
      else if (a === 'prog') programSheet(() => { closeSheet(); lastIds = ''; tick(); });
      else if (a === 'theme') setTheme(LIGHT ? 'dark' : 'light');
      else if (a === 'reset') { if (FRESH || confirm('Start over? This clears your districts and progress on this device.')) reset(); }
    });
}
$('#me-btn').onclick = profile;
$('#dist-pill').onclick = profile;
$('#world').onclick = () => { if (!map) return; const out = map.getZoom() > 5; map.flyTo(out ? { center: [me.x, me.y], zoom: 1.6, pitch: 0, bearing: 0, duration: 2600, essential: true } : { center: [me.x, me.y], zoom: 14.3, pitch: pitchFor(14.3), bearing: -18, duration: 3200, curve: 1.6, essential: true }); };
$('#locate').onclick = () => map && map.flyTo({ center: [me.x, me.y], zoom: 15, pitch: pitchFor(15), duration: 800 });
/* ---------------- GTA chrome: top bar, left rail, corner hints ---------------- */
function bar() {
  const n = unlockedCount(); $('#dist-n').textContent = n; $('#dist-pill i').textContent = n === 1 ? 'district' : 'districts';
  $('#xp-n').textContent = (S.xp || 0).toLocaleString();
  $('#clock').textContent = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const T = campaignsOf(S).map((c, i) => '<button class="' + (i === 0 ? 'on' : '') + '" data-a="camp" style="--c:' + c.c + '">' + esc(c.short || c.n) + '</button>').join('');
  if ($('#tabs').innerHTML !== T) $('#tabs').innerHTML = T;
}
setInterval(bar, 1000);
$('#tabs').onclick = () => profile();
$('#view2d').onclick = () => { if (!map) return; flat2d = !flat2d; map.easeTo({ pitch: pitchFor(map.getZoom()), bearing: flat2d ? 0 : -18, duration: 700 }); setTimeout(map_moved, 750); };
map_moved = () => { const b = $('#view2d'); if (b && map) { const flat = flat2d; b.firstChild.textContent = flat ? '3D View' : '2D View'; b.querySelector('i').textContent = flat ? '3D' : '2D'; } };
// Left rail: categories, like the GTA legend. Tap one to see that category's list and dim everything else on the map.
const CATS = [['all', 'map', 'All'], ['career', 'star', 'Missions'], ['world', 'event', 'World Events'], ['spot', 'coffee', 'Spots'], ['gym', 'gym', 'Gym']];
$('#rail').innerHTML = CATS.map(([k, ic, n]) => '<button data-cat="' + k + '" aria-label="' + n + '" class="' + (k === 'all' ? 'on' : '') + '">' + icon(ic) + '</button>').join('');
function spotsNear() { const out = []; for (const id of Object.keys(S.minis)) for (const s of S.minis[id] || []) out.push({ id, s, d: km(me, s) }); return out.sort((a, b) => a.d - b.d).slice(0, 14); }
function railList(k) {
  document.body.dataset.f = k === 'all' ? '' : k;
  $('#rail').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cat === k));
  const L = $('#rlist'); if (k === 'all') { L.hidden = true; return; }
  const rows = k === 'spot' ? spotsNear().map(o => ({ a: 'spot', v: o.id + '|' + o.s.n, ic: miniSpec(o.s.c)[0], c: '#3fe0d0', n: o.s.n, d: o.d }))
    : list.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === 'rest' ? false : k === 'world' ? m.kind === 'world' : k === 'gym' ? m.kind === 'gym' : m.kind !== 'world' && m.kind !== 'gym')
      .map(({ m, i }) => ({ a: 'pick', v: i, ic: m.ic, c: m.cc || m.c, n: m.t, d: km(me, m), sub: m.kind === 'world' ? evWhen(m) : timing(m) }));
  L.innerHTML = '<h4>' + CATS.find(c => c[0] === k)[2] + '<button data-a="x" aria-label="Close">×</button></h4>' + (rows.length ? rows.map(r => '<button class="rr" data-a="' + r.a + '" data-v="' + esc(String(r.v)) + '" style="--c:' + r.c + '"><span>' + icon(r.ic) + '</span><b>' + esc(r.n) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</b><em>' + fmtKm(r.d) + '</em></button>').join('')
    : '<p>' + (k === 'spot' ? 'Zoom into any neighbourhood and its spots appear.' : 'Nothing right now.') + '</p>');
  L.hidden = false;
}
$('#rail').onclick = e => { const b = e.target.closest('[data-cat]'); if (!b) return; railList(b.classList.contains('on') && b.dataset.cat !== 'all' ? 'all' : b.dataset.cat); };
$('#rlist').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'x') return railList('all');
  if (b.dataset.a === 'pick') { closed = false; focus = null; sel = +b.dataset.v; drawPins(); render(); fly(list[sel]); }
  if (b.dataset.a === 'spot') { const [id, n] = b.dataset.v.split('|'), s = (S.minis[id] || []).find(z => z.n === n); if (s) { spotFocus(id, s); fly(s); } }
  $('#rlist').hidden = true; };

setInterval(() => { if (map && document.visibilityState === 'visible' && !focus) render(); }, 15000);
setInterval(() => { if (map && S.onboarded && Object.keys(here).length) { arrival(); if (!focus) render(); } }, 5000);   // dwell clocks tick even when GPS is quiet
let tt;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2600); }
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch { } }

window.VM = { S, get me() { return me; }, set me(v) { me = v; tick(); }, tick, get list() { return list; }, get map() { return map; }, DIST };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
boot();
