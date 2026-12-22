/* SANMODE V10 · shared opportunity model + personal ranking.
   Same file runs in the browser (window.SMRank) and on the server (require('./rank.js')).
   Pure functions only: no network, no storage, no randomness. */
(function(root){
'use strict';
const DAY=864e5;
const ymd=d=>{d=new Date(d);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const days=(a,b)=>Math.round((Date.parse(b+'T12:00:00')-Date.parse(a+'T12:00:00'))/DAY);
const fd=d=>{const x=new Date(d+'T12:00:00');return x.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})};
const ft=t=>{const [h,m]=t.split(':').map(Number);return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM')};
const km=(a,b)=>{const R=6371,r=Math.PI/180,dLat=(b.y-a.y)*r,dLon=(b.x-a.x)*r,s=Math.sin(dLat/2)**2+Math.cos(a.y*r)*Math.cos(b.y*r)*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(s))};
const CATS=['festival','event','workshop','grant','scholarship','program','career','experience'];
const BUDGET={free:0,low:25,mid:100,any:Infinity};
const RADIUS={walk:2,near:10,metro:25,all:60};

/* Normalize any raw record (hand-curated seed, feed item, LLM extraction) into the V10 schema.
   Unknown values stay null; nothing is guessed. */
function normalize(r,src){
  if(!r||!r.id||!r.title)return null;
  const dl=(r.deadlines||[]).filter(d=>d&&/^\d{4}-\d{2}-\d{2}$/.test(d.d)).map(d=>({d:d.d,label:String(d.label||'Deadline'),fee:d.fee==null?null:String(d.fee)})).sort((a,b)=>a.d<b.d?-1:1);
  const sources=(r.sources||[]).filter(s=>s&&/^https:\/\//.test(s.u)).map(s=>({n:String(s.n||s.u),u:s.u}));
  const url=r.source_url||(sources[0]&&sources[0].u)||null;
  if(!url)return null; // no source, no opportunity
  let price=r.price;if(price==null&&r.cost&&/free/i.test(r.cost))price=0;if(price!=null&&!isFinite(+price))price=null;
  const loc=r.loc&&isFinite(r.loc.x)&&isFinite(r.loc.y)?{n:String(r.loc.n||''),s:String(r.loc.s||''),x:+r.loc.x,y:+r.loc.y}:null;
  return {
    id:String(r.id),title:String(r.title),org:String(r.org||''),
    category:CATS.includes(r.category)?r.category:({festival:'festival',mentoring:'program',course:'workshop',workshop:'workshop'}[r.type]||'program'),
    topics:(r.topics||r.goals||[]).map(String),region:r.region||'miami',
    loc,online:!!r.online,where:r.where||'',date:r.date||null,time:r.time||null,
    deadlines:dl,rolling:!!r.rolling,watch:!!r.watch,expected:r.expected||null,notify:r.notify||null,
    price:price==null?null:+price,priceText:r.priceText||r.cost||(dl[0]&&dl[0].fee)||null,
    eligibility:Object.assign({},r.eligibility||{}),fit:r.fit||'',why:r.why||'',needs:r.needs||[],
    source_url:url,sources:sources.length?sources:[{n:url,u:url}],
    checked:r.checked||(src&&src.checked)||null,
    confidence:['confirmed','listed','unconfirmed'].includes(r.confidence_level)?r.confidence_level:'listed',
    confidenceNote:typeof r.confidence==='string'?r.confidence:'',
    action:r.action&&/^https:\/\//.test(r.action.u)?{kind:r.action.kind||'open',label:String(r.action.label||'Open'),u:r.action.u}:{kind:'open',label:'Open the source',u:url},
    origin:r.origin||(src&&src.origin)||'seed'
  };
}

/* When is it actionable, and is it still alive? */
function view(o,today){
  const next=o.deadlines.find(d=>d.d>=today)||null;
  const eventAhead=o.date&&o.date>=today;
  const passed=(o.deadlines.length&&!next)||(o.date&&o.date<today&&!o.rolling);
  const status=next||eventAhead?'open':o.rolling?'rolling':o.watch?'watch':passed?'expired':'watch';
  const target=next?next.d:eventAhead?o.date:null;
  const fee=next&&next.fee&&/\$\s?(\d+)/.exec(next.fee);
  return {o,next,status,target,days:target?days(today,target):null,price:o.price!=null?o.price:fee?+fee[1]:null};
}

/* Dedupe by id and by (normalized title + source host) so two feeds listing the same thing collapse. */
function dedupe(list){const seen=new Set(),out=[];
  for(const o of list){if(!o)continue;let host='';try{host=new URL(o.source_url).host.replace(/^www\./,'')}catch(e){}
    const k2=o.title.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+'|'+host;
    if(seen.has(o.id)||seen.has(k2))continue;seen.add(o.id);seen.add(k2);out.push(o)}
  return out}

/* Personal ranking. profile: {goals[], interests[], budget, radius, avail[], student, home:{x,y}}
   ctx: {today, seen:{id:{first,n}}, hidden[], done[], needsMet(o)->bool}
   Returns ranked useful items and the excluded ones with a reason (for tests and the admin view). */
const USEFUL=25;
function rank(list,profile,ctx){
  profile=profile||{};ctx=ctx||{};const today=ctx.today||ymd(Date.now());
  const goals=profile.goals||[],ints=profile.interests||[],hidden=new Set(ctx.hidden||[]),done=new Set(ctx.done||[]),seen=ctx.seen||{};
  const budget=BUDGET[profile.budget]!=null?BUDGET[profile.budget]:Infinity,radius=RADIUS[profile.radius]||RADIUS.metro;
  const out=[],excluded=[];
  for(const o of dedupe(list)){
    const v=view(o,today),why=[],x=r=>excluded.push({id:o.id,reason:r});
    if(v.status==='expired'){x('expired');continue}
    if(hidden.has(o.id)){x('dismissed');continue}
    if(done.has(o.id)){x('completed');continue}
    const gi=goals.findIndex(g=>o.topics.includes(g)),ii=ints.includes(o.category);
    if(gi<0&&!ii){x('not relevant to your goals');continue}
    let s=gi>=0?50-gi*8:20;if(ii)s+=12;
    if(gi>=0)why.push('Fits your '+goals[gi]+' goal.');
    // eligibility
    const el=o.eligibility||{};
    if(el.student&&profile.student===false){x('ineligible: students only');continue}
    if(el.resident&&profile.region&&el.resident!==profile.region){x('ineligible: residency');continue}
    if(el.student&&profile.student==null)why.push('Students only: check you qualify.');
    // affordability
    if(v.price!=null){if(v.price>budget){x('over your budget');continue}s+=v.price===0?10:4;why.push(v.price===0?'Free.':'Costs $'+v.price+(budget<Infinity?', within your budget.':'.'))}
    else why.push('Cost not published: check before you commit.');
    // distance
    if(o.loc&&profile.home){const d=km(profile.home,o.loc);if(d>radius){x('outside your travel radius');continue}s+=Math.round(8*(1-d/radius));why.push(d<1?'Under 1 km from you.':Math.round(d)+' km from you.')}
    else if(o.online){s+=4;why.push('Online.')}
    // timing
    if(v.status==='open'){const d=v.days;s+=d<=2?6:d<=21?20:d<=60?10:2;
      why.push(v.next?(v.next.label+' '+fd(v.next.d)+' (in '+d+' day'+(d===1?'':'s')+').'):('On '+fd(o.date)+(o.time?' at '+ft(o.time):'')+'.'))}
    else if(v.status==='rolling'){s+=5;why.push('Open any time.')}
    else {s-=10;why.push(o.expected?'Not open yet; expected '+o.expected+'.':'Not open yet.')}
    // availability (soft)
    if(o.date&&o.time&&(profile.avail||[]).length){const dw=new Date(o.date+'T12:00:00').getDay(),we=dw===0||dw===6,ev=+o.time.slice(0,2)>=17;
      const slot=we?'weekends':ev?'evenings':'daytime';if(!profile.avail.includes(slot)){s-=15;why.push('Outside your usual availability.')}}
    // readiness for things that need prior work
    if(o.needs&&o.needs.length&&ctx.needsMet){const met=ctx.needsMet(o);if(met)s+=10;else if(v.days!=null&&v.days<=30){s-=25;why.push('Only realistic if the prep is already done.')}}
    // novelty
    const sn=seen[o.id];if(!sn)s+=8;else if(sn.first&&days(sn.first,today)>=3&&!sn.acted)s-=10;
    if(o.confidence==='unconfirmed'){s-=6;why.push('Listing not confirmed by the organizer: check the source.')}
    if(s<USEFUL){x('below usefulness threshold');continue}
    out.push(Object.assign(v,{score:s,why}))}
  out.sort((a,b)=>b.score-a.score||(a.days==null)-(b.days==null)||(a.days||0)-(b.days||0)||(a.o.id<b.o.id?-1:1));
  return {items:out,excluded};
}

/* Pick today's feed: 1 main + up to 2 optional, only from useful items, preferring different topics. */
function pickFeed(ranked,max){max=max==null?3:max;const L=ranked.items||ranked,picked=[],topics=new Set();
  for(const v of L){if(picked.length>=max)break;const t=v.o.topics[0];if(picked.length&&topics.has(t)&&L.some(w=>!picked.includes(w)&&w!==v&&!topics.has(w.o.topics[0])))continue;picked.push(v);topics.add(t)}
  for(const v of L){if(picked.length>=max)break;if(!picked.includes(v))picked.push(v)}
  return picked}

const ACT={register:'Register',navigate:'Go there',submit:'Prepare a submission',contact:'Contact the organizer',apply:'Apply',open:'Open'};
function missionTitle(o){const k=o.action.kind;return (ACT[k]||'Open')+': '+o.title.split(' · ')[0]}

const R={ft,fd,normalize,view,dedupe,rank,pickFeed,missionTitle,km,days,ymd,BUDGET,RADIUS,USEFUL,CATS};
if(typeof module!=='undefined'&&module.exports)module.exports=R;else root.SMRank=R;
})(typeof window!=='undefined'?window:globalThis);
