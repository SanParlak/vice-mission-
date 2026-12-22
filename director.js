/* VICE MISSION Mission Director (V9)
   Campaigns -> milestones -> steps (missions). Each day: 1 main + up to 2 optional, ranked from real campaign state,
   today's schedule and real, sourced opportunities. Evidence engine: arrival is not completion; verified only from a
   real signal (GPS + dwell, workout log after a verified visit, calendar event, confirmation email, in-app work).
   Nothing here invents events, deadlines or personal data. */
(function(){'use strict';
const SM=window.SM,K=window.SMK;if(!SM||!K)return;
const S=()=>SM.S,{B,esc,icon,tile,money,T,fmtD,today,addDays,dBetween}=K,now=()=>Date.now();
const save=()=>K.save();
const css=`.dfeed{border:1px solid #ffffff1f;border-radius:16px;padding:10px;margin:10px 0;background:linear-gradient(#1b1e25,#14161b)}
.dfeed .dh{display:flex;align-items:center;gap:8px}.dfeed .dh b{font-size:15px}.dcard{border-radius:13px;padding:10px;margin-top:8px;background:#ffffff08;border-left:3px solid var(--c)}
.dcard.main{background:#ffffff0d;border-left-width:4px}.dcard .dt{font-weight:800;font-size:16px;line-height:1.2;margin:2px 0}.dcard.opt .dt{font-size:14.5px}
.dwhy{font-size:12.5px;color:#c9ced6;line-height:1.4;margin:6px 0}.dwhy ul{margin:4px 0 0;padding-left:16px}.dwhy li{margin:2px 0}.dcard .row.wrap{flex-wrap:wrap;gap:6px}.dcard .row.wrap button{min-height:38px;padding:0 11px;font-size:13px;width:auto;flex:1 1 auto;margin:0}.dcard .row.wrap .est{flex:0 0 auto}
.dcard.donec{opacity:.75}.dcard.donec .dt{text-decoration:line-through;text-decoration-color:#9ef0b8}
.est{display:inline-flex;align-items:center;gap:4px;font:800 10px/1 Inter,sans-serif;letter-spacing:.6px;text-transform:uppercase;padding:5px 7px;border-radius:7px;background:#ffffff12;color:#d7dbe2;white-space:nowrap}
.est.acc{color:#8fc7ff}.est.prog{color:#ffdb50}.est.pend{color:#ffb35c}.est.ver{color:#9ef0b8;background:#9ef0b81a}.est.self{color:#e8ebf0}.est.skip{color:#8b919c}.est.sug{color:#c8aaff}
.oc{border:1px solid #ffffff1a;border-radius:14px;padding:10px;margin:8px 0}.oc .ot{font-weight:800}.oc small{display:block;color:#b9bfc8;margin-top:3px;line-height:1.4}
.oc .dl{color:#ffdb50;font-weight:800}.oc .warn{color:#ffb35c}.oc a{color:#7fe7ff}
.gpick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.gpick button{min-height:64px;text-align:left;padding:10px;border-radius:14px;display:flex;flex-direction:column;align-items:flex-start;gap:3px}
.gpick button.on{outline:2px solid #ffdb50;background:#ffdb5014}.gpick small{font-weight:600;color:#b9bfc8}
.evl{font-size:12.5px;border-top:1px solid #ffffff14;padding:7px 0}.evl:first-child{border:0}.kpi{display:grid;grid-template-columns:1fr 1fr;gap:8px}.kpi div{background:#ffffff0a;border-radius:12px;padding:10px}.kpi b{display:block;font-size:22px}
.btnlink{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:0 12px;border-radius:12px;border:1px solid #ffffff26;color:#fff;text-decoration:none;font-weight:700;font-size:13px;background:#ffffff0d}.btnlink.primary{background:#ffdb50;color:#17191f;width:100%;min-height:48px;margin:10px 0;font-size:15px}.mp-st{margin:6px 0 2px}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- campaign templates ---------- */
const BD={
 feedback:['Pick 2 people who will be honest with you','Send them a private link yourself (VICE MISSION never sends anything)','Ask: where did you get bored, what confused you?','Write down the 3 notes you’ll act on'],
 screener:['Export H.264 1080p from your master file','Upload it as private or password-protected (Vimeo or similar)','Test the link in a private browser window','Paste the link into your submission notes'],
 pick:['List 5 products you know well enough to sell','Check SOLD listings for each on eBay (Advanced search → Sold items)','Pick the one with steady sales and a margin you like'],
 practice:['Pick one free course or tutorial for the skill','Block 25 minutes, phone face down','Write one line on what you learned'],
 roles:['Search 2 job boards for your target title','Save 5 roles that match your skills','Note each deadline, if listed']};
const TPL={
 film:{n:'Filmmaker',area:'film',icon:'🎬',blurb:'Finish a short and get it into festivals',proj:'Name of your film (optional)',
  ms:[{k:'cut',t:'Finish the cut',why:'A finished short unlocks festivals and Miami’s $50K Oolite residency.',bonus:1500,steps:[
    {k:'revise',t:'Revise {P}',why:'One focused pass on structure and escalation.',a:{type:'focus',min:45},r:1000},
    {k:'feedback',t:'Get feedback on {P}',why:'Two honest viewers outside the project.',a:{type:'breakdown',bd:'feedback'},v:'assisted',r:1500},
    {k:'lock',t:'Lock the final cut of {P}',why:'Picture lock: no more edits. Export the master file.',a:{type:'focus',min:45},v:'assisted',r:2000}]},
   {k:'fest',t:'Pick festivals',why:'Choose targets from real listings with real deadlines, fees and rules.',bonus:500,steps:[
    {k:'shortlist',t:'Choose a target festival for {P}',why:'Mark at least one festival as your target. Listings come with sources.',a:{type:'opps',goal:'film'},ev:'inapp',r:500}]},
   {k:'pkg',t:'Prepare the submission',why:'Everything a festival asks for, ready before you pay a fee.',bonus:1000,steps:[
    {k:'logline',t:'Write the logline and synopsis for {P}',why:'One sentence and ~150 words. Programmers read these first.',a:{type:'draft',kind:'logline'},ev:'inapp',r:600},
    {k:'screener',t:'Upload a private screener of {P}',why:'A password-protected link festivals can watch.',a:{type:'breakdown',bd:'screener'},v:'assisted',r:600},
    {k:'stills',t:'Pick 3 stills and a poster frame for {P}',why:'Festivals ask for stills; pick frames that sell the story.',a:{type:'focus',min:25},r:400}]},
   {k:'submit',t:'Submit',why:'You press submit and pay the fee yourself; VICE MISSION never does.',bonus:2000,steps:[
    {k:'submit',t:'Submit {P} to {F}',why:'{DL}',a:{type:'submit'},v:'assisted',ev:'email',mail:'from:filmfreeway.com (submission OR submitted OR received) newer_than:30d',r:3000}]},
   {k:'track',t:'Track the response',why:'Know when results come and what to do next.',bonus:500,steps:[
    {k:'notify',t:'Check {F} results',why:'{NT}',a:{type:'opps',goal:'film'},v:'assisted',ev:'email',mail:'from:filmfreeway.com (selected OR selection OR notification OR regret) newer_than:60d',on:'{NTD}',r:500}]}]},
 business:{n:'Business',area:'business',icon:'📦',blurb:'Validate a product and make your first sale online',proj:'Product or business name (optional)',
  ms:[{k:'learn',t:'Pick your product',why:'Choose one product with proof that it sells.',bonus:500,steps:[
    {k:'pick',t:'Pick one product to test',why:'Sold listings show real demand: no guessing.',a:{type:'breakdown',bd:'pick'},r:600}]},
   {k:'validate',t:'Validate it',why:'Check price and margin before buying stock.',bonus:800,steps:[
    {k:'price',t:'Write your price check for {P}',why:'Average sold price, fees and your cost on one line.',a:{type:'draft',kind:'price'},ev:'inapp',r:600}]},
   {k:'list',t:'First listing',why:'A live listing makes you a seller.',bonus:2000,steps:[
    {k:'draft',t:'Draft your first listing',why:'Title, description and price, written here first.',a:{type:'draft',kind:'listing'},ev:'inapp',r:800},
    {k:'publish',t:'Publish your first listing',why:'Publish only when ready; you press the button on eBay.',a:{type:'link',u:'https://www.ebay.com/sl/sell',label:'Open eBay selling'},v:'assisted',ev:'email',mail:'from:ebay.com (listed OR "your item" OR "listing") newer_than:14d',r:3000}]},
   {k:'grow',t:'Get a mentor',why:'Free expert eyes on your next move.',bonus:800,steps:[
    {k:'mentor',t:'Book a free SCORE mentor session',why:'Free mentoring from SCORE Miami-Dade. Bring your listing and numbers.',a:{type:'opp',id:'score-miamidade'},v:'assisted',ev:'calendar',cal:'score|mentor',mail:'from:score.org newer_than:30d',r:800}]}]},
 fitness:{n:'Fitness',area:'fitness',icon:'💪',blurb:'Train on a plan, with check-ins at your gym',
  ms:[{k:'habit',t:'Build the habit · 6 sessions',count:6,why:'Six completed sessions.',bonus:1000},{k:'base',t:'Base phase · 18 sessions',count:18,why:'Eighteen completed sessions.',bonus:2000},{k:'solid',t:'Solid · 36 sessions',count:36,why:'Thirty-six completed sessions.',bonus:4000}]},
 reading:{n:'Reader',area:'read',icon:'📚',blurb:'Read more books, log pages as you go',
  ms:[{k:'pickb',t:'Choose a book',why:'One book at a time.',bonus:200,steps:[{k:'pickbook',t:'Pick your next book',why:'Write the title once; then just log pages.',a:{type:'draft',kind:'book'},ev:'inapp',r:200}]},
   {k:'finish',t:'Finish the book',why:'Log pages as you read.',bonus:1500,steps:[]}]},
 skill:{n:'New skill',area:'college',icon:'🧠',blurb:'Learn something new with short practice blocks',proj:'Skill (optional)',
  ms:[{k:'start',t:'Start learning',why:'Three short sessions to get going.',bonus:600,steps:[
    {k:'p1',t:'Practice session 1: {P}',why:'25 minutes with one free course or tutorial.',a:{type:'focus',min:25,bd:'practice'},r:300},
    {k:'p2',t:'Practice session 2: {P}',why:'Same course, next lesson.',a:{type:'focus',min:25},r:300},
    {k:'p3',t:'Practice session 3: {P}',why:'Finish a lesson end to end.',a:{type:'focus',min:25},r:300}]},
   {k:'build',t:'Make something',why:'A small project proves the skill.',bonus:1200,steps:[
    {k:'proj',t:'Build one small project with {P}',why:'Small and finished beats big and stuck.',a:{type:'focus',min:45},v:'assisted',r:1200}]}]},
 career:{n:'Career',area:'life',icon:'💼',blurb:'Find and apply to roles that fit you',proj:'Target role (optional)',
  ms:[{k:'prep',t:'Get ready',why:'A resume that matches the role.',bonus:600,steps:[
    {k:'bullets',t:'Rewrite 3 resume bullets for {P}',why:'Results, numbers, and the words the role uses.',a:{type:'draft',kind:'resume'},ev:'inapp',r:600}]},
   {k:'search',t:'Find roles',why:'Five real roles you’d take.',bonus:600,steps:[
    {k:'roles',t:'Save 5 {P} roles that fit',why:'Real listings with real deadlines.',a:{type:'breakdown',bd:'roles'},r:500}]},
   {k:'apply',t:'Apply',why:'Send two strong applications.',bonus:1500,steps:[
    {k:'apply1',t:'Send application 1',why:'You submit it yourself.',v:'assisted',ev:'email',mail:'(subject:application OR subject:applying OR "thank you for applying") newer_than:14d',r:800},
    {k:'apply2',t:'Send application 2',why:'Same, second role.',v:'assisted',ev:'email',mail:'(subject:application OR subject:applying OR "thank you for applying") newer_than:14d',r:800}]}]}};
const ORDER=['film','business','fitness','reading','skill','career'];

/* ---------- opportunities ---------- */
let OPP=[],OPP_CHECKED='',oppErr='';
function loadOpps(){return fetch('opps.json').then(r=>r.json()).then(d=>{OPP=(d&&d.items)||[];OPP_CHECKED=d.checked||'';try{localStorage.setItem('sanmode-opps',JSON.stringify(d))}catch(e){}oppErr='';rerender()})
 .catch(()=>{try{const d=JSON.parse(localStorage.getItem('sanmode-opps')||'null');if(d){OPP=d.items||[];OPP_CHECKED=d.checked||'';oppErr='Offline: showing opportunities saved on '+(d.checked?fmtD(d.checked):'an earlier visit')+'.'}else oppErr='Opportunities couldn’t load (offline?). Missions still work.'}catch(e){}rerender()})}
const camps=()=>(S().camps||[]).filter(c=>c.on);
const campOf=m=>m&&m.camp&&(S().camps||[]).find(c=>c.id===m.camp);
const tplOf=c=>TPL[c.tpl];
function msDone(c,k){return (c.done||[]).includes(k)}
function needsMet(o){return (o.needs||[]).every(n=>{const [g,k]=n.split(':');const c=camps().find(x=>x.tpl===g);return c?msDone(c,k):false})}
function oppView(o){const t=today(),dls=(o.deadlines||[]).filter(d=>d.d>=t),next=dls[0]||null,passed=(o.deadlines||[]).length&&!next;
 const status=next?'open':o.rolling?'rolling':o.watch?'watch':passed?'expired':'watch';return {o,next,status,days:next?dBetween(t,next.d):null}}
function rankOpps(goal){const C=camps(),hide=S().oppHide||[],seen=new Set();
 return OPP.map(oppView).filter(v=>v.status!=='expired'&&!hide.includes(v.o.id)).filter(v=>{const k=v.o.id+'|'+(v.o.action&&v.o.action.u);if(seen.has(v.o.id)||seen.has(k))return false;seen.add(v.o.id);seen.add(k);return true})
  .map(v=>{const ci=C.findIndex(c=>(v.o.goals||[]).includes(c.tpl)),rel=ci<0?0:60-ci*10,met=needsMet(v.o);let feas=met?20:0,urg=0;
   if(v.days!=null){urg=v.days<=14?30:v.days<=45?15:5;if(!met&&v.days<=30)feas-=25}if(v.status==='rolling')urg+=5;if(v.status==='watch')urg-=10;if(/free/i.test(v.o.cost||''))feas+=10;
   return Object.assign(v,{rel,met,score:rel+feas+urg,ci})}).filter(v=>(!goal||(v.o.goals||[]).includes(goal))&&v.rel>0).sort((a,b)=>b.score-a.score)}
function readiness(v){if(v.met)return 'You meet the listed requirements.';const n=(v.o.needs||[])[0];if(!n)return '';const [g,k]=n.split(':'),c=camps().find(x=>x.tpl===g),ms=c&&(tplOf(c).ms.find(x=>x.k===k));
 return ms?(v.days!=null&&v.days<=30?'Only realistic if you finish “'+ms.t+'” before '+fmtD(v.next.d)+'.':'Needs “'+ms.t+'” first.'):''}
function targetOpp(){const tg=S().oppTarget||[];return tg.map(id=>OPP.find(o=>o.id===id)).filter(Boolean).map(oppView).find(v=>v.status==='open')||null}

/* ---------- materialize steps ---------- */
function fill(s,c){const tv=targetOpp(),tgt=tv&&tv.o;
 return String(s||'').replace(/\{P\}/g,c.proj||({film:'your short',business:'your product',skill:'the skill',career:'your target role'}[c.tpl]||'it'))
  .replace(/\{F\}/g,tgt?tgt.org.replace(/ \(.*\)/,''):'your target festival')
  .replace(/\{DL\}/g,tgt?((tgt.deadlines||[]).filter(d=>d.d>=today()).map(d=>d.label+' '+fmtD(d.d)+' ('+d.fee+')').join(' · ')+'. Confirm on the listing before paying.'):'Pick a target festival with an open deadline first.')
  .replace(/\{NT\}/g,tgt&&tgt.notify?'Notifications are due '+fmtD(tgt.notify)+' (per the listing).':'Check the listing for the notification date.')
  .replace(/\{NTD\}/g,tgt&&tgt.notify?tgt.notify:'')}
function mkStep(c,ms,s,prev){const A=tplOf(c);
 const m=K.M({title:fill(s.t,c),why:fill(s.why,c),area:A.area,kind:'main',origin:'goal',reward:s.r||500,verify:s.v||'manual',loc:'any',source:'Campaign · '+c.name+' · '+ms.t,
  camp:c.id,msk:ms.k,sk:s.k,after:prev?prev.id:'',assist:s.a||null,evk:s.ev||null,cal:s.cal||null,mail:s.mail||null,activateOn:s.on?fill(s.on,c):'',newAt:now()});
 S().missions.push(m);return m}
function openMs(c,i){const A=tplOf(c),ms=A.ms[i];if(!ms)return [];c.msi=i;if(ms.count||!ms.steps)return [];if(c.custom&&S().missions.some(m=>m.camp===c.id&&m.msk===ms.k))return [];let prev=null;const out=[];
 for(const s of ms.steps){const ex=S().missions.find(m=>m.camp===c.id&&m.msk===ms.k&&m.sk===s.k);if(ex){prev=ex;continue}prev=mkStep(c,ms,s,prev);out.push(prev)}
 if(c.tpl==='reading'&&ms.k==='finish'){const r=S().missions.find(m=>m.reading&&m.camp===c.id&&m.status!=='done');if(r)r.msk='finish'}
 return out}
function newCamp(tpl,proj){const c={id:'c'+K.uid(),tpl,name:TPL[tpl].n,proj:(proj||'').trim().slice(0,60),on:true,at:today(),msi:0,done:[]};S().camps=S().camps||[];S().camps.push(c);
 if(tpl==='fitness'){let g=S().missions.find(m=>m.plan);if(!g){g=K.gymMission();S().missions.push(g)}g.camp=c.id;g.msk='habit'}
 openMs(c,0);return c}
/* existing players: adopt what's already there instead of duplicating it */
function adopt(){const s=S();s.camps=[];const ms=s.missions;
 const isF=m=>m.area==='film'&&!m.daily&&!m.ev&&m.status!=='done'&&!m.camp;const films=ms.filter(isF);
 if(films.length){const proj=(T(films[0].title).match(/(?:Revise|Get feedback on) (.+)/)||[])[1]||'';const c={id:'c'+K.uid(),tpl:'film',name:'Filmmaker',proj,on:true,at:today(),msi:0,done:[]};s.camps.push(c);
  const rv=films.find(m=>/^Revise/.test(T(m.title))),fb=films.find(m=>/feedback/i.test(T(m.title)));
  if(rv)Object.assign(rv,{camp:c.id,msk:'cut',sk:'revise',assist:{type:'focus',min:45}});if(fb)Object.assign(fb,{camp:c.id,msk:'cut',sk:'feedback',assist:{type:'breakdown',bd:'feedback'}});openMs(c,0)}
 const biz=[];let m=ms.find(x=>x.area==='business'&&!x.after&&!x.daily&&x.kind!=='top');while(m&&biz.length<8){biz.push(m);m=ms.find(x=>x.after===m.id&&x.area==='business')}
 if(biz.length){const c={id:'c'+K.uid(),tpl:'business',name:'Business',proj:s.course||'',on:true,at:today(),msi:0,done:[],custom:1,msn:{learn:'Learn '+(s.course||'the course'),validate:'Validate a product',list:'First eBay listing'}};s.camps.push(c);
  const map=['learn','learn','validate','list','list'],sk=['login','module','evaluate','draft','publish'];
  biz.forEach((x,i)=>{Object.assign(x,{camp:c.id,msk:map[Math.min(i,4)],sk:sk[Math.min(i,4)]});if(sk[i]==='draft')x.assist={type:'draft',kind:'listing'};if(sk[i]==='publish'){x.assist={type:'link',u:'https://www.ebay.com/sl/sell',label:'Open eBay selling'};x.evk='email';x.mail='from:ebay.com (listed OR "your item" OR "listing") newer_than:14d';x.verify='assisted'}if(sk[i]==='module')x.assist={type:'focus',min:45}});
  const order=['learn','validate','list'];let i=0;while(i<3&&biz.filter(x=>x.msk===order[i]).every(x=>x.status==='done'))i++;c.msi=i;c.done=order.slice(0,i);if(i===3)openMs(c,3)}
 if(ms.some(x=>x.plan))newCamp('fitness');
 const rd=ms.find(x=>x.reading&&x.status!=='done');if(rd){const c={id:'c'+K.uid(),tpl:'reading',name:'Reader',proj:'',on:true,at:today(),msi:1,done:['pickb']};s.camps.push(c);rd.camp=c.id;rd.msk='finish'}
 if(/ebay|business|listing/i.test(s.goal||'')){const b=s.camps.find(c=>c.tpl==='business');if(b){s.camps.splice(s.camps.indexOf(b),1);s.camps.unshift(b)}}}
/* business milestones for adopted chains are custom: map msk keys to the template order */
function msList(c){const A=tplOf(c);return A.ms}
const msT=(c,ms)=>ms?((c.msn&&c.msn[ms.k])||ms.t):'';
function msIdx(c,k){return msList(c).findIndex(x=>x.k===k)}

/* ---------- milestone progression ---------- */
function sessions(c){const s=S();return Object.keys(s.wk||{}).filter(d=>d>=c.at&&K.dayDone(d)).map(d=>({d,ver:!!(s.wk[d].checkin)}))}
function checkMs(c,quiet){const A=tplOf(c),ms=A.ms[c.msi];if(!ms||msDone(c,ms.k))return false;let done=false,proof='self';
 if(ms.count){const L=sessions(c);done=L.length>=ms.count;proof=L.filter(x=>x.ver).length>=Math.ceil(ms.count/2)?'verified':'self'}
 else{const steps=S().missions.filter(m=>m.camp===c.id&&m.msk===ms.k);if(c.tpl==='reading'&&ms.k==='finish'){const r=steps[0];done=!!r&&r.status==='done'}else done=steps.length>0&&steps.every(m=>['done','dismissed'].includes(m.status))&&steps.some(m=>m.status==='done');
  proof=steps.length&&steps.filter(m=>m.status==='done').every(m=>m.proof==='verified')?'verified':'self'}
 if(!done)return false;
 c.done.push(ms.k);const amt=ms.bonus||1000;K.award('ms:'+c.id+':'+ms.k,'Milestone · '+c.name+' · '+msT(c,ms),amt,'Campaign milestone',proof);
 S().badges=S().badges||[];S().badges.push({k:c.tpl+':'+ms.k,t:ms.t,c:c.name,d:today()});
 const nx=A.ms[c.msi+1];let L=[];if(nx){L=openMs(c,c.msi+1)}else c.complete=today();
 if(!quiet){K.sfx('unlock');K.toast('Chapter complete · '+ms.t+' +'+money(amt)+(nx?' · Unlocked: '+nx.t:' · Campaign complete'));L.slice(0,1).forEach(m=>K.queueUnlock(m))}
 return true}
function checkAll(quiet){let ch=false;for(const c of camps()){let n=0;while(n++<6&&checkMs(c,quiet))ch=true}return ch}

/* ---------- the director: today's feed ---------- */
const OK=['open','active'];
const gymM=()=>S().missions.find(m=>m.plan);
const trainDay=()=>{const p=K.planFor(today());return p&&!p.rest};
function nextOf(c){const L=S().missions.filter(m=>m.camp===c.id&&!m.plan&&!m.reading&&OK.includes(SM.stat(m)));const o=k=>msIdx(c,k);
 return L.sort((a,b)=>(SM.stat(b)==='active')-(SM.stat(a)==='active')||o(a.msk)-o(b.msk))[0]||null}
function stepPos(m){const c=campOf(m);if(!c)return '';const L=S().missions.filter(x=>x.camp===c.id&&x.msk===m.msk&&!x.plan);const ms=tplOf(c).ms.find(x=>x.k===m.msk);return (ms?msT(c,ms):'')+(L.length>1?' · step '+(L.indexOf(m)+1)+' of '+L.length:'')}
function whyFor(m,c){const W=[],ms=tplOf(c).ms.find(x=>x.k===m.msk);
 W.push('Next step in your '+c.name+' campaign'+(ms?': '+msT(c,ms):'')+'.');if(m.why)W.push(T(m.why));
 const hooks=rankOpps(c.tpl).filter(v=>(v.o.needs||[]).some(n=>n===c.tpl+':'+m.msk));
 const lastD=v=>{const L=(v.o.deadlines||[]).filter(d=>d.d>=today());return L.length?dBetween(today(),L[L.length-1].d):-1};const h=hooks.find(v=>v.status==='open'&&lastD(v)>=7)||hooks.find(v=>v.status==='watch')||hooks[0];if(h){const last=(h.o.deadlines||[]).filter(d=>d.d>=today()).slice(-1)[0];W.push(h.status==='open'?h.o.org.replace(/ \(.*\)/,'')+' closes '+fmtD(last.d)+' ('+dBetween(today(),last.d)+' days). Only realistic if this milestone is done well before then; otherwise aim for a later festival.':h.o.title.split(' · ')[0]+' requires this milestone'+(h.o.expected?'; next cycle expected '+h.o.expected.split(' (')[0]:'')+'.')}
 if(m.due)W.push('Due '+fmtD(m.due)+'.');return W}
function cands(){const C=camps(),L=[],hr=new Date().getHours();
 C.forEach((c,ci)=>{const pri=100-ci*12;
  if(c.tpl==='fitness'){const g=gymM();if(g&&trainDay()&&!K.dayDone(today())&&OK.includes(SM.stat(g))){const p=K.planFor(today()),ms=tplOf(c).ms[c.msi],n=sessions(c).length;L.push({m:g,c,routine:1,score:pri-8+(hr<20?10:-40),line:'Today: '+p.t,why:['Today is '+p.t+' in your training schedule.',ms?'Progress: '+n+' of '+ms.count+' sessions toward “'+ms.t+'”.':'','Check in with GPS at the gym; logged sets after a verified visit count as a verified workout.'].filter(Boolean)})}return}
  if(c.tpl==='reading'){const r=S().missions.find(m=>m.reading&&m.camp===c.id&&OK.includes(SM.stat(m)));if(r){const pg=r.reading.page||0;L.push({m:r,c,routine:1,score:pri-18+(hr>=19?12:0),line:'Read 20 pages'+(r.reading.total?' · page '+pg+' of '+r.reading.total:''),why:['Twenty pages keeps '+r.reading.book+' moving. Log pages in the book and the session pays.']});return}}
  const n=nextOf(c);if(n){let sc=pri+(SM.stat(n)==='active'?25:0);if(n.due){const d=dBetween(today(),n.due);sc+=d<=3?30:d<=14?15:0}
   const tv=c.tpl==='film'?targetOpp():null;if(tv&&tv.days<=21)sc+=15;
   L.push({m:n,c,score:sc,line:stepPos(n),why:whyFor(n,c)})}});
 return L.sort((a,b)=>b.score-a.score)}
/* ---------- V10: personal opportunity feed ----------
   Real, sourced opportunities ranked for this player (rank.js). 1 main + up to 2 optional, only when useful.
   An empty feed is allowed: no filler. Missions you asked for (pinned) come first. */
const R=window.SMRank;
const AREA_OF={film:'film',business:'business',fitness:'fitness',reading:'read',skill:'college',career:'life'};
let API=null,API_FEED=null,API_ERR='';
const pinsFor=t=>S().missions.filter(m=>m.pinDay===t&&!(S().feed&&S().feed.d===t&&S().feed.skip.includes(m.id))&&(OK.includes(SM.stat(m))||(m.status==='done'&&m.doneAt&&K.ymd(new Date(m.doneAt))===t))).map(m=>m.id);
function profile(){const s=S(),p=s.profile||{};const goals=camps().map(c=>c.tpl);const me=SM.ME&&SM.ME();
 return {goals,interests:p.interests||[],budget:p.budget||'any',radius:p.radius||'metro',avail:p.avail||[],student:p.student==null?null:p.student,region:'miami',home:me&&isFinite(me.x)?{x:me.x,y:me.y}:null}}
function oppList(){const src=API_FEED&&API_FEED.opportunities?API_FEED.opportunities:OPP;return (src||[]).map(r=>R.normalize(r,{checked:OPP_CHECKED})).filter(Boolean)}
function oppCtx(extraHidden){const s=S();const done=s.missions.filter(m=>m.opp&&(m.status==='done')).map(m=>m.opp),dis=s.missions.filter(m=>m.opp&&m.status==='dismissed'&&m.closed!=='expired').map(m=>m.opp);
 return {today:today(),seen:s.oppSeen||{},hidden:(s.oppHide||[]).concat(dis,extraHidden||[]),done,needsMet}}
function ranked(extraHidden){if(!R)return {items:[],excluded:[]};return R.rank(oppList(),profile(),oppCtx(extraHidden))}
function oppMission(v){const s=S(),o=v.o,id='opp-'+o.id;let m=SM.byId(id);
 if(!m){if(o.loc){s.custom=s.custom||{};s.custom['opp_'+o.id]={n:o.loc.n,s:o.loc.s,x:o.loc.x,y:o.loc.y}}
  m=K.M({id,title:R.missionTitle(o),area:AREA_OF[o.topics.find(t=>AREA_OF[t])]||'life',status:'open',kind:'main',origin:'director',verify:o.loc?'gps':'manual',reward:300,
   loc:o.loc?'place':'any',pl:o.loc?'opp_'+o.id:null,why:o.why,source:o.org||'Opportunity',src:(o.sources[0]||{}).n,due:v.next?v.next.d:(o.date||''),opp:o.id,assist:{type:'oppgo'},dwell:o.category==='experience'||o.category==='event'?10:5});
  s.missions.unshift(m)}
 return m}
function sweepOpps(){const s=S(),alive=new Set(ranked().items.map(v=>v.o.id)),all=new Map(oppList().map(o=>[o.id,o]));let ch=false;
 for(const m of s.missions)if(m.opp&&OK.includes(SM.stat(m))&&m.status!=='active'){const o=all.get(m.opp);const v=o&&R.view(o,today());if(!o||v.status==='expired'){m.status='dismissed';m.closed='expired';m.closedAt=now();ch=true}}
 return ch}
/* Pacing: the day starts with SLOTS missions. Everything else waits in a queue and is invisible (map, lists, HUD).
   Finishing, closing or skipping one brings in the next. Queue order: what you set for today, then one next step per
   campaign (best first) interleaved with sourced opportunities, then other open goals with dates. */
const SLOTS=3;let VIS=null;
const normT=t=>String(T(t||'')).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function looseMains(skipIds){const s=S(),campT=new Set(s.missions.filter(m=>m.camp).map(m=>normT(m.title)));
 return s.missions.filter(m=>!m.camp&&!m.opp&&!m.plan&&!m.reading&&!m.daily&&(m.kind==='main'||m.origin==='ai')&&!['sug','director'].includes(m.origin)&&m.origin!=='user'&&OK.includes(SM.stat(m))&&!skipIds.includes(m.id)&&!campT.has(normT(m.title)))
  .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))}
/* Daily board (v12, asked for on 2026-12-19): instead of 3 slots, one mission per lane, each its own pin, spread
   around you: Story, Gym, Event, Challenge, Side, Hustle. Finish one and that lane brings in its next. */
/* Three layers (2026-12-20): a WORLD mission happens at a real place that is the point of it (an event, an opportunity,
   your gym, a scouted venue). Everything else is a HOME item: a checklist around your home, small XP. */
function isWorld(m){if(!m)return false;if(m.ev||m.plan||m.charge)return true;if(m.spotSug||m.chal)return false;return !!SM.place(m)&&(m.loc==='place'||!!m.opp||!!m.trip)}
const LANES=[['pin','Your call'],['tgoal','Trip'],['tgoal2','Trip'],['tour','Tour guide'],['tour2','Tour guide'],['local','Only here'],['story','Story'],['goal','Goal'],['goal2','Goal'],['gym','Gym'],['event','Event'],['event2','Event'],['disc','Discover'],['disc2','Discover'],['disc3','Discover'],['challenge','Challenge'],['side','Side'],['hustle','Hustle'],['active','Active']];
let LANE={};
const laneName=id=>{const l=LANE[id];if(!l)return '';const x=LANES.find(z=>z[0]===l);return x?x[1]:''};
function feed(){const s=S(),t=today();let F=s.feed;if(!F||F.d!==t||!F.v12)F=s.feed={d:t,v10:1,v11:1,v12:1,main:null,opt:[],skip:[],ex:[],by:'director',gen:0,seen:(F&&F.d===t&&F.seen)||[],done:(F&&F.d===t&&F.done)||[]};
 F.seen=F.seen||[];F.done=F.done||[];
 try{K.discover&&K.discover()}catch(e){}
 const allPins=pinsFor(t);sweepOpps();
 const bad=id=>F.skip.includes(id)||F.ex.includes(id),open=id=>{const m=SM.byId(id);return !!m&&!bad(id)&&OK.includes(SM.stat(m))};
 const R0=ranked(F.ex.concat(F.skip).map(id=>(SM.byId(id)||{}).opp).filter(Boolean)),info={};
 if(API_FEED&&API_FEED.day===t&&(API_FEED.picks||[]).length){const ord=API_FEED.picks.map(p=>p.id);R0.items.sort((a,b)=>{const ia=ord.indexOf(a.o.id),ib=ord.indexOf(b.o.id);return (ia<0?99:ia)-(ib<0?99:ib)})}
 R0.items.forEach(v=>{info['opp-'+v.o.id]={why:v.why,line:lineOf(v),v}});
 const A=cands().filter(x=>open(x.m.id));A.forEach(x=>{info[x.m.id]={why:x.why.slice(0,2),line:(x.line?x.line+' · ':'')+x.c.name}});
 const O=R.pickFeed(R0.items,8),L=looseMains(F.ex.concat(F.skip));
 const used=new Set(),lane={};let waiting=0;
 /* trip mode: home missions with a place far away pause; trip missions only fill the trip lanes */
 const TRIPSKIP=['story','goal','goal2','challenge'];/* on a trip the scouted goal missions take these lanes */
 const trip=s.trip&&s.trip.on?s.trip:null,TL=new Set(['tgoal','tgoal2','tour','tour2','local']);
 const far=m=>{if(!trip||!m)return false;const p=SM.place(m);return !!p&&SM.km(SM.ME(),p)>150};
 const take=(ln,ids)=>{let got=null;for(const id of ids){if(!id||used.has(id)||!open(id))continue;const mm=SM.byId(id);if(!isWorld(mm)||!!mm.trip!==TL.has(ln)||far(mm)||(trip&&TRIPSKIP.includes(ln)))continue;if(got){waiting++;continue}used.add(id);lane[id]=ln;got=id}return got};
 const M_=id=>SM.byId(id)||{},act=s.missions.filter(m=>SM.stat(m)==='active'&&!bad(m.id)).map(m=>m.id);
 const film=m=>m.area==='film'&&!m.ev&&!m.chal,biz=m=>m.area==='business';
 const pri=f=>s.missions.filter(m=>m.pri&&f(m)).map(m=>m.id),ofT=tp=>A.filter(x=>x.c.tpl===tp).map(x=>x.m.id);
 const oppOk=v=>v&&v.status==='open'&&v.met!==false&&!(v.o.needs||[]).some(n=>!needsMet({needs:[n]}));
 const useOpp=v=>{const id='opp-'+v.o.id;if(bad(id))return null;if(!SM.byId(id))oppMission(v);return id};
 // your own picks for today come first
 allPins.filter(id=>!M_(id).ev).forEach(id=>take('pin',[id]));
 if(trip){const tm=s.missions.filter(m=>m.trip===trip.id&&open(m.id)).sort((a,b)=>(SM.stat(b)==='active')-(SM.stat(a)==='active')||(a.tord||0)-(b.tord||0)),of=l=>tm.filter(m=>m.tl===l).map(m=>m.id);
  take('tgoal',of('tgoal'));take('tgoal2',of('tgoal'));take('tour',of('tour'));take('tour2',of('tour'));take('local',of('local'))}
 // Story: your next film step (what you accepted, the campaign, then what the interview built)
 take('story',act.filter(id=>film(M_(id))).concat(ofT('film'),pri(film),L.filter(film).map(m=>m.id)));
 // Goal: what your interview built for your other goals (up to two)
 const pg=pri(m=>!film(m)&&!biz(m)&&!m.ev&&!m.chal);take('goal',pg);take('goal2',pg);
 // Gym: today's session from your plan
 const g=gymM();take('gym',ofT('fitness').concat(g&&trainDay()&&!K.dayDone(t)?[g.id]:[]));
 // Event: a ticket or an event you chose; if that isn't today, also today's suggestion near you
 const evs=s.missions.filter(m=>m.ev&&open(m.id)).sort((a,b)=>((b.pinDay===t)-(a.pinDay===t))||((a.evSug?1:0)-(b.evSug?1:0))||(a.evS||'').localeCompare(b.evS||''));
 const sug=s.evSug&&s.evSug.d===t?s.evSug.id:null,mine=evs.filter(m=>m.ev!==sug),sm=evs.filter(m=>m.ev===sug);
 const e1=take('event',mine.map(m=>m.id).concat(sm.map(m=>m.id)));
 if(e1&&M_(e1).ev!==sug&&!(M_(e1).pinDay===t||M_(e1).evS===t))take('event2',sm.map(m=>m.id));
 // Challenge: a real deadline you can act on this week, every other day; otherwise a field challenge near you
 const odd=(+t.slice(8))%2===1,dl=O.find(v=>oppOk(v)&&v.days!=null&&v.days<=45);
 
 // Discover: fresh real places for your goals, new every day
 const dsc=s.missions.filter(m=>m.disc&&open(m.id)).sort((a,b)=>(SM.stat(b)==='active')-(SM.stat(a)==='active')).map(m=>m.id);take('disc',dsc);take('disc2',dsc);take('disc3',dsc);
 take('challenge',(odd&&dl?[useOpp(dl)]:[]));/* field challenges at random spots are gone (2026-12-20) */
 // Side: reading
 take('side',s.missions.filter(m=>m.reading).sort((a,b)=>(SM.stat(b)==='active')-(SM.stat(a)==='active')||((b.reading.page||0)-(a.reading.page||0))).map(m=>m.id).concat(ofT('reading')));
 // Hustle: eBay and money
 take('hustle',act.filter(id=>biz(M_(id))).concat(ofT('business'),pri(biz),L.filter(biz).map(m=>m.id)));
 // anything else you accepted stays on
 act.forEach(id=>take('active',[id]));
 const order=id=>LANES.findIndex(z=>z[0]===lane[id]);
 const vis=[...used].sort((a,b)=>order(a)-order(b));
 // spread "anywhere" missions to real spots around you
/* 2026-12-20: no more random spots for anywhere missions; they live at home now */
 if(false)vis.forEach(id=>{const m=M_(id);if(!m.pl&&!m.plan&&lane[id]!=='event'&&lane[id]!=='event2')K.spotFor(id,['pin','active','goal','goal2'].includes(lane[id])?(m.reading?'side':biz(m)?'hustle':'story'):lane[id])});
 for(const id of F.seen){const m=SM.byId(id);if(m&&m.status==='done'&&m.doneAt&&K.ymd(new Date(m.doneAt))===t&&!F.done.includes(id))F.done.push(id)}
 const prev=F.vis||[],freed=prev.some(id=>!vis.includes(id)&&!open(id)),fresh=vis.filter(id=>!prev.includes(id));
 if(prev.length&&freed&&fresh.length){const m=SM.byId(fresh[0]);if(m)setTimeout(()=>{K.sfx('discover');K.toast('Next up: '+T(m.title))},400)}
 vis.forEach(id=>{if(!F.seen.includes(id))F.seen.push(id)});F.vis=vis.slice();F.lanes=lane;LANE=lane;
 F.pins=vis.filter(id=>lane[id]==='pin');const rest=vis.filter(id=>lane[id]!=='pin');
 F.main=F.pins.length?null:(vis.find(id=>lane[id]==='story')||rest[0]||null);F.opt=rest.filter(id=>id!==F.main);
 F.waiting=waiting;VIS={d:t,ids:new Set(vis),n:s.missions.length,np:K.nPlaces?K.nPlaces():0,tk:trip?trip.id:''};
 s.oppSeen=s.oppSeen||{};vis.forEach(id=>{const m=SM.byId(id);if(m&&m.opp){const z=s.oppSeen[m.opp]=s.oppSeen[m.opp]||{first:t,n:0};if(z.last!==t){z.n++;z.last=t}track('shown',m.opp)}});
 F.info=info;return F}
/* what the map, the Now list and the HUD may show */
function visible(m){const s=S();if(!s||!s.dirOn||!m)return true;if(m.status==='done'||m.status==='dismissed')return true;if(s.redo)return false;
 if(!isWorld(m)&&m.origin!=='today')return false;/* home-layer item (your own pick for today still shows): shown around your home, not on the city map */
 if(s.trip&&s.trip.on){const p=SM.place(m);if(p&&SM.km(SM.ME(),p)>150)return false}/* on a trip, home places wait *//* setup being redone: missions wait until it's finished */
 if(!VIS||VIS.d!==today()||VIS.n!==s.missions.length||(K.nPlaces&&VIS.np!==K.nPlaces())||VIS.tk!==((s.trip&&s.trip.on&&s.trip.id)||'')||[...VIS.ids].some(id=>{const x=SM.byId(id);return !x||!OK.includes(SM.stat(x))}))feed();
 return VIS.ids.has(m.id)||SM.stat(m)==='active'||m.origin==='today'||!!m.charge}/* your own pick for today and a low battery always show */
function lineOf(v){const o=v.o;if(v.status==='open'&&v.next)return v.next.label+' '+fmtD(v.next.d);if(v.status==='open'&&o.date)return fmtD(o.date)+(o.time?' · '+R.ft(o.time):'');if(v.status==='rolling')return 'Open any time';return 'Not open yet'}
let lastFeedKey='';
function oppCard(m,slot,x){const o=(x&&x.v&&x.v.o)||oppList().find(z=>z.id===m.opp);if(!o)return '';const A=K.AREAS[m.area]||K.AREAS.life,done=m.status==='done',v=R.view(o,today());
 const conf={confirmed:'Confirmed by organizer',listed:'From the listing',unconfirmed:'Unconfirmed listing'}[o.confidence];
 return '<div class="dcard '+(slot==='opt'?'opt':'main')+(done?' donec':'')+'" style="--c:'+A.c+'"><div class="row">'+tile(m.area)+'<div class="grow"><small class="cap">'+(slot==='opt'?'Optional':'Main')+' · '+esc(o.category)+' · '+esc(lineOf(v))+'</small><div class="dt">'+esc(o.title)+'</div><small>'+esc(o.org)+(o.where?' · '+esc(o.where):'')+'</small></div></div>'+
  '<div class="dwhy"><b>Why:</b> '+esc(o.why)+'<ul>'+((x&&x.why)||[]).map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></div>'+
  '<small style="display:block;color:#9aa1ab">'+(v.price===0?'Free':v.price!=null?'$'+v.price:o.priceText?esc(o.priceText):'Cost not published')+' · <a href="'+esc(o.source_url)+'" target="_blank" rel="noopener" style="color:#7fe7ff">Source</a> · '+esc(conf)+(o.checked?' · checked '+fmtD(o.checked):'')+'</small>'+
  (done?'<div class="row" style="margin-top:6px">'+chip(m)+'</div>':'<div class="row wrap" style="margin-top:8px"><a class="btnlink primary" style="flex:1 1 100%" href="'+esc(o.action.u)+'" target="_blank" rel="noopener" data-act="doppgo" data-id="'+esc(m.id)+'">'+esc(o.action.label)+' ↗</a>'+
   (SM.place(m)?(SM.stat(m)==='active'?B(icon('pin')+'Waypoint set','ddir',m.id,'go'):B(icon('pin')+'Set waypoint','daccept',m.id)):(SM.stat(m)==='active'?'':B('Save','daccept',m.id)))+B('Not for me','dnotme',m.id)+B('Later','dsnooze',m.id)+'</div>')+fbRow(m)+'</div>'}
/* voluntary feedback: asked once, only after you opened the source or finished; ignoring it changes nothing */
function fbRow(m){if(!(m.opened||m.status==='done'))return '';if(m.fb)return '<small style="display:block;margin-top:6px;color:#9aa1ab">Thanks: noted as '+(m.fb==='y'?'useful':'not useful')+'.</small>';
 return '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><small class="grow" style="color:#9aa1ab">Was this worth your time? (optional)</small>'+B('Yes','dfb',m.id+':y')+B('No','dfb',m.id+':n')+'</div>'}
function feedItem(id,slot){const s=S(),F=s.feed,m=SM.byId(id);if(!m)return '';const x=(F.info||{})[id];if(m.opp)return oppCard(m,slot,x);
 const c=campOf(m),xi=x||{why:[m.why],line:''},A=K.AREAS[m.area]||K.AREAS.life,es=evState(m),done=m.status==='done';
 const why=slot==='pin'?[m.why,m.src?'Source: '+m.src+'.':''].filter(Boolean):(F.whyAI&&F.whyAI[id]?[F.whyAI[id]]:xi.why||[]).filter(Boolean);
 return '<div class="dcard '+(slot==='pin'?'main':slot)+(done?' donec':'')+'" style="--c:'+A.c+'"><div class="row">'+tile(m.area)+'<div class="grow"><small class="cap">'+(slot==='pin'?'Main · You set this':slot==='main'?'Main':'Optional')+(c?' · '+esc(c.name):'')+(xi.line?' · '+esc(xi.line):'')+'</small><div class="dt">'+esc(T(m.title))+'</div></div></div>'+
  (done?'<div class="row" style="margin-top:6px">'+chip(m)+'</div>':'<div class="dwhy"><b>Why:</b> '+why.map(esc).join(' ')+'</div><div class="row wrap">'+chip(m)+assistBtn(m)+(SM.stat(m)==='active'?'':B(SM.place(m)?'Set waypoint':'Accept','daccept',m.id,'primary'))+B('Skip','dskip',m.id)+B('Later','dsnooze',m.id)+'</div>')+'</div>'}
function profileCard(){const s=S();if(s.profile||s.profileSkip)return '';return '<div class="dcard opt" style="--c:#ffdb50"><div class="row"><div class="grow"><b>Tune what VICE MISSION looks for</b><br><small>Budget, how far you’ll travel, when you’re free. 4 taps, no typing.</small></div>'+B('Tune','dprofile',null,'primary')+'</div></div>'}
function feedBox(){if(S().redo)return '<div class="dfeed"><div class="dh"><div class="grow"><b>Finish your setup</b><br><small>'+(S().goalsAsked?'Goals saved. A few preference taps left':'Pick up where you left off; your taps so far are saved')+'. Your missions come back when you finish.</small></div>'+B('Continue setup','dresume',null,'primary')+'</div></div>';if(!S().camps||!S().camps.length)return '<div class="dfeed"><div class="dh"><div class="grow"><b>What are you working toward?</b><br><small>Pick goals once. VICE MISSION looks for real opportunities that fit, every day.</small></div>'+B('Pick goals','dgoals',null,'primary')+'</div></div>';
 const F=feed(),P=F.pins||[],ids=[...P,F.main,...F.opt].filter(Boolean),nm=ids.length,dn=(F.done||[]).length;
 const src=API_FEED?'Live research · updated '+(API_FEED.generated_at?new Date(API_FEED.generated_at).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'today'):'Seeded list · checked '+(OPP_CHECKED?fmtD(OPP_CHECKED):'recently')+' · no live research in this build';
 return '<div class="dfeed"><div class="dh"><div class="grow"><small class="cap">Today · found for you</small><br><b>'+(ids.length?(dn?dn+' done · ':'')+nm+' for now':dn?'All done for today':'Nothing worth your time today')+'</b></div>'+B('↻','dregen',null,'',' aria-label="Show different picks"')+'</div>'+
  (ids.length?P.map(id=>feedItem(id,'pin')).join('')+(F.main?feedItem(F.main,'main'):'')+F.opt.map(id=>feedItem(id,'opt')).join('')+((F.done||[]).length<3?'<small style="display:block;margin:6px 0;color:#ffd23f">Clear 3 today for a bonus chest ('+Math.min((F.done||[]).length,3)+'/3).</small>':'')+(F.waiting?'<small style="display:block;margin:6px 0;color:#9aa1ab">'+F.waiting+' more waiting. The next one appears when you finish or skip one of these.</small>':''):dn?'<p><small>You finished everything for today. Nice work.</small></p>':'<p><small>Nothing open right now fits your goals, budget and radius. That’s fine: VICE MISSION won’t invent busywork. It checks again tomorrow.</small></p>')+
  profileCard()+'<small style="display:block;margin-top:6px;color:#9aa1ab">'+esc(src)+(API_ERR?' · '+esc(API_ERR):'')+'</small>'+
  '<div class="row" style="margin-top:8px;gap:6px">'+B('All opportunities','dopps',null,'grow')+B('Campaigns','dcamps',null,'grow')+B('+ Your own','dayplan',null,'grow')+'</div><small style="display:block;margin-top:6px;color:#9aa1ab">Skip or dismiss anything: no penalties.</small></div>'}
async function regen(){const s=S(),F=feed();F.ex=F.ex.concat([F.main,...F.opt].filter(id=>{const m=SM.byId(id);return m&&SM.stat(m)!=='active'&&m.status!=='done'}));F.main=null;F.opt=[];F.gen++;F.whyAI=null;
 let f2=feed();if(![f2.main,...f2.opt].filter(Boolean).length){F.ex=[];f2=feed();K.toast('These are still the most useful picks right now')}
 K.sfx('discover');save();rerender()}
/* ---------- V10: backend link (optional) ----------
   With a backend, research runs on the server every day (app closed or not) and the feed arrives ready.
   Only a coarse location (~2 km grid) and the feed profile are sent; raw GPS stays on this device. */
const CONF=window.SANMODE_CONFIG||{};API=CONF.api==='same-origin'?location.origin:(CONF.api||null);
function coarseHome(){const me=SM.ME&&SM.ME();return me&&isFinite(me.x)?{x:Math.round(me.x*50)/50,y:Math.round(me.y*50)/50}:null}
async function api(path,o){o=o||{};const s=S(),h={'content-type':'application/json'};if(s.api&&s.api.token)h.authorization='Bearer '+s.api.token;
 const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),12000);
 try{const r=await fetch(API+path,{method:o.method||'GET',headers:h,body:o.body?JSON.stringify(o.body):undefined,signal:ac.signal});if(r.status===401&&s.api){s.api=null;save()}if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(tm)}}
const profForApi=()=>{const p=profile();return {goals:p.goals,interests:p.interests,budget:p.budget,radius:p.radius,avail:p.avail,student:p.student}};
async function apiSync(){if(!API)return;const s=S();
 try{if(!s.api){const r=await api('/api/players',{method:'POST',body:{region:'miami',coarse:coarseHome(),profile:profForApi()}});s.api={id:r.id,token:r.token};save()}
  const f=await api('/api/me/feed');API_FEED=f;API_ERR='';try{localStorage.setItem('sanmode-apifeed',JSON.stringify(f))}catch(e){}
  track('app_open');flushEvents()}
 catch(e){let c=null;try{c=JSON.parse(localStorage.getItem('sanmode-apifeed')||'null')}catch(x){}if(c)API_FEED=c;
  API_ERR=(navigator.onLine===false?'Offline':'Server unreachable')+(c?': showing the list saved '+fmtD(c.day||today()):': showing the built-in list')+'. Retrying when you’re back online.'}
 s.feed&&(s.feed.info=null);rerender()}
async function apiProfile(){if(!API||!S().api)return;try{await api('/api/me',{method:'PUT',body:{profile:profForApi(),coarse:coarseHome()}});await apiSync()}catch(e){}}
function track(type,opp,meta){const s=S();if(!API)return;s.apiQ=s.apiQ||[];const d=today();
 if(type==='app_open'&&s.apiOpen===d)return;if(type==='app_open')s.apiOpen=d;
 if(type==='shown'){s.apiShown=s.apiShown||{};const k=d+':'+opp;if(s.apiShown[k])return;s.apiShown[k]=1}
 s.apiQ.push({type,opp_id:opp||null,meta:meta||null});if(s.apiQ.length>200)s.apiQ.splice(0,s.apiQ.length-200);save()}
let flushing=false;async function flushEvents(){const s=S();if(!API||!s.api||flushing||!(s.apiQ||[]).length)return;flushing=true;const batch=s.apiQ.slice(0,100);
 try{await api('/api/me/events',{method:'POST',body:{events:batch}});s.apiQ.splice(0,batch.length);save()}catch(e){}finally{flushing=false}}
/* ---------- V10 onboarding: a few taps, no typing ---------- */
let profSel=null;
const PQ=[['budget','What can you spend on an opportunity?',[['free','Free only'],['low','Up to $25'],['mid','Up to $100'],['any','Whatever it takes']],0],
 ['radius','How far will you travel?',[['walk','Walking distance'],['near','About 10 km'],['metro','Anywhere in Miami'],['all','South Florida']],0],
 ['avail','When are you usually free?',[['daytime','Weekday daytime'],['evenings','Weekday evenings'],['weekends','Weekends']],1],
 ['interests','What should VICE MISSION look for?',[['event','Events'],['workshop','Workshops & classes'],['festival','Festivals'],['grant','Grants'],['scholarship','Scholarships'],['career','Jobs & hiring'],['experience','Free experiences']],1],
 ['student','Are you a current student?',[['yes','Yes'],['no','No']],0]];
function profileSheet(){const p=profSel=profSel||Object.assign({budget:'any',radius:'metro',avail:[],interests:[],student:null},S().profDraft||S().profile||{});
 K.sheet('Tune your feed','<p><small>Used only to rank what VICE MISSION finds. Change it any time in Settings.</small></p>'+PQ.map(([k,q,opts,multi])=>'<h3 style="margin:12px 0 6px">'+esc(q)+'</h3><div class="gpick">'+opts.map(([v,l])=>{const on=multi?(p[k]||[]).includes(v):k==='student'?(p.student===(v==='yes')):p[k]===v;return '<button type="button" data-act="dpq" data-id="'+k+':'+v+'" class="'+(on?'on':'')+'"><b>'+esc(l)+'</b></button>'}).join('')+'</div>').join('')+
  B('Save','dprofgo',null,'primary')+B('Skip for now','dprofskip'))}
function profileGo(){const s=S();s.profile=Object.assign({},profSel,{set:today()});profSel=null;delete s.profDraft;s.feed=null;save();apiProfile();K.closeSheet();K.missions(0);K.toast('Feed tuned · here’s what fits');finishRedo()}

/* ---------- V10 mission lifecycle (no evidence interface) ----------
   suggested > accepted > waypoint active > arrived > completed | unresolved, or closed by you.
   GPS confirms arrival, never exercise or attendance. Nothing asks you to prove yourself, and declining location
   or email access never lowers a reward. */
const EST={suggested:['sug','Suggested'],accepted:['acc','Accepted'],'waypoint active':['prog','Waypoint active'],arrived:['pend','Arrived'],completed:['ver','Completed'],closed:['self','Closed'],unresolved:['skip','Unresolved'],skipped:['skip','Skipped']};
function evState(m){const s=SM.stat(m),F=S().feed;
 if(s==='done')return m.proof==='verified'?'completed':'closed';
 if(s==='dismissed')return m.closed==='unresolved'||m.closed==='expired'?'unresolved':'skipped';
 if(s==='proposed')return 'suggested';
 if(F&&F.d===today()&&F.skip.includes(m.id))return 'skipped';
 if(m.arr&&m.arr.day===today()&&!m.plan)return 'arrived';
 if(s==='active')return SM.place(m)?'waypoint active':'accepted';
 if(m.acc||m.origin==='user'||m.kind==='top'||m.plan||m.reading)return 'accepted';return 'suggested'}
function chip(m){const e=evState(m),x=EST[e]||EST.suggested;return '<span class="est '+x[0]+'">'+x[1]+(m.arrSim&&!m.arr&&!['completed','closed'].includes(e)?' · simulated arrival':'')+'</span>'}
function proof(k,o){const s=S();s.proofs=s.proofs||[];if(s.proofs.some(p=>p.k===k))return false;s.proofs.unshift(Object.assign({k,at:now()},o));if(s.proofs.length>200)s.proofs.length=200;return true}
const dwellMin=m=>m.dwell||(m.ev?30:15);
const hm=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
function notifyArrival(m,g){const s=S(),k='arr:'+m.id+':'+today();s.notified=s.notified||{};if(s.notified[k])return;s.notified[k]=now();
 const body=m.plan?'Arrived at '+g.n+'.':'You’re at '+g.n+'. Stay about '+dwellMin(m)+' min and it completes.';K.sfx('accept');K.toast(body);
 try{if(s.priv&&s.priv.notif&&window.Notification&&Notification.permission==='granted'&&document.hidden)new Notification('VICE MISSION',{body,tag:k})}catch(e){}}
/* arrival(): the one entry point for a location reading (live engine, "Use my location now", Reality mode). */
function arrival(m,fix,via){const s=S(),g=SM.place(m);if(!g)return {ok:false,msg:'No destination'};if(['done','dismissed'].includes(m.status))return {ok:false,msg:'Already finished · each mission pays once'};
 if(s.priv&&s.priv.loc===false)return {ok:false,msg:'Location is off. You can close the mission yourself: same reward.'};
 if(s.priv&&s.priv.locPause>now())return {ok:false,msg:'Location is paused.'};
 if(!fix||fix.sim){m.arrSim={at:now(),via};save();return {ok:false,sim:true,msg:'Arrived (simulated) · nothing counted'}}
 const ft=fix.t||now();if(m.lastFt&&ft<=m.lastFt)return {ok:false,dup:true,msg:'That GPS reading was already used. Waiting for a fresh one.'};
 if(!(fix.acc<=100))return {ok:false,weak:true,msg:'GPS too weak (±'+Math.round(fix.acc||0)+' m) to count'};
 const d=K.km(fix,g)*1000;if(d>(g.r||K.GEO_R)+Math.min(fix.acc,100))return {ok:false,far:true,d,msg:'Not there yet ('+(d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km')+' away)'};
 m.lastFt=ft;
 if(m.plan){const w=K.W();if(!w.checkin){w.checkin={at:now(),d:Math.round(d)};proof('arr:'+m.id+':'+today(),{mid:m.id,type:'gps-arrival',t:T(m.title),d:Math.round(d),acc:Math.round(fix.acc)});notifyArrival(m,g)}save();
  return {ok:true,msg:'Arrived at '+g.n+'. That records the visit, not a workout.'}}
 if(!m.arr||m.arr.day!==today()){m.arr={at:now(),day:today(),d:Math.round(d),acc:Math.round(fix.acc),ft};proof('arr:'+m.id+':'+today(),{mid:m.id,type:'gps-arrival',t:T(m.title),d:Math.round(d),acc:Math.round(fix.acc)});delete m.arrSim;notifyArrival(m,g);if(m.opp)track('arrived',m.opp);save();
  return {ok:true,pending:true,msg:'You’re at '+g.n+'. It completes after about '+dwellMin(m)+' min here.'}}
 if(m.arr.out){m.arr.at=now();delete m.arr.out;save()} // came back: the stay restarts
 const stay=(now()-m.arr.at)/60000;if(stay<dwellMin(m)){save();return {ok:true,pending:true,msg:'Here · '+Math.floor(stay)+' of '+dwellMin(m)+' min'}}
 proof('dwell:'+m.id+':'+today(),{mid:m.id,type:'gps-dwell',t:T(m.title),min:Math.round(stay)});
 K.finish(m,'Arrived and stayed '+Math.round(stay)+' min at '+g.n+' · confirms you were there, not what you did','verified');if(m.opp)track('outcome_confirmed',m.opp,{via:'location'});flushEvents();
 return {ok:true,done:true,msg:'Destination reached · mission passed'}}
/* workouts: a gym arrival never claims a workout, and there is no bonus tied to sharing location. Without an
   authorized workout record (native app only), your logged sets stay your own record. */
function workoutEvidence(){}
/* calendar: shown as context only (a scheduled event isn't proof anything happened) */
function calEvidence(){const s=S(),ev=(s.cal&&s.cal.events)||[];if(!ev.length)return;for(const m of s.missions){if(!m.cal||m.status==='done'||m.calEv)continue;const re=new RegExp(m.cal,'i'),e=ev.find(e=>re.test(e.t)&&e.d>=addDays(today(),-30));
 if(e&&!s.missions.some(x=>x.calEv&&x.calEv.k===e.k))m.calEv={k:e.k,d:e.d,t:String(e.t).slice(0,80)}}}
/* email: if you turned it on, one passive read-only Gmail search per open mission per day; a real confirmation
   email completes the mission. Nothing to tap, nothing to prove. */
let mcpNS;const mcp=async()=>{if(mcpNS!==undefined)return mcpNS;try{mcpNS=window.claude&&window.claude.use?await Promise.race([window.claude.use('mcp'),new Promise(r=>setTimeout(()=>r(null),12000))]):null}catch(e){mcpNS=null}return mcpNS};
function threadsOf(p){if(!p)return [];if(Array.isArray(p))return p;for(const k of ['threads','items','results'])if(Array.isArray(p[k]))return p[k];return []}
async function mailCheck(m){const s=S();if(!(s.priv&&s.priv.mail)||!m.mail||!OK.includes(SM.stat(m)))return null;const ns=await mcp();if(!ns)return 'unavailable';
 try{const r=await ns.callTool('Gmail','search_threads',{query:m.mail,pageSize:5,view:'THREAD_VIEW_MINIMAL'},{cache:false});const L=threadsOf(r.payload),used=new Set((s.proofs||[]).filter(p=>p.type==='email').map(p=>p.tid));
  const hit=L.find(t=>t&&t.id&&!used.has(t.id));if(!hit)return 'none';
  const msg=(hit.messages&&hit.messages[0])||hit,subj=String(msg.subject||hit.subject||'Confirmation email').slice(0,80);
  proof('mail:'+hit.id,{mid:m.id,type:'email',tid:hit.id,t:T(m.title),detail:'Email: '+subj});K.finish(m,'Confirmation email · '+subj,'verified');if(m.opp)track('outcome_confirmed',m.opp,{via:'email'});return 'found'}
 catch(e){return 'error'}}
let mailBusy=false;async function mailSweep(){const s=S();if(mailBusy||!(s.priv&&s.priv.mail))return;s.mailSwept=s.mailSwept||{};mailBusy=true;
 try{for(const m of s.missions.filter(m=>m.mail&&OK.includes(SM.stat(m)))){const k=m.id+':'+today();if(s.mailSwept[k])continue;s.mailSwept[k]=1;save();const r=await mailCheck(m);if(r==='unavailable')break}}finally{mailBusy=false}}
function evidenceBox(m){if(!m)return '';const s=S(),p=SM.place(m),st=SM.stat(m),open=OK.includes(st),auto=p&&m.verify==='gps'&&!m.plan;
 const how=m.plan?'Arriving at your gym records the visit. Workouts are your own log; VICE MISSION doesn’t claim them.':auto?'Completes by itself when you arrive and stay about '+dwellMin(m)+' min with live location on. It confirms you were there, not what you did.':m.mail&&s.priv&&s.priv.mail?'Completes by itself if a confirmation email arrives (email checks are on).':m.evk==='inapp'?'Completes when the work is done inside VICE MISSION.':'Close it when you’re done. Same reward; nothing is claimed.';
 const lv=SM.live&&SM.live(),pr=s.priv||{},loc=pr.loc===false?'Location is off: close it yourself when done.':pr.locPause>now()?'Location paused until '+hm(pr.locPause)+'.':lv&&lv.on?'Live location on'+(lv.hi?'':' (battery saver while you’re far away)')+'.':'Live location isn’t running right now.';
 const facts=[];if(m.arr&&m.arr.day===today())facts.push('Arrived '+hm(m.arr.at)+(m.arr.out?' · left the area; the stay restarts when you’re back':' · '+Math.min(dwellMin(m),Math.floor((now()-m.arr.at)/60000))+' of '+dwellMin(m)+' min'));
 if(m.arrSim)facts.push('Simulated arrival (Reality mode): not counted.');if(m.calEv)facts.push('In your calendar: '+m.calEv.t+' · '+fmtD(m.calEv.d));
 return '<div class="box stack"><div class="row"><b class="grow">Status</b>'+chip(m)+'</div><small>'+esc(how)+'</small>'+(auto&&open?'<small>'+esc(loc)+'</small>':'')+facts.map(f=>'<small>• '+esc(f)+'</small>').join('')+
  (open&&!m.plan&&!m.reading?'<div class="row wrap" style="gap:6px">'+(auto&&pr.loc!==false?B(icon('pin')+'Use my location now','darrive',m.id,'grow'):'')+B('Close mission','dclose',m.id,'grow')+'</div>':'')+'<small id="dmail"></small></div>'}
const lbl=p=>p.type==='gps-arrival'?'Arrived · '+p.d+' m from the spot (±'+p.acc+' m)':p.type==='gps-dwell'?'Stayed '+p.min+' min':p.type==='email'||p.type==='calendar'?p.detail:p.type==='inapp'?p.detail:p.type;

/* ---------- V10 location engine ----------
   One stream: the minimap's live GPS (index.html onFix -> 'fix') drives waypoints, arrivals and the glasses view.
   Geofences = accepted destination missions (+ your gym on training days). Accuracy is adaptive: high near a
   geofence, battery-saving when everything is more than 3 km away. Browser build: works only while VICE MISSION is
   open; background tracking needs the native adapter (see native/LOCATION_ADAPTER.md, not built). */
const LOC={last:null,state:'idle',nearest:null,fixes:0,since:now()};
function watched(){const t=today();return S().missions.filter(m=>OK.includes(SM.stat(m))&&SM.place(m)&&!m.plan&&m.verify==='gps'&&(SM.stat(m)==='active'||m.acc||(m.origin==='user'&&(!m.pinDay||m.pinDay<=t))))}
function onLiveFix(f){const s=S();if(!s||!s.dirOn||!f)return;const pr=s.priv||{};if(pr.loc===false||pr.locPause>now())return;
 if(LOC.last&&f.t<=LOC.last.t)return;LOC.last={t:f.t};LOC.fixes++;
 if(!(f.acc<=100)){LOC.state='weak';return}
 LOC.good={x:f.x,y:f.y,acc:f.acc,t:f.t};
 const L=watched(),g=gymM();if(g&&trainDay()&&SM.place(g))L.push(g);let near=Infinity,ch=false;
 for(const m of L){const p=SM.place(m),d=K.km(f,p)*1000,R0=(p.r||K.GEO_R)+Math.min(f.acc,100);near=Math.min(near,d);
  if(d<=R0){if(m.plan&&K.W().checkin)continue;const r=arrival(m,{x:f.x,y:f.y,acc:f.acc,t:f.t},'live');if(r.ok)ch=true}
  else if(m.arr&&m.arr.day===today()&&!m.arr.out&&d>R0+60){m.arr.out=now();save();ch=true}}
 LOC.nearest=near;LOC.state='ok';if(SM.setLiveMode)SM.setLiveMode(!(near>3000));if(ch)rerender()}
SM.on('fix',onLiveFix);
/* a phone standing still sends few new fixes: every 30 s, re-check missions you're waiting at using the last good
   reading (only if it is under 3 min old), so the stay can finish without you moving. */
let dwellAsk=0;
function dwellCheck(){const s=S(),G=LOC.good,pr=s.priv||{};if(pr.loc===false||pr.locPause>now())return;
 const wait=s.missions.some(m=>m.arr&&m.arr.day===today()&&!m.arr.out&&OK.includes(SM.stat(m)));if(!wait)return;
 const lv=SM.live&&SM.live(),fresh=G&&(now()-G.t<18e4||(lv&&lv.on&&now()-G.t<9e5)); // watch running + no new fix = not moving
 if(!fresh){if(now()-dwellAsk>12e4){dwellAsk=now();K.gpsFix().then(f=>{if(!f.err)onLiveFix({x:f.x,y:f.y,acc:f.acc,t:now()})})}return}let ch=false;
 for(const m of s.missions)if(m.arr&&m.arr.day===today()&&!m.arr.out&&OK.includes(SM.stat(m))&&SM.place(m)){const r=arrival(m,{x:G.x,y:G.y,acc:G.acc,t:Math.max(now(),(m.lastFt||0)+1)},'live');if(r.done)ch=true}
 if(ch)rerender()}
/* missions tied to an opportunity whose moment passed without completion close as "unresolved": no penalty,
   no claim that anything happened, and the marker leaves the map. */
function unresolvedSweep(){const s=S(),t=today();let ch=false;for(const m of s.missions){if(!m.opp||!OK.includes(SM.stat(m))||!m.due||m.due>=t)continue;
  const o=oppList().find(x=>x.id===m.opp),v=o&&R.view(o,t);if(v&&v.status!=='expired'&&!(o.date&&o.date<t))continue;
  m.status='dismissed';m.closed='unresolved';m.closedAt=now();track('outcome_unresolved',m.opp);ch=true}
 if(ch){save();rerender()}}
function locIntro(){const s=S();s.priv=s.priv||{loc:true,mail:false};if(s.priv.locAsked)return K.startLive();if(window.claude&&window.claude.use)return;/* inside claude.ai pages can't read GPS: don't ask */
 const go=()=>{if(document.querySelector('dialog').open||K.cineOn())return setTimeout(go,3000);
  K.sheet('Live location','<p>Puts you on the map and checks you in when you arrive.</p><details class="more"><summary>Privacy</summary><div class="stack"><small>• It confirms you were somewhere, never what you did there.</small><small>• Your exact position stays on this phone. With the VICE MISSION server, only a ~2 km area is shared to find things near you.</small><small>• No movement history is kept. You can pause or turn it off any time in Settings → Privacy & location.</small><small>• Background tracking needs the VICE MISSION phone app (not built yet). In this browser it only runs while VICE MISSION is open.</small><small>• Everything works without it: you just close missions yourself, same rewards.</small></div></details><div class="vact">'+
   B('Not now','dlocno','','mp-more')+B('Turn on','dlocyes',null,'primary')+'</div>')};
 if(window.navigator.permissions&&navigator.permissions.query){navigator.permissions.query({name:'geolocation'}).then(p=>{if(p.state==='granted'){s.priv.locAsked=1;save();K.startLive()}else setTimeout(go,1800)}).catch(()=>setTimeout(go,1800))}else setTimeout(go,1800)}

/* ---------- mission assistance ---------- */
function assistBtn(m){const a=m.assist,s=SM.stat(m);if(!OK.includes(s))return '';
 if(m.plan)return B(icon('gym')+'Open workout','detail',m.id);if(m.reading)return B(icon('book')+'Log pages','detail',m.id);
 const p=SM.place(m);if(!a)return p?B(icon('pin')+'Directions','ddir',m.id):'';
 if(a.type==='focus')return K.focusOn(m.id)?B('Focus running','focusbar',m.id):B(icon('clock')+a.min+'-min focus','dfocus',m.id);
 if(a.type==='breakdown')return B(icon('list')+'Break it down','dbd',m.id);if(a.type==='draft')return B('✎ '+({logline:'Write it here',listing:'Draft listing',price:'Price check',resume:'Rewrite bullets',book:'Pick book'}[a.kind]||'Draft'),'ddraft',m.id);
 if(a.type==='opps')return B('See festivals','dopps',a.goal||'');if(a.type==='opp')return B('Open details','dopp',a.id);if(a.type==='submit')return B('Submission checklist','dsubmit',m.id);
 if(a.type==='link')return B('↗ '+esc(a.label||'Open'),'dlink',m.id);return ''}
function bdSheet(m){const a=m.assist||{},L=a.steps||BD[a.bd]||[],c=m.bd||[];K.sheet('Break it down','<p><b>'+esc(T(m.title))+'</b></p>'+L.map((t,i)=>'<label class="check"><input type="checkbox" data-bdi="'+i+'" '+(c[i]?'checked':'')+'> '+esc(t)+'</label>').join('')+'<small>Ticks are just for you; the mission is completed from its briefing.</small>'+B('Done for now','detail',m.id,'primary'));
 document.querySelectorAll('[data-bdi]').forEach(x=>x.onchange=()=>{m.bd=m.bd||[];m.bd[+x.dataset.bdi]=x.checked;K.save()})}
const DRAFT={logline:{t:'Logline and synopsis',f:[['logline','Logline (one sentence)','A [character] must [goal] before [stakes]…',200],['syn','Synopsis (~150 words)','',1200]],min:40},
 listing:{t:'Your first listing',f:[['title','Title (80 characters max)','',80],['desc','Description','Condition, what’s included, shipping…',1500],['price','Price ($)','',12]],min:30},
 price:{t:'Price check',f:[['avg','Average SOLD price ($)','',12],['fees','eBay fees + shipping ($)','',12],['cost','Your cost ($)','',12],['note','What you decided','',300]],min:6},
 resume:{t:'Resume bullets',f:[['b1','Bullet 1','Did X, which led to Y (number)',220],['b2','Bullet 2','',220],['b3','Bullet 3','',220]],min:40},
 book:{t:'Your next book',f:[['book','Title','',80],['by','Author','',60],['pages','Total pages (optional)','',6]],min:2}};
function draftSheet(m,busy){const a=m.assist||{},D=DRAFT[a.kind];if(!D)return;const v=m.draft||{},sp=K.sample();
 K.sheet(D.t,'<p><b>'+esc(T(m.title))+'</b></p>'+D.f.map(([k,l,ph,mx])=>'<label>'+l+(mx>200?'<textarea id="dr-'+k+'" maxlength="'+mx+'" placeholder="'+esc(ph)+'">'+esc(v[k]||'')+'</textarea>':'<input id="dr-'+k+'" maxlength="'+mx+'" placeholder="'+esc(ph)+'" value="'+esc(v[k]||'')+'">')+'</label>').join('')+
  (sp&&a.kind!=='book'&&a.kind!=='price'?B(busy?'Drafting…':'✦ Suggest a first draft with AI','ddraftai',m.id):'')+'<small>Saved privately in VICE MISSION. Nothing is sent or posted anywhere; you copy it where it needs to go.</small>'+B('Save','ddraftsave',m.id,'primary'))}
function draftSave(m){const D=DRAFT[(m.assist||{}).kind];const v={};D.f.forEach(([k])=>{const el=document.getElementById('dr-'+k);v[k]=el?el.value.trim():''});m.draft=v;const len=Object.values(v).join('').length;
 if(m.assist.kind==='book'&&v.book){const c=campOf(m),r=K.M({title:'Read '+v.book,area:'read',kind:'side',reward:2500,source:'Campaign · Reader',why:'Read anywhere and log sessions as you go.',reading:{book:v.book,by:v.by||'',total:Math.max(0,+v.pages||0),page:0},sessionReward:150,camp:c&&c.id,msk:'finish'});S().missions.push(r)}
 if(len>=D.min&&!['done'].includes(m.status)){proof('inapp:'+m.id,{mid:m.id,type:'inapp',t:T(m.title),detail:'Written in VICE MISSION ('+len+' characters)'});save();K.closeSheet();K.finish(m,'Written in VICE MISSION','verified')}else{save();K.toast(len?'Saved. Add a bit more to complete the mission.':'Nothing to save yet')}}
async function draftAI(m){const sp=K.sample();if(!sp)return;const a=m.assist,c=campOf(m);draftSheet(m,true);
 try{const facts={campaign:c&&c.name,project:c&&c.proj,mission:T(m.title),what_you_wrote:m.draft||{},approved_facts:(S().ai&&S().ai.facts||[]).map(f=>f.t).slice(0,20)};
  const out=await sp.json('Draft text for the player to edit, for the form "'+DRAFT[a.kind].t+'". Use ONLY the facts below; where a fact is missing, write a clearly marked placeholder in [brackets] instead of inventing it. Return JSON with exactly these keys: '+DRAFT[a.kind].f.map(f=>f[0]).join(', ')+'.\n\nFacts: '+JSON.stringify(facts),{modelTier:'quick'});
  if(out&&typeof out==='object'){m.draft=m.draft||{};DRAFT[a.kind].f.forEach(([k,,,mx])=>{if(out[k]&&!m.draft[k])m.draft[k]=String(out[k]).slice(0,mx)});save()}}catch(e){K.toast('Couldn’t draft right now')}draftSheet(m)}
function submitSheet(m){const tv=targetOpp(),c=campOf(m),chk=k=>{const x=S().missions.find(y=>y.camp===(c&&c.id)&&y.sk===k);return x&&x.status==='done'};
 if(!tv){K.sheet('Submission','<div class="box">No target festival with an open deadline. Pick one first; listings come with sources.</div>'+B('See festivals','dopps','film','primary'));return}
 const o=tv.o;K.sheet('Submission checklist','<div class="oc"><div class="ot">'+esc(o.title)+'</div><small class="dl">'+esc(tv.next.label)+': '+fmtD(tv.next.d)+' · '+tv.days+' days · fee '+esc(tv.next.fee)+'</small><small>'+esc(o.fit||'')+'</small><small class="warn">'+esc(o.confidence||'')+'</small></div>'+
  ['logline','screener','stills','lock'].map(k=>'<div class="row"><span class="grow">'+({logline:'Logline + synopsis',screener:'Private screener link',stills:'3 stills + poster frame',lock:'Final cut locked'}[k])+'</span>'+(chk(k)?'<span class="est ver">Ready</span>':'<span class="est">Not yet</span>')+'</div>').join('')+
  '<div class="box"><b>Approval needed</b><br><small>VICE MISSION never submits, pays or sends anything. The button opens the festival’s own page; you review the rules and fee and press submit there.</small></div><a class="primary btnlink" href="'+esc(o.action.u)+'" target="_blank" rel="noopener" data-act="dacted" data-id="'+esc(o.id)+'">I approve · open '+esc(new URL(o.action.u).hostname)+' ↗</a>'+evidenceBox(m)+B('I submitted · self-report with confirmation #','complete',m.id))}
function oppsSheet(goal){const L=rankOpps(goal||null),tg=S().oppTarget||[];
 K.sheet('Opportunities','<p><small>Real listings, researched by hand and checked '+(OPP_CHECKED?fmtD(OPP_CHECKED)+', '+OPP_CHECKED.slice(0,4):'recently')+'. Ranked by fit with your campaigns, how ready you are, and urgency. Expired ones disappear on their own. Always confirm on the source before paying or applying.</small></p>'+(oppErr?'<div class="box">'+esc(oppErr)+'</div>':'')+
  (L.length?L.map(v=>{const o=v.o,on=tg.includes(o.id);return '<div class="oc"><div class="row"><span class="est '+(v.status==='open'?'prog':v.status==='rolling'?'ver':'')+'">'+({open:'Open',rolling:'Rolling · anytime',watch:'Not open yet'}[v.status])+'</span><small class="grow" style="margin:0 0 0 6px">'+esc(o.type)+'</small></div><div class="ot">'+esc(o.title)+'</div>'+
   (v.next?'<small class="dl">'+(v.o.deadlines||[]).filter(d=>d.d>=today()).map(d=>esc(d.label)+': '+fmtD(d.d)+' ('+dBetween(today(),d.d)+' days) · fee '+esc(d.fee)).join('<br>')+'</small>':o.expected?'<small>Expected: '+esc(o.expected)+'</small>':'')+(o.cost?'<small>Cost: '+esc(o.cost)+'</small>':'')+
   '<small><b>Why it matters:</b> '+esc(o.why)+'</small>'+(o.fit?'<small>'+esc(o.fit)+'</small>':'')+(readiness(v)?'<small class="'+(v.met?'':'warn')+'">'+esc(readiness(v))+'</small>':'')+'<small>Source: '+o.sources.map(s=>'<a href="'+esc(s.u)+'" target="_blank" rel="noopener">'+esc(s.n)+'</a>').join(' · ')+'</small><small class="warn">'+esc(o.confidence||'')+'</small>'+
   '<div class="row" style="gap:6px;margin-top:6px">'+(o.type==='festival'&&v.status==='open'?B(on?'★ Target':'☆ Make target','dtarget',o.id,on?'go':'primary'):'')+'<a class="btnlink" href="'+esc(o.action.u)+'" target="_blank" rel="noopener" data-act="dacted" data-id="'+esc(o.id)+'">'+esc(o.action.label)+' ↗</a>'+B('Not for me','dohide',o.id)+'</div></div>'}).join(''):'<div class="box"><small>Nothing open that fits your campaigns right now.</small></div>')+
  ((S().oppHide||[]).length?B('Show hidden ('+S().oppHide.length+')','dounhide'):''),()=>oppsSheet(goal))}

/* ---------- campaigns sheet + goal picker ---------- */
let pickSel=null;
function goalPicker(first){const have=(S().camps||[]).map(c=>c.tpl),dr=S().pickDraft;pickSel=pickSel||(dr?dr.slice():S().redo?[]:have.length?have.slice():[]);
 K.sheet(first?'What are you working toward?':'Your campaigns','<p>Tap one or more. VICE MISSION turns each into a campaign with milestones and picks the next useful action every day. No typing needed.</p><div class="gpick">'+ORDER.map(k=>'<button type="button" class="'+(pickSel.includes(k)?'on':'')+'" data-act="dpick" data-id="'+k+'"><b>'+TPL[k].icon+' '+TPL[k].n+'</b><small>'+esc(TPL[k].blurb)+'</small></button>').join('')+'</div>'+
  pickSel.filter(k=>TPL[k].proj&&!have.includes(k)).map(k=>'<label>'+esc(TPL[k].proj)+'<input data-proj="'+k+'" maxlength="60"></label>').join('')+'<small>The first one you pick becomes your main campaign. You can change this any time.</small>'+B(have.length?'Save':'Start','dgo',null,'primary'))}
function pickGo(){const s=S(),have=(s.camps||[]).map(c=>c.tpl);s.camps=s.camps||[];
 for(const k of pickSel)if(!have.includes(k)){const el=document.querySelector('[data-proj="'+k+'"]');newCamp(k,el?el.value:'')}
 s.camps.forEach(c=>c.on=pickSel.includes(c.tpl));s.camps.sort((a,b)=>pickSel.indexOf(a.tpl)-pickSel.indexOf(b.tpl));s.goalsAsked=1;s.feed=null;pickSel=null;delete s.pickDraft;
 checkAll(true);K.sfx('unlock');save();if(!s.profile&&!s.profileSkip){profileSheet();return}feed();K.closeSheet();K.missions(0);K.toast('Goals set · here’s what fits');finishRedo()}
/* redo the setup questions but keep every mission: they come back once the questions are answered */
function offerIv(){const s=S();if(s.ai&&s.ai.onboarded)return;setTimeout(()=>K.sheet('VICE AI interview','<p>4 quick questions about what you want. Then VICE MISSION builds your first missions around it.</p>'+B('Start the interview','iv',null,'primary')+B('Not now','dnotnow')),400)}
function finishRedo(){const s=S();if(!s)return;if(!s.redo)return offerIv();delete s.redo;s.feed=null;VIS=null;const F=feed();save();rerender();K.toast('Setup done · your missions are back');offerIv();
 [...(F.pins||[]),F.main,...(F.opt||[])].filter(Boolean).slice(0,3).forEach(id=>{const m=SM.byId(id);if(m){delete m.unl;K.queueUnlock(m)}})}
function redoGo(){const s=S();s.redo=1;s.goalsAsked=0;delete s.profile;delete s.profileSkip;s.feed=null;VIS=null;
 s.ai=s.ai||{};s.ai.iv=null;s.ai.onboarded=false;s.ai.facts=[];s.goal='';s.layers={vision:'',anti:'',annual:'',monthly:'',constraints:''};/* fresh start: old goals and remembered facts go; missions, cash and tickets stay */
 pickSel=[];profSel=null;delete s.pickDraft;delete s.profDraft;save();rerender();K.closeSheet();goalPicker(true)}
const CTITLE={business:'From zero to profit',film:'Festival run',reading:'The reading list'};
function campSheet(){const C=camps();K.sheet('Campaigns',C.map((c,i)=>{const A=tplOf(c),ms=A.ms,cur=ms[c.msi];
  return '<div class="box stack"><div class="row"><b class="grow" style="font:22px Speed,Arial Black,sans-serif;text-transform:uppercase">'+esc(CTITLE[c.tpl]||c.name)+'<small style="display:block;font:600 12px -apple-system,sans-serif;text-transform:none;color:#9aa1ab">'+A.icon+' '+esc(c.name)+(c.proj?' · '+esc(c.proj):'')+'</small></b>'+(i===0?'<span class="est prog">Main</span>':'')+'</div>'+
   ms.map((x,j)=>{const d=msDone(c,x.k),on=j===c.msi&&!d;let det='';if(on&&x.count)det=' · '+sessions(c).length+'/'+x.count;else if(on){const L=S().missions.filter(m=>m.camp===c.id&&m.msk===x.k&&!m.plan);det=L.length?' · '+L.filter(m=>m.status==='done').length+'/'+L.length+' steps':''}
    return '<div class="row" style="opacity:'+(d||on?1:.5)+'"><span style="width:18px">'+(d?'✓':on?'▶':'·')+'</span><span class="grow"><small style="color:#9aa1ab;font-weight:800;letter-spacing:1px">CH '+String(j+1).padStart(2,'0')+'</small> '+esc(msT(c,x))+det+'</span>'+(d?'<span class="est ver">Passed</span>':on?'<span class="est prog">Now</span>':'<span class="est">Locked</span>')+'</div>'}).join('')+
   (cur&&!msDone(c,cur.k)?'<small>'+esc(cur.why)+'</small>':'<small>Campaign complete.</small>')+'<small style="color:#9aa1ab">Each chapter unlocks the next. The chapter bonus is the same however its steps were finished.</small>'+(i>0?B('Make main','dmain',c.id):'')+'</div>'}).join('')+
  ((S().badges||[]).length?'<h3>Badges</h3><div class="box"><small>'+S().badges.map(b=>'🏅 '+esc(b.c)+' · '+esc(b.t)).join('<br>')+'</small><small>Cosmetic only.</small></div>':'')+B('Change goals','dgoals',null,'primary')+B('Opportunities','dopps')+B('Your impact','dimpact')+B('VICE AI coach','aihub'),campSheet)}

/* Profile view: one line per campaign, only the chapter you're on. Locked chapters stay hidden until they're next. */
function campHtml(){const C=camps();if(!C.length)return '<p class="lead">No campaigns yet.</p>'+B('Choose goals','dgoals',null,'primary');
 return '<div class="vl">'+C.map((c,i)=>{const A=tplOf(c),ms=A.ms,n=ms.filter(x=>msDone(c,x.k)).length,cur=ms[c.msi],dn=cur&&msDone(c,cur.k);
  let det='';if(cur&&!dn&&cur.count)det=' · '+sessions(c).length+'/'+cur.count;else if(cur&&!dn){const L=S().missions.filter(m=>m.camp===c.id&&m.msk===cur.k&&!m.plan);det=L.length?' · '+L.filter(m=>m.status==='done').length+'/'+L.length:''}
  return '<div class="cpr"><div class="row"><b class="grow">'+A.icon+' '+esc(c.name)+(c.proj?' <small>· '+esc(c.proj)+'</small>':'')+'</b>'+(i===0?'<span class="est prog">Main</span>':B('Make main','dmain',c.id,'mp-more'))+'</div>'+
   '<small>'+(cur&&!dn?'Ch '+(c.msi+1)+' of '+ms.length+': '+esc(msT(c,cur))+det:'Campaign complete')+'</small><div class="xb"><i style="width:'+Math.round(n/ms.length*100)+'%;transition:none"></i></div></div>'}).join('')+'</div>'+B('Change goals','dgoals',null,'mp-more')}
/* ---------- privacy, impact, partners ---------- */
function privacy(){const s=S();s.priv=s.priv||{loc:true,mail:false};const pr=s.priv,P=s.proofs||[],lv=SM.live&&SM.live();
 const st=pr.loc===false?['Off','Location is off. Destination missions wait for you to close them.']:pr.locPause>now()?['Paused','Paused until '+hm(pr.locPause)+'.']:lv&&lv.denied?['Blocked','Your browser blocked location. Allow it in browser or phone settings to use it.']:lv&&lv.on?['Live',(lv.hi?'High accuracy':'Battery saver (nothing nearby)')+(LOC.last?' · last reading '+hm(LOC.last.t):'')+(LOC.state==='weak'?' · weak signal, arrivals wait for a better fix':'')]:['Idle','Not running right now (VICE MISSION is closed or no fix yet).'];
 K.sheet('Privacy & location','<div class="box stack"><div class="row"><b class="grow">Location tracking</b><span class="est '+(st[0]==='Live'?'ver':st[0]==='Off'||st[0]==='Blocked'?'skip':'pend')+'">'+st[0]+'</span></div><small>'+esc(st[1])+'</small>'+
   '<div class="row wrap" style="gap:6px">'+(pr.loc===false?B('Turn location on','dlocon',null,'primary grow'):(pr.locPause>now()?B('Resume','dresume',null,'primary grow'):B('Pause 1 hour','dpause',null,'grow'))+B('Turn off','dlocoff',null,'grow'))+'</div>'+
   '<small><b>Background:</b> needs the VICE MISSION phone app with “Always” permission (not built yet). In this browser, location only runs while VICE MISSION is open.</small>'+
   '<small><b>What leaves this phone:</b> '+(API?'only a ~2 km area and your feed settings go to the VICE MISSION server.':'nothing; this build has no server.')+' Exact positions and movement history are never sent or kept. For each mission VICE MISSION keeps only the distance at arrival.</small></div>'+
  '<div class="box stack"><label class="check"><input type="checkbox" data-act="dnotif" '+(pr.notif?'checked':'')+'> Arrival alerts as phone notifications</label><small>In-app alerts always work. Phone notifications only fire while VICE MISSION is open in the background tab.</small></div>'+
  '<div class="box stack"><label class="check"><input type="checkbox" data-act="dmailon" '+(pr.mail?'checked':'')+'> Confirmation emails can complete missions</label><small>Off by default. When on, VICE MISSION runs one read-only Gmail search per open mission per day (claude.ai with Gmail connected only) and finishes the mission if a matching confirmation arrives. Stored: the email subject. Revoke Gmail fully in claude.ai Settings → Connectors.</small></div>'+
  '<div class="row wrap" style="gap:6px;margin:8px 0">'+(s.cal?B('Remove imported calendar','dcaloff',null,'grow'):'')+(s.car&&s.car.x!=null?B('Forget car location','dcaroff',null,'grow'):'')+(API&&s.api?B('Delete my server data','ddelacct',null,'grow'):'')+'</div>'+
  '<h3>Location records ('+P.length+')</h3><div class="box">'+(P.length?P.slice(0,40).map(p=>'<div class="evl"><div class="row"><span class="grow"><b>'+esc(p.t||'')+'</b><br>'+esc(lbl(p))+' · '+new Date(p.at).toLocaleDateString()+'</span>'+B('Delete','devdel',p.k)+'</div></div>').join(''):'<small>Nothing stored.</small>')+'</div>'+
  '<small>Deleting a record never takes back a reward. Missing a mission never costs you anything.</small>'+B('Delete all location records','dlocdel'),privacy)}
function impact(){const s=S(),met=s.met||{},L=s.ledger||[],ver=L.filter(e=>e.key&&e.key.startsWith('ms:')).length,verM=s.missions.filter(m=>m.status==='done'&&m.proof==='verified').length,auto=(met.autoDone||0),acted=Object.keys(met.acted||{}).length,days=Object.keys(met.opens||{}).length;
 K.sheet('Your impact','<p>Measured on this device only. VICE MISSION doesn’t track screen time or push you to keep a streak.</p><div class="kpi"><div><b>'+acted+'</b><small>Opportunities acted on</small></div><div><b>'+ver+'</b><small>Milestones passed</small></div><div><b>'+verM+'</b><small>Verified missions</small></div><div><b>'+(met.focusMin||0)+'</b><small>Focus minutes</small></div><div><b>'+auto+'</b><small>Planned-for-you missions done</small></div><div><b>'+days+'</b><small>Days you chose to open it</small></div></div>'+
  '<div class="box"><b>~'+(auto*3+acted*20)+' min</b> of planning saved <small>(estimate: 3 min per mission you didn’t have to plan, 20 min per opportunity you didn’t have to research. VICE MISSION’s assumption, not a measurement.)</small></div>')}
const PARTNERS=[]; /* schema for later: {id, name, offer, cost_xp, terms_url, funded:true}. Empty until real partners and funding exist. */
function partnerHtml(){return '<h3>Partner rewards</h3><div class="box"><small>'+(PARTNERS.length?'':'No partners yet. Virtual cash and XP can’t be redeemed for money, discounts or products, and VICE MISSION won’t promise that until real partners and funding exist.')+'</small></div>'}

/* ---------- hooks ---------- */
function onFinish(m){const s=S();s.met=s.met||{};const F=s.feed;if(F&&F.d===today()&&[F.main,...F.opt].includes(m.id))s.met.autoDone=(s.met.autoDone||0)+1;
 if(m.camp&&checkAll(false)){}s.feed&&(s.feed.info=null);save();setTimeout(dailyClear,2600)}
/* clearing the day's 3 opens a bonus chest: the amount varies (500-1500) so it stays a small surprise */
function dailyClear(){const s=S(),t=today(),F=feed();if((F.done||[]).length<3)return;let h=0;for(const ch of t+(s.ledger.length))h=(h*31+ch.charCodeAt(0))>>>0;const amt=500+(h%11)*100;
 if(!K.award('clear:'+t,'Daily 3 cleared · bonus chest',amt,'Bonus','self'))return;save();K.drawCash(true);K.sfx('unlock');K.toast('Daily 3 cleared · bonus chest +'+amt.toLocaleString()+' XP'+'. More missions keep coming if you want them.');rerender()}
/* coming back after a break: no catching up, just today's 3 */
function welcomeBack(){const s=S();const pos=s.ledger.filter(e=>e.amt>0).map(e=>e.at);if(!pos.length)return;const last=K.ymd(new Date(Math.max(...pos)));if(K.dBetween(last,today())>=3&&s.met.wb!==today()){s.met.wb=today();setTimeout(()=>K.toast('Welcome back. No catching up needed: here are today’s 3.'),3500)}}
function focusDone(m,f){const s=S(),min=Math.round((f.end-f.start)/60000);s.met=s.met||{};s.met.focusMin=(s.met.focusMin||0)+min;
 K.award('focus:'+m.id+':'+today(),'Focus · '+min+' min on '+T(m.title),Math.round(min*8/10)*10,'Focus timer','self');K.celebrate('Focus · '+min+' min',Math.round(min*8/10)*10,'On: '+T(m.title)+'. Mark the step done from its briefing when it’s finished.','Session complete','self');save()}
function tick(){const s=S();if(!s||!s.dirOn)return;calEvidence();dwellCheck();unresolvedSweep();mailSweep();if(checkAll(false))save()}
function rerender(){try{if(K.sheetIs('Missions'))K.missions(0)}catch(e){}K.render()}
/* ---------- inbox: missions the player asked for in chat (added once, by id) ---------- */
function loadInbox(){return fetch('inbox.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(!d)return;const n=mergeInbox(d.items||[])+mergeTix(d.tickets||[]);if(d.redoSetup){const s=S();s.inboxGot=s.inboxGot||[];if(!s.inboxGot.includes(d.redoSetup)){s.inboxGot.push(d.redoSetup);const go=()=>{if(document.querySelector('dialog').open||K.cineOn())return setTimeout(go,2000);redoGo()};setTimeout(go,1200);return}}if(n){save();rerender()}}).catch(()=>{})}
function mergeInbox(items){const s=S();if(!s)return 0;s.inboxGot=s.inboxGot||[];let n=0;
 for(const it of items.slice().reverse()){if(!it||!it.id||s.inboxGot.includes(it.id)||SM.byId(it.id))continue;s.inboxGot.push(it.id);
  if(it.place){s.custom=s.custom||{};s.custom[it.place.key]={n:it.place.n,s:it.place.s,x:it.place.x,y:it.place.y}}
  const m=K.M({id:it.id,title:it.title,area:K.AREAS[it.area]?it.area:'life',status:'open',kind:it.kind||'main',origin:'user',verify:it.verify||'manual',reward:it.reward||500,loc:it.place?'place':'any',pl:it.place?it.place.key:null,why:it.why||'',src:it.source||'',source:'You',activateOn:it.activateOn||'',due:it.due||it.pinDay||'',pinDay:it.pinDay,assist:it.assist,evk:it.evk,mail:it.mail,dwell:it.dwell});
  s.missions.unshift(m);n++}
 if(n){K.toast(n+' mission'+(n>1?'s':'')+' you asked for '+(n>1?'were':'was')+' added');s.feed&&(s.feed.info=null)}return n}
/* tickets you already bought: set once (by id), then editable from the event card */
let tixTry=0;
function mergeTix(list){const s=S();if(!s||!K.addTicket)return 0;s.inboxGot=s.inboxGot||[];let n=0,miss=0;
 for(const t of list){if(!t||!t.id||s.inboxGot.includes(t.id))continue;if(K.addTicket(t.ev,t)){s.inboxGot.push(t.id);n++}else miss++}
 if(miss&&tixTry++<20)setTimeout(()=>{if(mergeTix(list)){save();rerender()}},1500);/* the event list may still be loading */
 if(n)K.toast(n+' movie ticket'+(n>1?'s':'')+' added to your days');return n}
let initOnce=false;
function init(){const s=S();if(!s)return;const first=!initOnce;initOnce=true;VIS=null;
 if(!s.dirOn){s.missions=s.missions.filter(m=>!(m.daily&&m.status!=='done'&&m.gk!=='cardio'));s.dirOn=1}
 s.priv=s.priv||{loc:true,mail:false};s.met=s.met||{};s.met.opens=s.met.opens||{};s.met.opens[today()]=(s.met.opens[today()]||0)+1;
 if(!s.camps&&s.missions.length)adopt();checkAll(true);if(first)welcomeBack();if(first)loadOpps();loadInbox();save();if(first&&API){apiSync();setInterval(flushEvents,60000);window.addEventListener('online',()=>{apiSync()});setInterval(()=>{if(API_ERR)apiSync()},15*60000)}
 if(!s.goalsAsked){const ask=()=>{if(S().goalsAsked)return;if(document.querySelector('dialog').open||K.cineOn())return setTimeout(ask,3000);goalPicker(!(S().camps&&S().camps.length))};setTimeout(ask,1800)}}
window.DIRACT={
 dgoals:()=>goalPicker(!(S().camps||[]).length),dpick:id=>{pickSel=pickSel||[];const i=pickSel.indexOf(id);i<0?pickSel.push(id):pickSel.splice(i,1);S().pickDraft=pickSel.slice();save();goalPicker(!(S().camps||[]).length)},dgo:()=>{if(!pickSel||!pickSel.length)return K.toast('Pick at least one');pickGo()},
 dcamps:campSheet,dmain:id=>{const C=S().camps,c=C.find(x=>x.id===id);C.splice(C.indexOf(c),1);C.unshift(c);S().feed=null;save();campSheet()},
 dregen:()=>regen(),daccept:id=>{const m=SM.byId(id);if(!m)return;m.acc=1;if(m.opp){track('accept',m.opp);if(SM.place(m))track('navigate_start',m.opp);flushEvents()}SM.accept(id);K.sfx('accept');K.toast('Accepted'+(SM.place(m)?' · waypoint set':''));rerender()},
 dskip:id=>{const F=feed();F.skip.push(id);F.pins=(F.pins||[]).filter(x=>x!==id);if(F.main===id)F.main=null;F.opt=F.opt.filter(x=>x!==id);feed();save();K.toast('Skipped for today. No penalty.');rerender()},
 dsnooze:id=>{const m=SM.byId(id);m.snooze=now()+3*36e5;const F=feed();if(F.main===id)F.main=null;F.opt=F.opt.filter(x=>x!==id);feed();save();K.toast('Back in 3 hours. No penalty.');rerender()},
 dfocus:id=>{const m=SM.byId(id);m.acc=1;K.focusStart(m,m.assist.min,true)},dbd:id=>bdSheet(SM.byId(id)),ddraft:id=>draftSheet(SM.byId(id)),ddraftsave:id=>draftSave(SM.byId(id)),ddraftai:id=>draftAI(SM.byId(id)),
 dsubmit:id=>submitSheet(SM.byId(id)),dlink:id=>{const m=SM.byId(id);if(m&&m.assist&&m.assist.u)window.open(m.assist.u,'_blank','noopener')},
 ddir:id=>{const p=SM.place(SM.byId(id));if(p)window.open('https://maps.apple.com/?daddr='+p.y+','+p.x+'&dirflg=w','_blank','noopener')},
 dopps:g=>oppsSheet(g||null),dopp:id=>{oppsSheet(null);},dtarget:id=>{const s=S();s.oppTarget=s.oppTarget||[];const i=s.oppTarget.indexOf(id);i<0?s.oppTarget.unshift(id):s.oppTarget.splice(i,1);s.met.acted=s.met.acted||{};s.met.acted[id]=s.met.acted[id]||now();
  const st=s.missions.find(m=>m.sk==='shortlist'&&OK.includes(SM.stat(m)));if(i<0&&st){proof('inapp:'+st.id,{mid:st.id,type:'inapp',t:T(st.title),detail:'Target chosen in VICE MISSION: '+(OPP.find(o=>o.id===id)||{}).org});K.closeSheet();K.finish(st,'Target festival chosen','verified')}
  for(const m of s.missions)if(m.camp&&['submit','notify'].includes(m.sk)&&m.status!=='done'){const c=campOf(m),stp=tplOf(c).ms.find(x=>x.k===m.msk).steps.find(x=>x.k===m.sk);m.title=fill(stp.t,c);m.why=fill(stp.why,c);if(stp.on)m.activateOn=fill(stp.on,c)}save();if(!(i<0&&st))oppsSheet(null)},
 dfb:v=>{const i=v.lastIndexOf(':'),id=v.slice(0,i),y=v.slice(i+1),m=SM.byId(id);if(!m||m.fb)return;m.fb=y;const s=S();s.met.fb=s.met.fb||[];s.met.fb.push({opp:m.opp||null,useful:y==='y',at:today()});if(s.met.fb.length>100)s.met.fb.shift();track('feedback',m.opp||null,{useful:y==='y'});flushEvents();save();rerender()},
 dacted:id=>{const s=S();s.met.acted=s.met.acted||{};s.met.acted[id]=s.met.acted[id]||now();save()},
 dohide:id=>{const s=S();s.oppHide=s.oppHide||[];s.oppHide.push(id);save();oppsSheet(null)},dounhide:()=>{S().oppHide=[];save();oppsSheet(null)},
 darrive:async(id,b)=>{const m=SM.byId(id);b.disabled=true;const f=await K.gpsFix();b.disabled=false;if(f.err){K.sfx('deny');K.toast(f.err+' You can close the mission yourself: same reward.');return}const r=arrival(m,Object.assign({t:now()},f),'GPS');K.sfx(r.ok?'accept':'deny');K.toast(r.msg);if(!r.done)K.detail(id)},
 dclose:id=>{const m=SM.byId(id);if(!m||!OK.includes(SM.stat(m)))return;K.finish(m,'Closed by you · outcome not confirmed','closed');if(m.opp){track('closed',m.opp);flushEvents()}},
 dlocyes:()=>{const s=S();s.priv.locAsked=1;s.priv.loc=true;track('loc_optin');save();K.closeSheet();K.startLive()},dlocno:()=>{const s=S();s.priv.locAsked=1;s.priv.loc=false;track('loc_optout');save();K.closeSheet();K.toast('Location off. Turn it on any time in Settings → Privacy & location.')},
 dpause:()=>{const s=S();s.priv.locPause=now()+36e5;K.stopLive();save();K.render();privacy()},dresume:()=>{const s=S();delete s.priv.locPause;save();K.startLive();K.render();privacy()},
 dlocoff:()=>{const s=S();s.priv.loc=false;delete s.priv.locPause;K.stopLive();s.missions.forEach(m=>{delete m.arr;delete m.arrSim});track('loc_optout');save();K.render();privacy();K.toast('Location off. To revoke the browser permission too, change it in your browser or phone settings.')},
 dlocon:()=>{const s=S();s.priv.loc=true;s.priv.locAsked=1;delete s.priv.locPause;track('loc_optin');save();K.startLive();K.render();privacy()},
 dnotif:async()=>{const s=S();if(s.priv.notif){s.priv.notif=false;track('notif_optout');save();return privacy()}if(!window.Notification){K.toast('This browser has no system notifications. In-app alerts still work.');return}let p=Notification.permission;if(p==='default')p=await Notification.requestPermission();s.priv.notif=p==='granted';track(s.priv.notif?'notif_optin':'notif_optout');save();privacy();if(p==='denied')K.toast('Notifications are blocked in your browser settings.')},
 dmailon:()=>{const s=S();s.priv.mail=!s.priv.mail;save();privacy();if(s.priv.mail)mailSweep()},
 ddelacct:async()=>{const s=S();if(!API||!s.api)return;try{await api('/api/me',{method:'DELETE'});s.api=null;s.apiQ=[];save();K.toast('Your VICE MISSION server data was deleted.')}catch(e){K.toast('Couldn’t reach the server. Try again later.')}privacy()},
 devdel:k=>{const s=S();s.proofs=(s.proofs||[]).filter(x=>x.k!==k);save();privacy()},dlocdel:()=>{const s=S();s.proofs=(s.proofs||[]).filter(x=>!/^gps/.test(x.type||''));s.missions.forEach(m=>{delete m.arr;delete m.arrSim});save();privacy();K.toast('Location records deleted')},
 dcaloff:()=>{const s=S();s.cal=null;s.missions.forEach(m=>delete m.calEv);save();privacy();K.toast('Calendar removed')},dcaroff:()=>{const s=S();s.car.x=s.car.y=null;save();privacy()},
 dprofile:()=>{profSel=null;profileSheet()},dpq:kv=>{const [k,v]=kv.split(':'),q=PQ.find(x=>x[0]===k);if(k==='student')profSel.student=profSel.student===(v==='yes')?null:v==='yes';else if(q[3]){const a=profSel[k]=profSel[k]||[];const i=a.indexOf(v);i<0?a.push(v):a.splice(i,1)}else profSel[k]=v;S().profDraft=JSON.parse(JSON.stringify(profSel));save();profileSheet()},
 dprofgo:profileGo,dprofskip:()=>{S().profileSkip=today();profSel=null;delete S().profDraft;S().feed=null;save();K.closeSheet();K.missions(0);finishRedo()},
 dredo:()=>K.sheet('Redo the setup questions?','<p>You’ll answer the goal and preference questions again, and the VICE AI interview is cleared so you can retake it. <b>Your missions, cash, tickets and history stay.</b> They’re hidden while you answer, then unlock again.</p>'+B('Redo setup','dredook',null,'primary')+B('Cancel','settings')),dredook:redoGo,dresume:()=>{if(!S().goalsAsked)goalPicker(true);else{profSel=null;profileSheet()}},dnotnow:()=>K.closeSheet(),
 doppgo:id=>{const s=S(),m=SM.byId(id);if(!m)return;s.oppSeen=s.oppSeen||{};const z=s.oppSeen[m.opp]=s.oppSeen[m.opp]||{first:today(),n:1};z.acted=z.acted||now();track('open_source',m.opp);flushEvents();s.met.acted=s.met.acted||{};s.met.acted[m.opp]=s.met.acted[m.opp]||now();m.opened=m.opened||now();save()},
 dnotme:id=>{const s=S(),m=SM.byId(id);if(!m)return;s.oppHide=s.oppHide||[];if(!s.oppHide.includes(m.opp))s.oppHide.push(m.opp);m.status='dismissed';m.closed='not-for-me';m.closedAt=now();track('dismiss',m.opp);flushEvents();const F=feed();if(F.main===id)F.main=null;F.opt=F.opt.filter(x=>x!==id);feed();save();K.toast('Got it. You won’t see that again.');rerender()},
 dprivacy:privacy,dimpact:impact,dnewplayer:()=>K.sheet('Start as a new player?','<p>This replaces this browser’s progress with an empty profile, then asks for your goals. Your current progress is erased. Use it to see what a new user gets.</p>'+B('Start fresh','dnewok',null,'primary')+B('Cancel','settings')),
 dnewok:()=>{const d=K.seed();d.missions=[];d.goal='';d.course='';d.layers={vision:'',anti:'',annual:'',monthly:'',constraints:''};d.dirOn=1;d.camps=[];d.fresh=1;d.priv={loc:true,mail:false};d.met={opens:{[today()]:1}};K.setS(d);pickSel=null;K.closeSheet();goalPicker(true)}};
SM.on('finish',onFinish);
window.DIR={isWorld,newCamp,campHtml,laneName,visible,dwellCheck,locIntro,LOC,watched,track,flushEvents,apiSync,get API_FEED(){return API_FEED},ranked,profile,oppList,profileSheet,init,tick,feedBox,evState,chip,assistBtn,evidenceBox,arrival,focusDone,partnerHtml,feed,rankOpps,oppsSheet,privacy,impact,campSheet,goalPicker,camps,TPL,get OPP(){return OPP}};
if(S())init();else SM.on('ready',init);
})();
