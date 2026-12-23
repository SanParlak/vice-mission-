// Your training program: either the one you already follow (read from your PDF, kept on this device only)
// or one built for you. A built one is shaped by your campaigns: a Fighter's week has bag rounds and
// conditioning, an Athlete's has jumps and sprints, everyone else gets solid general strength plus the
// pieces their characters need. Exercise picks vary per player, so no two programs come out identical.
import { S, seeded } from './store.js';
import { campaignsOf } from './campaigns.js';

// standard gym movements, grouped by pattern
const P = {
  squat: ['Back squat', 'Front squat', 'Goblet squat', 'Hack squat', 'Leg press'],
  hinge: ['Romanian deadlift', 'Deadlift', 'Trap bar deadlift', 'Hip thrust'],
  lunge: ['Walking lunge', 'Bulgarian split squat', 'Reverse lunge', 'Step-up'],
  hpush: ['Bench press', 'Dumbbell bench press', 'Incline dumbbell press', 'Machine chest press'],
  vpush: ['Overhead press', 'Seated dumbbell press', 'Landmine press'],
  hpull: ['Barbell row', 'Chest-supported row', 'Seated cable row', 'One-arm dumbbell row'],
  vpull: ['Pull-up', 'Lat pulldown', 'Chin-up', 'Neutral-grip pulldown'],
  ham: ['Lying leg curl', 'Seated leg curl'],
  quad: ['Leg extension'],
  calf: ['Standing calf raise', 'Seated calf raise'],
  fly: ['Cable fly', 'Pec deck'],
  side: ['Lateral raise', 'Cable lateral raise'],
  rear: ['Face pull', 'Reverse pec deck'],
  bi: ['Dumbbell curl', 'Hammer curl', 'Cable curl'],
  tri: ['Triceps pushdown', 'Overhead triceps extension', 'Dips'],
  core: ['Plank', 'Dead bug', 'Hanging knee raise', 'Pallof press', 'Ab wheel rollout'],
};
const BIG = new Set(['squat', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull']);
const DAY = {
  full: ['squat', 'hpush', 'hpull', 'hinge', 'vpull', 'core'],
  full2: ['lunge', 'vpush', 'vpull', 'hinge', 'hpull', 'core'],
  full3: ['squat', 'hpush', 'vpull', 'lunge', 'side', 'core'],
  upper: ['hpush', 'hpull', 'vpush', 'vpull', 'side', 'bi', 'tri'],
  lower: ['squat', 'hinge', 'lunge', 'ham', 'calf', 'core'],
  push: ['hpush', 'vpush', 'hpush', 'fly', 'side', 'tri'],
  pull: ['vpull', 'hpull', 'hpull', 'rear', 'bi', 'core'],
  legs: ['squat', 'hinge', 'lunge', 'quad', 'ham', 'calf'],
};
const SPLIT = {
  2: [['Full body A', 'full'], ['Full body B', 'full2']],
  3: [['Full body A', 'full'], ['Full body B', 'full2'], ['Full body C', 'full3']],
  4: [['Upper A', 'upper'], ['Lower A', 'lower'], ['Upper B', 'upper'], ['Lower B', 'lower']],
  5: [['Push', 'push'], ['Pull', 'pull'], ['Legs', 'legs'], ['Upper', 'upper'], ['Lower', 'lower']],
  6: [['Push A', 'push'], ['Pull A', 'pull'], ['Legs A', 'legs'], ['Push B', 'push'], ['Pull B', 'pull'], ['Legs B', 'legs']],
};
const LEVEL = { new: { big: [3, '8–10'], acc: [2, '12'] }, some: { big: [4, '6–8'], acc: [3, '10–12'] }, pro: { big: [4, '5–6'], acc: [3, '8–12'] } };

// what each character adds to the week (t = timed/rounds, no weight)
const BLOCK = {
  fighter: { n: 'Fight conditioning', a: [{ n: 'Heavy bag', s: 5, r: '3 min rounds', t: 1 }, { n: 'Shadowboxing', s: 3, r: '2 min', t: 1 }],
    b: [{ n: 'Jump rope', s: 3, r: '3 min', t: 1 }, { n: 'Russian twist', s: 3, r: '20' }], m: { n: 'Hip and shoulder mobility', s: 1, r: '8 min', t: 1 } },
  athlete: { n: 'Athletic power', a: [{ n: 'Box jump', s: 4, r: '5' }, { n: 'Bike sprints', s: 8, r: '20 s on / 40 s off', t: 1 }],
    b: [{ n: 'Broad jump', s: 4, r: '4' }, { n: "Farmer's carry", s: 3, r: '40 m', t: 1 }], m: { n: 'Hip mobility', s: 1, r: '6 min', t: 1 } },
  filmmaker: { n: 'Carry the rig', a: [{ n: "Farmer's carry", s: 3, r: '40 m', t: 1 }, { n: 'Dead hang', s: 3, r: '30 s', t: 1 }],
    b: [{ n: 'Face pull', s: 3, r: '15' }], m: { n: 'Upper-back mobility', s: 1, r: '5 min', t: 1 } },
  musician: { n: 'Hands and posture', a: [{ n: 'Wrist and forearm mobility', s: 1, r: '5 min', t: 1 }, { n: 'Face pull', s: 3, r: '15' }],
    b: [{ n: 'Dead hang', s: 3, r: '30 s', t: 1 }], m: { n: 'Shoulder mobility', s: 1, r: '5 min', t: 1 } },
  fashion: { n: 'Posture and shape', a: [{ n: 'Hip thrust', s: 3, r: '10–12' }, { n: 'Face pull', s: 3, r: '15' }],
    b: [{ n: 'Incline walk', s: 1, r: '15 min', t: 1 }], m: { n: 'Hip mobility', s: 1, r: '5 min', t: 1 } },
  founder: { n: 'Think walk', a: [{ n: 'Incline walk (no phone)', s: 1, r: '12 min', t: 1 }], b: [{ n: "Farmer's carry", s: 3, r: '40 m', t: 1 }], short: true },
  foodie: { n: 'Engine', a: [{ n: 'Rower', s: 1, r: '10 min', t: 1 }], b: [{ n: 'Incline walk', s: 1, r: '20 min', t: 1 }] },
  artist: { n: 'Studio body', a: [{ n: 'Dead hang', s: 3, r: '30 s', t: 1 }, { n: 'Upper-back mobility', s: 1, r: '5 min', t: 1 }], b: [{ n: "Farmer's carry", s: 3, r: '40 m', t: 1 }] },
};
const blockFor = c => BLOCK[c.id] || c.tags.map(t => BLOCK[t]).find(Boolean) || null;

export function buildProgram(days, level) {
  const CS = campaignsOf(S), main = CS[0], rnd = seeded(String(S.created) + CS.map(c => c.id).join() + days + level);
  const pick = (pat, used) => { const L = P[pat].filter(x => !used.has(x)); const x = L[Math.floor(rnd() * L.length)] || P[pat][0]; used.add(x); return x; };
  const L = LEVEL[level] || LEVEL.some, B = main && blockFor(main), extra = CS.slice(1).map(blockFor).filter(Boolean);
  const seen = {};   // the B day of a split gets different lifts from the A day
  const out = SPLIT[days].map(([n, k], i) => {
    const used = new Set(seen[k] || []);
    let pats = DAY[k];
    if (B && B.short) pats = pats.slice(0, 5);                         // founders get it done in ~45 min
    if (main && main.id === 'fighter' && k !== 'legs' && k !== 'lower') pats = pats.filter(p => p !== 'bi');  // room for rounds
    const ex = pats.map(p => { const [s, r] = BIG.has(p) ? L.big : L.acc; return { n: pick(p, used), s, r }; });
    if (B) { ex.push(...(i % 2 ? B.b : B.a).map(x => ({ ...x }))); if (B.m) ex.push({ ...B.m }); }
    extra.forEach((X, j) => { if ((i + j) % 2 === 0) ex.push({ ...X.a[0] }); });   // your other characters show up every other day
    seen[k] = [...(seen[k] || []), ...ex.map(x => x.n)];
    return { n, ex };
  });
  const split = { 2: '2-day full body', 3: '3-day full body', 4: '4-day upper/lower', 5: '5-day push/pull/legs + upper/lower', 6: '6-day push/pull/legs' }[days];
  return { name: (main ? main.short + ' · ' : '') + split, src: 'gen', days: out, next: 0, made: Date.now(), lv: level };
}

/* ---------- reading your own PDF (stays on this device) ---------- */
const DAYRX = /^(day\s*\d+|week\s*\d+.*|mon(day)?|tue(s(day)?)?|wed(nesday)?|thu(rs(day)?)?|fri(day)?|sat(urday)?|sun(day)?|push|pull|legs?|upper|lower|full[\s-]?body|chest|back|shoulders|arms|glutes?|workout\s*[a-z0-9]+)\b/i;
const SETRX = /(\d{1,2})\s*(?:sets?\s*)?[x×X]\s*(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*(reps?|s|sec|seconds|min)?|(\d{1,2})\s*sets?\s*(?:of\s*)?(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*(reps?|s|sec|seconds|min)?/;
export async function readPdf(file) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise, lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = new Map();
    for (const it of tc.items) { if (!it.str.trim()) continue; const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push([it.transform[4], it.str]); }
    [...rows.entries()].sort((a, b) => b[0] - a[0]).forEach(([, r]) => lines.push(r.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' ').replace(/\s+/g, ' ').trim()));
  }
  return parse(lines);
}
export function parse(lines) {
  const days = []; let cur = null;
  for (const raw of lines) {
    const l = raw.replace(/^[\s•\-–*·\d.)]+(?=[A-Za-z])/, '').trim(); if (!l) continue;
    let m = l.match(SETRX);
    if (m) {
      const name = l.slice(0, m.index).replace(/[:\-–|,]+\s*$/, '').trim();
      if (name.length < 3 || name.length > 60 || !/[a-z]/i.test(name)) continue;
      const s = +(m[1] || m[4]), r = (m[2] || m[5]).replace(/\s/g, ''), u = m[3] || m[6] || '';
      if (!cur) days.push(cur = { n: 'Workout', ex: [] });
      cur.ex.push({ n: name, s: Math.min(s, 10), r: /s|sec|min/i.test(u) ? r + ' ' + u : r, t: /s|sec|min/i.test(u) ? 1 : undefined });
    } else if ((m = l.match(/^(.*?[a-z]{3}.*?)\s+(\d{1,2})\s+(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*$/i)) && m[1].length <= 60) {   // table: name | sets | reps
      if (!cur) days.push(cur = { n: 'Workout', ex: [] });
      cur.ex.push({ n: m[1].replace(/[:|,]+\s*$/, '').trim(), s: Math.min(+m[2], 10), r: m[3].replace(/\s/g, '') });
    } else if (l.length < 40 && DAYRX.test(l)) { days.push(cur = { n: l.replace(/[:\-–]+$/, ''), ex: [] }); }
  }
  return days.filter(d => d.ex.length);
}

/* ---------- session helpers ---------- */
export const today = () => S.prog && S.prog.days[(S.prog.next || 0) % S.prog.days.length];
export function last(name) {   // what you did on this exercise last time, to beat it
  for (let i = S.logs.length - 1; i >= 0; i--) { const x = S.logs[i].sets && S.logs[i].sets[name]; if (x && x.length) return x; }
  return null;
}
