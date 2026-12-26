// Campaigns: pick who you're playing as. Everything the game sends you to is chosen for that character.
// id is what missions are tagged with (scout.json "cp"). i = interest tags used to weigh spots inside districts.
export const CAMPAIGNS = [
  { id: 'fighter', n: 'The Fighter', tag: 'From the bag to the ring.', c: '#ff3b47', ic: 'glove', i: ['fitness', 'sports'],
    m: ['Fight nights', 'Open sparring', 'Amateur tournaments'] },
  { id: 'athlete', n: 'The Athlete', tag: 'Faster, stronger, every week.', c: '#3ee08f', ic: 'run', i: ['fitness', 'running', 'sports'],
    m: ['Run clubs', 'Races', 'Big games'] },
  { id: 'filmmaker', n: 'The Filmmaker', tag: 'The city is your set.', c: '#ffb020', ic: 'film', i: ['film', 'art'],
    m: ['Screenings', 'Shoot locations', 'Festivals'] },
  { id: 'fashion', n: 'The Fashion Icon', tag: 'First in line, best dressed.', c: '#ff4fa3', ic: 'hanger', i: ['shopping'],
    m: ['Store launches', 'Drops', 'Fashion events'] },
  { id: 'musician', n: 'The Musician', tag: 'Get on the stage.', c: '#9b7bff', ic: 'music', i: ['music', 'nightlife'],
    m: ['Open mics', 'Live shows', 'Jam sessions'] },
  { id: 'founder', n: 'The Founder', tag: 'Build it. Meet the people who did.', c: '#4fb3ff', ic: 'briefcase', i: ['tech'],
    m: ['Launches', 'Founder meetups', 'Pitch nights'] },
  { id: 'foodie', n: 'The Foodie', tag: 'Eat the whole city.', c: '#ff8a3d', ic: 'food', i: ['food'],
    m: ['Legendary spots', 'New openings', 'Night markets'] },
  { id: 'artist', n: 'The Artist', tag: 'See it, make it, show it.', c: '#3fe0d0', ic: 'art', i: ['art'],
    m: ['Gallery nights', 'Art walks', 'Festivals'] },
];
// More you can search for. Each borrows missions from the closest main campaigns.
export const MORE = [
  ['Runner', 'run', ['athlete']], ['Bodybuilder', 'gym', ['athlete', 'fighter']], ['Basketball player', 'sports', ['athlete']],
  ['Soccer player', 'sports', ['athlete']], ['Photographer', 'camera', ['filmmaker', 'artist']], ['Content creator', 'camera', ['filmmaker', 'fashion']],
  ['Model', 'hanger', ['fashion']], ['DJ', 'music', ['musician']], ['Dancer', 'music', ['musician']], ['Chef', 'food', ['foodie']],
  ['Car enthusiast', 'car', ['founder']], ['Investor', 'chart', ['founder']], ['Gamer', 'controller', ['founder']],
  ['Writer', 'pen', ['artist', 'filmmaker']], ['Comedian', 'mic', ['musician', 'filmmaker']], ['Designer', 'art', ['artist', 'fashion']],
];
// Character progression: you start with one campaign; XP opens more slots (max 4).
// Going somewhere is the big XP; the gym is momentum. Paced so slot 2 takes about 2 weeks of real play,
// slot 3 about 6 weeks in, slot 4 about 3 months in. Nobody unlocks them in a day: missions are real, timed events.
export const XP = { main: 300, side: 150, world: 400, explore: 100, spot: 25, district: 50, gym: 50, streakStep: 10, streakMax: 50 };
export const SLOTS = [0, 2500, 7500, 15000];   // total XP that opens slots 2, 3, 4
export const passed = S => Object.keys(S.done).filter(k => /^(scout|gym|mini|x):/.test(k)).length;
import { TEST } from './store.js';
export const slotsOpen = S => TEST ? 4 : SLOTS.filter(n => (S.xp || 0) >= n).length;
export function picks(S) {              // saved campaigns, migrating the single-campaign save
  if (!S.campaigns) S.campaigns = S.campaign ? [S.campaign] : [];
  return S.campaigns;
}
// What a saved campaign means for mission matching: its own id plus any campaigns it borrows from
export function resolve(c) {
  const main = CAMPAIGNS.find(x => x.id === c.id);
  if (main) return { ...main, short: main.n.replace(/^The /, ''), tags: [main.id] };
  const more = MORE.find(x => x[0] === c.n);
  const base = more ? more[2] : [];
  return { id: c.id, n: 'The ' + c.n, short: c.n, tag: c.custom ? 'Your own campaign.' : 'Custom campaign.', c: '#ffd23f', ic: more ? more[1] : 'spark',
    i: base.flatMap(b => (CAMPAIGNS.find(x => x.id === b) || { i: [] }).i), m: [], tags: [c.id, ...base] };
}
export const campaignsOf = S => picks(S).map(resolve);
export const campaignOf = S => campaignsOf(S)[0] || null;
