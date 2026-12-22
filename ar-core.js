/* SANMODE Reality layer — CORE ENGINE
   Device-independent. Talks to the game only through window.SM (the bridge in index.html).
   Produces a HUD packet: a small JSON object that any adapter (phone, glasses, simulator) can render.
   Nothing here touches the DOM. */
(function(){
'use strict';
const R2D=180/Math.PI,D2R=Math.PI/180;
const toENU=(o,p)=>[(p.x-o.x)*111320*Math.cos(o.y*D2R),(p.y-o.y)*110540];
const fromENU=(o,e,n)=>({x:o.x+e/(111320*Math.cos(o.y*D2R)),y:o.y+n/110540});
const dist=(a,b)=>{const [e,n]=toENU(a,b);return Math.hypot(e,n)};
const bearing=(a,b)=>{const [e,n]=toENU(a,b);return (Math.atan2(e,n)*R2D+360)%360};
const angDiff=(a,b)=>((b-a+540)%360)-180;

/* ---------- pedestrian network (walk.json: Sunny Isles demo area, from Overture roads + footways) ---------- */
const NET={ready:false,loading:null,P:[],adj:[],grid:new Map(),bbox:null};
function loadNet(){if(NET.loading)return NET.loading;NET.loading=fetch('walk.json').then(r=>r.json()).then(d=>{
  NET.P=d.p.map(([x,y])=>({x:d.x0+x/1e5,y:d.y0+y/1e5}));NET.adj=NET.P.map(()=>[]);
  for(const l of d.l)for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],w=dist(NET.P[a],NET.P[b]);NET.adj[a].push([b,w]);NET.adj[b].push([a,w])}
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;NET.P.forEach((p,i)=>{x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);const k=Math.floor(p.x/.002)+':'+Math.floor(p.y/.002);(NET.grid.get(k)||NET.grid.set(k,[]).get(k)).push(i)});
  NET.bbox=[x0,y0,x1,y1];NET.ready=true}).catch(()=>{NET.ready=false});return NET.loading}
const inNet=p=>NET.ready&&p.x>NET.bbox[0]-.002&&p.x<NET.bbox[2]+.002&&p.y>NET.bbox[1]-.002&&p.y<NET.bbox[3]+.002;
function nearest(p){let best=-1,bd=1e9;const gx=Math.floor(p.x/.002),gy=Math.floor(p.y/.002);
  for(let r=0;r<4&&best<0;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const L=NET.grid.get((gx+i)+':'+(gy+j));if(L)for(const k of L){const d=dist(p,NET.P[k]);if(d<bd){bd=d;best=k}}}return [best,bd]}
/* A* over the walk graph. Small heap for speed. */
function astar(s,t){const n=NET.P.length,g=new Float64Array(n).fill(Infinity),from=new Int32Array(n).fill(-1),T=NET.P[t],h=i=>dist(NET.P[i],T);
  const heap=[[h(s),s]];g[s]=0;const push=x=>{heap.push(x);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top};
  let it=0;while(heap.length&&it++<60000){const [,u]=pop();if(u===t)break;for(const [v,w] of NET.adj[u]){const ng=g[u]+w;if(ng<g[v]){g[v]=ng;from[v]=u;push([ng+h(v),v])}}}
  if(!isFinite(g[t]))return null;const path=[];for(let u=t;u>=0;u=from[u])path.push(NET.P[u]);return path.reverse()}
/* Route from a position to a destination: walk network inside the demo area, straight line elsewhere (flagged). */
function route(from,to){if(dist(from,to)<60)return {pts:[from,to],walk:false,close:true};if(inNet(from)&&inNet(to)){const [a,da]=nearest(from),[b,db]=nearest(to);if(a>=0&&b>=0&&da<250&&db<250){const p=astar(a,b);if(p){/* drop end nodes that would make you walk back past yourself */
    while(p.length>2&&Math.abs(angDiff(bearing(from,p[0]),bearing(p[0],p[1])))>110)p.shift();
    while(p.length>2&&Math.abs(angDiff(bearing(p[p.length-2],p[p.length-1]),bearing(p[p.length-1],to)))>110)p.pop();
    const pts=[from,...p,to];if(routeLen(pts)<dist(from,to)*3+150)return {pts,walk:true}}}}
  return {pts:[from,to],walk:false}}
const routeLen=pts=>{let s=0;for(let i=1;i<pts.length;i++)s+=dist(pts[i-1],pts[i]);return s};
/* Distance along the route from the point on it closest to `p`, plus the next turn. */
function progress(rt,p){const pts=rt.pts;let bi=0,bd=1e9,bt=0;
  for(let i=1;i<pts.length;i++){const a=toENU(p,pts[i-1]),b=toENU(p,pts[i]),dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/L)),d=Math.hypot(a[0]+dx*t,a[1]+dy*t);if(d<bd){bd=d;bi=i;bt=t}}
  const proj=(()=>{const a=pts[bi-1]||pts[0],b=pts[bi]||pts[0];return {x:a.x+(b.x-a.x)*bt,y:a.y+(b.y-a.y)*bt}})();
  let left=dist(proj,pts[bi]||proj);for(let i=bi+1;i<pts.length;i++)left+=dist(pts[i-1],pts[i]);
  /* next turn: first vertex ahead where heading changes by > 35 degrees */
  let turn=null,acc=dist(proj,pts[bi]||proj);for(let i=bi;i<pts.length-1;i++){const h1=bearing(pts[i-1]||proj,pts[i]),h2=bearing(pts[i],pts[i+1]),d=angDiff(h1,h2);if(Math.abs(d)>35&&acc>3){turn={dir:d<0?'left':'right',in_m:Math.round(acc),deg:Math.round(d)};break}acc+=dist(pts[i],pts[i+1])}
  const ahead=[proj];let a2=0;for(let i=bi;i<pts.length&&a2<400;i++){a2+=dist(ahead[ahead.length-1],pts[i]);ahead.push(pts[i])}
  return {off:bd,left,turn,ahead,next:pts[Math.min(bi,pts.length-1)]}}

/* ---------- mission targeting ---------- */
function targets(){const S=SM.S;return S.missions.filter(m=>['open','active'].includes(SM.stat(m))&&SM.place(m)&&!(m.ev&&SM.stat(m)==='upcoming'))}
function pickTarget(prefer){const L=targets();if(prefer){const m=L.find(x=>x.id===prefer);if(m)return m}
  const w=SM.way&&SM.way();return L.find(x=>x.id===w)||L.find(x=>SM.stat(x)==='active')||L.sort((a,b)=>SM.km(SM.ME(),SM.place(a))-SM.km(SM.ME(),SM.place(b)))[0]||null}

/* ---------- arrival: radius + accuracy + dwell; uses the game's own verification rules ---------- */
const ARRIVE_R=40;               /* metres: "you're there" for the HUD */
const DWELL_MS=4000;             /* must stay inside for this long, to ride out GPS jitter */
function arrivalState(d,acc,lost,st){if(lost)return 'no-signal';const need=Math.max(ARRIVE_R,Math.min(acc,60));
  if(d>Math.max(250,need*3))return 'far';if(d>need)return 'near';if(acc>60)return 'weak';if(!st.inSince)st.inSince=Date.now();return Date.now()-st.inSince>=DWELL_MS?'arrived':'verifying'}

/* ---------- the engine ---------- */
const E={target:null,rt:null,rtAt:0,rtFrom:null,st:{},packet:null,notices:[],arrivedFor:null,lastResult:null};
function setTarget(id){const m=pickTarget(id);E.target=m?m.id:null;E.rt=null;E.st={};E.arrivedFor=null;E.lastResult=null;return m}
/* fix: {x,y,acc,sim,lost,t}; head: degrees (0 = north) */
function step(fix,head){const m=E.target&&SM.byId(E.target);const S=SM.S;
  if(m&&!['open','active'].includes(SM.stat(m))){E.target=null}
  const T=E.target?SM.place(SM.byId(E.target)):null;let nav=null;
  if(T&&fix){const now=Date.now();
    if(!E.rt||(now-E.rtAt>15000&&!fix.lost)||(E.rtFrom&&dist(E.rtFrom,fix)>30&&progress(E.rt,fix).off>25)){E.rt=route(fix,T);E.rtAt=now;E.rtFrom={x:fix.x,y:fix.y}}
    const pr=progress(E.rt,fix),d=dist(fix,T),b=bearing(fix,T),guide=pr.ahead[Math.min(2,pr.ahead.length-1)]||T,gb=bearing(fix,guide);
    const arr=arrivalState(d,fix.acc||0,fix.lost,E.st);if(arr!=='verifying'&&arr!=='arrived')E.st.inSince=0;
    nav={dist_m:Math.round(d),walk_m:Math.round(pr.left),bearing:Math.round(b),rel:Math.round(angDiff(head||0,b)),guide_rel:Math.round(angDiff(head||0,gb)),turn:pr.turn,off_route_m:Math.round(pr.off),route_kind:E.rt.walk?'walk':E.rt.close?'close':'direct',ahead:pr.ahead.map(p=>[+p.y.toFixed(6),+p.x.toFixed(6)]),arrival:arr,eta_min:Math.max(1,Math.round(pr.left/80))};
    if(arr==='arrived'&&(E.arrivedFor!==E.target||(E.lastResult&&E.lastResult.pending&&now-(E.lastAt||0)>60000))){const first=E.arrivedFor!==E.target;E.arrivedFor=E.target;E.lastAt=now;E.lastResult=SM.arrive(E.target,fix);/* arrival is evidence of presence; the game re-checks dwell time each minute */
      if(first||E.lastResult.done)E.notices.push({k:E.lastResult.done?'pass':E.lastResult.ok?'arrived':'arrived-sim',title:SM.T(m.title),msg:E.lastResult.msg,at:now})}}
  const A=m?SM.AREAS[m.area]||SM.AREAS.life:null;
  E.packet={v:1,t:Date.now(),
    mission:m?{id:m.id,title:SM.T(m.title),area:A.n,color:A.c,tier:SM.tierOf(m),reward:m.plan?m.checkinReward:m.reward,place:T&&T.n}:null,
    target:T?{lat:+T.y.toFixed(6),lon:+T.x.toFixed(6)}:null,nav,
    gps:fix?{acc_m:Math.round(fix.acc||0),lost:!!fix.lost,sim:!!fix.sim}:null,heading:Math.round(head||0),
    player:{cash:SM.balance(),xp:SM.xp(),rank:SM.rankOf(SM.xp()).n},
    notice:E.notices.length?E.notices[E.notices.length-1]:null};
  E.notices=E.notices.filter(n=>Date.now()-n.at<6000);return E.packet}
function notify(n){E.notices.push(Object.assign({at:Date.now()},n))}
SM.on('drop',m=>notify({k:'new',title:SM.T(m.title),msg:'New mission · +'+SM.money(m.reward)}));
SM.on('pass',p=>notify({k:'pass',title:p.name,msg:'+'+SM.money(p.amt)+(p.proof==='verified'?' · verified':'')}));

window.ARCORE={loadNet,route,step,setTarget,targets,notify,get state(){return E},util:{toENU,fromENU,dist,bearing,angDiff},ARRIVE_R};
})();
