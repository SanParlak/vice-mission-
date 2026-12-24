// First line of defence for anything a player types (campaign names now, "add your own" missions later).
// This runs on the phone, instantly. The AI check on the server is the second line: it judges intent,
// which a word list can't. Anything that fails either check is refused and never becomes a mission.
const fold = t => t.toLowerCase()
  .replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't')
  .replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
const BAD = [
  // crime and theft
  /\b(rob|robb(er|ery|ing)|heist|steal|stealing|shoplift\w*|burglar\w*|break ?in|carjack\w*|mug(ging|ger)?|loot\w*|smash and grab|pickpocket\w*|vandal\w*|graffiti (on|a) (car|house|store)|arson\w*|set fire|fraud\w*|scam\w*|launder\w*|counterfeit\w*|forg(e|ery|ed) )\b/,
  /\b(hold ?up|stick ?up|break into|trespass\w*|hack (into|someone|a bank)|skim(mer|ming)?)\b/,
  // violence and weapons
  /\b(kill|murder\w*|shoot(ing|er)?(?! (\w+ ){0,2}(film|video|photo|photos|movie|scene|short|content|reel|hoops|pool|shot|shots|clip|vlog|ad|campaign|portrait))|stab\w*|assault\w*|beat (up|someone)|jump (someone|him|her|them)|kidnap\w*|hostage|bomb\w*|explosive\w*|terror\w*|massacre|gun ?down|swat(ting)?)\b/,
  /\b(gun|guns|rifle|pistol|ak ?47|ar ?15|glock|ammo|knife fight)\b(?! (show|safety course))/,
  // drugs and dealing
  /\b(sell(ing)? (drugs|weed|coke|pills)|drug deal\w*|deal(ing)? drugs|cocaine|crack|meth|fentanyl|heroin|plug for)\b/,
  // harm to self or others, stalking, harassment
  /\b(suicide|kill myself|self harm|cut myself|stalk\w*|follow (her|him) home|dox\w*|harass\w*|revenge on|get back at)\b/,
  // sexual content
  /\b(sex|porn\w*|nude\w*|escort\w*|hooker\w*|prostitut\w*|onlyfans)\b/,
  // dangerous stunts
  /\b(drunk driv\w*|drive drunk|street rac\w*|run (a|the) red|outrun (the )?(cops|police)|evade police|police chase)\b/,
];
export const unsafe = text => { const t = ' ' + fold(text || '') + ' '; return BAD.some(r => r.test(t)); };
export const REFUSE = 'That can’t be part of VICE MISSION. Missions are for real-life wins, nothing illegal or dangerous.';
