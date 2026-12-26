// The open world: real neighbourhood shapes (City of Miami GIS), fog over the ones you haven't unlocked,
// and the real spots inside each one (OpenStreetMap points of interest from the map tiles).
import { S, save, km, seeded, day } from './store.js';

export let DIST = [];          // features with .bb bbox
export let ANCH = {};          // districtId -> anchor spots (precomputed)
let map;

export async function loadWorld() {
  const [g, a] = await Promise.all([fetch('data/districts.geojson').then(r => r.json()), fetch('data/anchors.json').then(r => r.json())]);
  ANCH = a;
  DIST = g.features.map(f => {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    for (const p of f.geometry.coordinates) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    f.bb = [x0, y0, x1, y1]; return f;
  });
  return g;
}
export const byId = id => DIST.find(f => f.id === +id);
export const dname = f => f.properties.n === 'CBD' ? 'Downtown' : f.properties.n;
export const center = f => ({ x: f.properties.cx, y: f.properties.cy });

function inRing(x, y, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
export const inside = (f, x, y) => x >= f.bb[0] && x <= f.bb[2] && y >= f.bb[1] && y <= f.bb[3] &&
  f.geometry.coordinates.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)));
export const districtAt = (x, y) => DIST.find(f => inside(f, x, y)) || null;
export const isUnlocked = f => !!(f && S.unlocked[f.id]);
export const unlockedCount = () => Object.keys(S.unlocked).length;

/* ---------- map layers ---------- */
export function addLayers(m, geo) {
  map = m;
  m.addSource('dist', { type: 'geojson', data: geo, promoteId: 'id' });
  m.addSource('dist-pt', { type: 'geojson', promoteId: 'id', data: { type: 'FeatureCollection', features: DIST.map(f => ({ type: 'Feature', properties: { id: f.id, n: dname(f) }, geometry: { type: 'Point', coordinates: [f.properties.cx, f.properties.cy] } })) } });
  const U = ['boolean', ['feature-state', 'u'], false], T = ['boolean', ['feature-state', 't'], false];
  const before = m.getLayer('building-3d') ? 'building-3d' : undefined;
  const L = document.documentElement.dataset.theme === 'light';
  m.addLayer({ id: 'fog', type: 'fill', source: 'dist', paint: { 'fill-color': '#000', 'fill-opacity': 0 } }, before);   // the whole world is open: invisible, only here so districts stay tappable
  m.addLayer({ id: 'glow', type: 'fill', source: 'dist', paint: { 'fill-color': '#ffd23f', 'fill-opacity': 0 } }, before);
  m.addLayer({ id: 'edge-lock', type: 'line', source: 'dist', paint: { 'line-color': L ? '#3a3f4d' : '#ffffff', 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': 0 } });
  m.addLayer({ id: 'edge-on', type: 'line', source: 'dist', paint: { 'line-color': ['case', T, '#ff4fa3', '#ffd23f'], 'line-width': ['case', T, 3, 2], 'line-blur': 0.5, 'line-opacity': ['case', T, 0.9, 0] } });
  m.addLayer({ id: 'dname', type: 'symbol', source: 'dist-pt', minzoom: 12.2,
    layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 12, 15, 15], 'text-letter-spacing': 0.02, 'text-max-width': 8, 'text-allow-overlap': false },
    paint: { 'text-color': L ? '#5d6174' : '#a4a9b8', 'text-halo-color': L ? 'rgba(255,255,255,0.6)' : '#000', 'text-halo-width': 1.2 } });
  // One set of place names, the map's own (they work anywhere on Earth). Zoomed out, the region gets the big title treatment.
  m.setLayoutProperty('dname', 'visibility', 'none');
  m.addSource('region', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-80.33, 25.74] } } });
  m.addLayer({ id: 'region-big', type: 'symbol', source: 'region', minzoom: 7.2, maxzoom: 10.6,
    layout: { 'text-field': 'M I A M I', 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 7.2, 26, 10.5, 60], 'text-letter-spacing': 0.5, 'text-offset': [0, -0.7], 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#ffffff', 'text-opacity': ['interpolate', ['linear'], ['zoom'], 7.2, 0.9, 10.2, 0.9, 10.6, 0], 'text-halo-color': 'rgba(30,38,80,0.55)', 'text-halo-width': 2, 'text-halo-blur': 2 } });
  m.addLayer({ id: 'region-county', type: 'symbol', source: 'region', minzoom: 8.4, maxzoom: 10.6,
    layout: { 'text-field': 'MIAMI-DADE COUNTY', 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 8.4, 14, 10.5, 24], 'text-letter-spacing': 0.06, 'text-offset': [0, 1.6], 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#ffffff', 'text-opacity': ['interpolate', ['linear'], ['zoom'], 8.4, 0.95, 10.2, 0.95, 10.6, 0], 'text-halo-color': 'rgba(20,25,50,0.55)', 'text-halo-width': 1.4, 'text-halo-blur': 1 } });
  paint();
}
let target = null;
export function setTarget(id) { target = id; paint(); }
export function paint() {
  if (!map || !map.getSource('dist')) return;
  for (const f of DIST) {
    const st = { u: !!S.unlocked[f.id], t: f.id === target && !S.unlocked[f.id] };
    map.setFeatureState({ source: 'dist', id: f.id }, st);
    map.setFeatureState({ source: 'dist-pt', id: f.id }, st);
  }
}
export function unlock(f) {
  if (!f || S.unlocked[f.id]) return false;
  S.unlocked[f.id] = Date.now(); save(); paint(); return true;
}

/* ---------- spots inside a district (mini missions) ---------- */
// class -> [icon, interest, title, why-it's-worth-it]. Only places worth a detour: no generic parks, fast food or random shops.
export const CL = {
  ice_cream: ['icecream', 'food', n => 'Get a scoop at ' + n, 'A sweet reason to walk the district.'],
  cafe: ['coffee', 'food', n => 'Coffee at ' + n, 'Sit somewhere new for 20 minutes. Phone down, people-watch.'],
  bakery: ['bakery', 'food', n => 'Grab something fresh at ' + n, 'Try the thing they’re known for.'],
  restaurant: ['food', 'food', n => 'Eat at ' + n, 'A meal somewhere you’ve never been.'],
  bar: ['bar', 'nightlife', n => 'Night move: ' + n, 'Go when it’s busy. Talk to one stranger.'],
  museum: ['museum', 'art', n => 'Explore ' + n, 'An hour here beats a day of scrolling.'],
  art_gallery: ['art', 'art', n => 'Walk into ' + n, 'Galleries are free to walk in. Find one piece you’d hang at home.'],
  attraction: ['star', 'art', n => 'Check out ' + n, 'The thing people come to this district for.'],
  theatre: ['event', 'music', n => 'See what’s on at ' + n, 'Check tonight’s listings at the door.'],
  music: ['music', 'music', n => 'Dig through ' + n, 'Leave with one record or one new artist.'],
  cinema: ['film', 'film', n => 'Catch a film at ' + n, 'Pick something you’d never stream.'],
  indie_shop: ['shop', 'shopping', n => 'Find something at ' + n, 'An independent shop worth a look.'],
  car: ['car', 'tech', n => 'See what’s new at ' + n, 'Ask for a test drive or a look inside.'],
  beach: ['beach', 'outdoors', n => 'Hit ' + n, 'Get in the water.'],
  viewpoint: ['view', 'outdoors', n => 'Catch the view at ' + n, 'Best at golden hour.'],
  sports_centre: ['gym', 'fitness', n => 'Train at ' + n, 'A new place to move.'],
  stadium: ['sports', 'fitness', n => 'See ' + n, 'Check what’s on this week.'],
};
const SKIP = /parking|atm|bank|pharmacy|clinic|hospital|school|church|range|gun|lawyer|office|insurance|realty|storage|laundr|cvs|walgreens|7-eleven|starbucks|mcdonald|subway|dunkin|burger king|wendy/i;
// Shops only where they're a find: record, book, bike, sports and outdoor shops. No luxury boutiques, jewellers or chain stores.
const SHOPKEEP = /books|music|bicycle|sports|outdoor|games/;

export function miniSpec(c) { return CL[c] || CL.attraction; }

// Reads the real points of interest already loaded in the map tiles that fall inside this district.
export function scanSpots(f) {
  if (!map) return [];
  let feats = [];
  try { feats = map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }); } catch { return []; }
  const out = new Map();
  for (const q of feats) {
    const p = q.properties || {}, n = p.name || p['name:en'];
    if (!n || q.geometry.type !== 'Point' || SKIP.test(n)) continue;
    let c = p.class;
    if (c === 'art_gallery' && p.subclass === 'artwork') continue;
    if (c === 'shop' && SHOPKEEP.test(p.subclass || '')) c = 'indie_shop';   // record, book, bike, sports shops only
    if (c === 'music' && p.subclass !== 'music') continue;
    if (!CL[c]) continue;
    const [x, y] = q.geometry.coordinates;
    if (!inside(f, x, y) || out.has(n) || n.toLowerCase().includes(f.properties.n.toLowerCase())) continue;
    out.set(n, { n, c, x: +x.toFixed(5), y: +y.toFixed(5), r: p.rank ?? 50 });
  }
  return [...out.values()];
}

// Picks up to 6 spots for a district, weighted to what you're into; stable until you've done them all.
export function minisFor(f, force) {
  const id = f.id, have = S.minis[id];
  const left = (have || []).filter(s => !S.done['mini:' + id + ':' + s.n]);
  if (have && left.length && !force) return have;
  const all = scanSpots(f);
  if (all.length < 3 && have) return have;
  const doneN = new Set((have || []).map(s => s.n));
  const R = seeded(day() + id), likes = new Set(S.interests);
  const score = s => (likes.has(miniSpec(s.c)[1]) ? 3 : 0) + (['ice_cream', 'museum', 'art_gallery', 'attraction', 'bakery', 'cafe', 'music', 'viewpoint'].includes(s.c) ? 1.5 : 0) - s.r / 60 + R() * 1.5;
  const pick = [], perClass = {};
  for (const s of all.filter(s => !doneN.has(s.n)).sort((a, b) => score(b) - score(a))) {
    if ((perClass[s.c] = (perClass[s.c] || 0) + 1) > 2) continue;
    pick.push(s); if (pick.length >= 6) break;
  }
  if (pick.length) { S.minis[id] = pick; save(); }
  return S.minis[id] || [];
}
