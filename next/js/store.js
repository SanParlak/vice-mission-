// Everything the player has done lives here (this device). Accounts + friends sync come with the backend.
const KEY = 'vm2';
const fresh = () => ({
  v: 1, created: Date.now(), onboarded: false,
  interests: [],          // e.g. ['art','food']
  unlocked: {},           // districtId -> timestamp
  done: {},               // missionId -> timestamp
  skip: {},               // missionId -> day skipped
  minis: {},              // districtId -> [{n,c,x,y}]
  visits: [],             // {id,n,x,y,d,at}
  gym: null,              // {n,x,y,a}
  win: null,              // gym window: morning | midday | evening (you choose; never pre-set)
  range: 35,              // how far you'll go, in minutes of driving
  logs: [],               // workouts {at, day, sets:{exercise:[{w,r}]}, gym}
  prog: null,             // your program {name, src:'gen'|'pdf', days:[{n, ex:[{n,s,r,t}]}], next}
  way: null,              // mission id with the waypoint set
  hidden: {},             // scout id -> reported 'not happening' (on this device until accounts exist)
});
// Test mode (while you're testing): every launch is a brand-new save, and all 4 campaign slots are open.
export const TEST = true;
function load() {
  if (TEST) { localStorage.removeItem(KEY); return fresh(); }
  try { return Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return fresh(); }
}
export const S = load();
export const save = () => localStorage.setItem(KEY, JSON.stringify(S));
export const reset = () => { localStorage.removeItem(KEY); location.reload(); };

// small helpers used everywhere
export const day = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const km = (a, b) => {
  const R = 6371, r = Math.PI / 180, dy = (b.y - a.y) * r, dx = (b.x - a.x) * r;
  const h = Math.sin(dy / 2) ** 2 + Math.cos(a.y * r) * Math.cos(b.y * r) * Math.sin(dx / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export const fmtKm = k => k < 1 ? Math.round(k * 1000 / 10) * 10 + ' m' : (k < 10 ? k.toFixed(1) : Math.round(k)) + ' km';
export const walkMin = k => Math.max(1, Math.round(k / 4.8 * 60));
// rough door-to-door drive time (roads aren't straight; Miami traffic averages ~55 km/h on the trip)
export const driveMin = k => Math.round(k * 1.25 / 55 * 60 + 3);
export const howFar = k => k < 1.2 ? walkMin(k) + ' min walk' : driveMin(k) + ' min drive';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function seeded(seed) {
  let a = 0; for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 2654435761) >>> 0;
  return () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Look: light by default, dark is a toggle. Kept apart from the save so test-mode resets don't wipe it.
export const LIGHT = (localStorage.getItem('vm-theme') || 'light') === 'light';
export const setTheme = t => { localStorage.setItem('vm-theme', t); location.reload(); };
document.documentElement.dataset.theme = LIGHT ? 'light' : 'dark';
