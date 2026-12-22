/* SANMODE Reality layer — SIMULATOR + PHONE RUNTIME
   Lets you play the glasses experience on a phone: walk (simulated or real GPS), look around,
   switch devices and HUD modes, add GPS error or signal loss, and watch the packet the glasses would get. */
(function(){
'use strict';
const D2R=Math.PI/180,$=s=>document.querySelector(s);
const css=`
#ar{position:fixed;inset:0;z-index:120;display:none;touch-action:none;user-select:none;-webkit-user-select:none;font-family:Inter,system-ui,sans-serif;color:#fff}
#ar.on{display:block}#ar video,#ar canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#ar video{display:none}#ar.cam video{display:block}#ar.cam .arbg{display:none}
#ar .arbg{position:absolute;inset:0;pointer-events:none;background:linear-gradient(#0000 55%,#0003)}
#ar.min .arbg{background:linear-gradient(#0000,#0002)}
#ar .artop{position:absolute;left:10px;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:6px;align-items:center;z-index:2}
#ar .artop .sp{flex:1}
#ar button{font:700 13px/1 Inter,system-ui,sans-serif;color:#fff;background:#14161cd0;border:1px solid #ffffff26;border-radius:12px;min-height:36px;padding:0 11px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#ar button.on{background:#ffdb50;color:#17191f;border-color:#ffdb50}
#ar .tag{flex:none;font:800 9px/1 Inter,sans-serif;letter-spacing:1px;text-transform:uppercase;padding:5px 7px;border-radius:7px;background:#14161cd0;border:1px solid #ffffff26}
#ar .tag.impl{color:#9ef0b8}#ar .tag.sim{color:#7fe7ff}#ar .tag.tpl{color:#ffdb50}
#ar .dock{position:absolute;left:8px;right:8px;bottom:max(8px,env(safe-area-inset-bottom));z-index:2;background:#101217e6;border:1px solid #ffffff1f;border-radius:18px;padding:8px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
#ar .dock.col .more{display:none}#ar .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}#ar .row+.row{margin-top:7px}
#ar .pad{display:grid;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(2,40px);gap:4px}
#ar .pad button{padding:0;min-height:0;font-size:18px}#ar .pad .w{grid-column:2}#ar .pad .l{grid-column:1;grid-row:2}#ar .pad .s{grid-column:2;grid-row:2}#ar .pad .r{grid-column:3;grid-row:2}
#ar label{font:700 12px Inter,sans-serif;display:flex;gap:6px;align-items:center;color:#d7dbe2}#ar input[type=range]{width:110px}
#ar select{font:700 13px/1.2 Inter,sans-serif;background:#14161cd0;color:#fff;border:1px solid #ffffff2a;border-radius:12px;height:36px;padding:0 8px;max-width:44vw;min-width:0;-webkit-appearance:none;appearance:none;text-overflow:ellipsis}
#ar .artop select{flex:0 1 auto}#ar .dock select{flex:1;width:0;max-width:none}#ar .dock .row .row{flex-wrap:nowrap}#ar .pad{align-self:center}#ar button{white-space:nowrap}
#ar pre{margin:6px 0 0;max-height:26vh;overflow:auto;background:#000a;border-radius:10px;padding:8px;font:11px/1.35 ui-monospace,Menlo,monospace;color:#c3f56f;white-space:pre-wrap}
#ar .info{font:12px/1.4 Inter,sans-serif;color:#d7dbe2;margin-top:6px}
#ar .grow{flex:1}
body.aron>*:not(#ar):not(#map):not(#toast){visibility:hidden!important}body.aron .maplibregl-marker,body.aron .maplibregl-control-container{display:none!important}body.aron #toast{z-index:130}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const el=document.createElement('div');el.id='ar';el.setAttribute('role','application');el.setAttribute('aria-label','Reality mode simulator');
el.innerHTML=`<video playsinline muted></video><div class="arbg"></div><canvas></canvas>
<div class="artop"><button data-a="close" aria-label="Exit Reality mode">✕</button><select data-a="dev" aria-label="Device"></select><span class="tag" id="ar-st"></span><span class="sp"></span><button data-a="mode">Minimal</button></div>
<div class="dock">
 <div class="row"><div class="pad"><button class="w" data-hold="fwd" aria-label="Walk forward">▲</button><button class="l" data-hold="left" aria-label="Turn left">◀</button><button class="s" data-hold="back" aria-label="Walk back">▼</button><button class="r" data-hold="right" aria-label="Turn right">▶</button></div>
  <div class="grow" style="display:flex;flex-direction:column;gap:6px"><div class="row"><button data-a="auto">Auto-walk</button><button data-a="spd">1×</button><button data-a="near">Start 300 m out</button></div>
  <div class="row"><select data-a="tgt" aria-label="Mission"></select><button data-a="more">More</button></div></div></div>
 <div class="more">
  <div class="row"><button data-a="real">Real GPS + compass</button><button data-a="cam">Use camera</button><button data-a="out">Outdoor contrast</button></div>
  <div class="row"><label>GPS error <input type="range" min="3" max="80" value="8" data-a="acc"><b id="ar-acc">±8 m</b></label><button data-a="lost">Signal loss</button></div>
  <div class="row"><button data-a="tnew">Test: new mission</button><button data-a="tpass">Test: mission passed</button><button data-a="pk">Packet</button><button data-a="info">Device info</button></div>
  <pre id="ar-pk" hidden></pre><div class="info" id="ar-info" hidden></div>
 </div></div>`;
document.body.appendChild(el);
const cv=el.querySelector('canvas'),ctx=cv.getContext('2d'),vid=el.querySelector('video'),dock=el.querySelector('.dock');dock.classList.add('col');

const A={on:false,dev:'spectacles',mode:'spatial',pos:null,head:0,fix:null,acc:8,lost:false,real:false,auto:false,spd:1,keys:{},cam:null,outdoor:false,raf:0,last:0,noiseAt:0,noise:[0,0],saved:null,mapAt:null,pkAt:0};
const U=()=>ARCORE.util;
function gauss(){let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function devSel(){const s=el.querySelector('[data-a=dev]');s.innerHTML=Object.entries(ARADAPTERS).map(([k,a])=>'<option value="'+k+'"'+(k===A.dev?' selected':'')+'>'+a.name+'</option>').join('');const a=ARADAPTERS[A.dev],t=$('#ar-st');
  t.textContent=a.status==='implemented'?'Implemented':a.status==='simulated'?'Sim · untested HW':'Template';t.className='tag '+(a.status==='implemented'?'impl':a.status==='simulated'?'sim':'tpl')}
function tgtSel(){const s=el.querySelector('[data-a=tgt]'),L=ARCORE.targets(),cur=ARCORE.state.target;s.innerHTML=L.length?L.map(m=>'<option value="'+m.id+'"'+(m.id===cur?' selected':'')+'>'+SM.T(m.title).slice(0,40)+' · '+ARDRAW.fmtD(SM.km(A.pos||SM.ME(),SM.place(m))*1000)+'</option>').join(''):'<option>No missions with a place</option>'}
function setMode(m){A.mode=m;el.classList.toggle('min',m==='minimal');el.querySelector('[data-a=mode]').textContent=m==='minimal'?'Minimal HUD':'Spatial AR'}

/* ---------- world view: first-person 3D map (simulation) or the real camera ---------- */
function mapCam(force){const map=SM.map();if(!map||A.cam)return;const p=A.pos;if(!p)return;const k=p.x.toFixed(6)+p.y.toFixed(6)+Math.round(A.head*2);if(!force&&k===A.mapAt)return;A.mapAt=k;
  const c=U().fromENU(p,Math.sin(A.head*D2R)*22,Math.cos(A.head*D2R)*22);map.jumpTo({center:[c.x,c.y],zoom:19.2,pitch:Math.min(map.getMaxPitch(),80),bearing:A.head})}
function project(p,h){const W=cv.clientWidth,H=cv.clientHeight,me=A.view.from,d=U().dist(me,p),rel=U().angDiff(A.view.head,U().bearing(me,p)),fwd=d*Math.cos(rel*D2R);if(fwd<1.5||Math.abs(rel)>80)return null;
  if(A.cam){const f=(W/2)/Math.tan(A.view.hfov/2*D2R),x=W/2+f*Math.tan(rel*D2R),y=H/2+f*(1.6-h)/fwd;return {x,y,scale:f/fwd*1.2}}
  const map=SM.map(),q=map.project([p.x,p.y]),f=1.5*H;return {x:q.x,y:q.y-h*f/fwd,scale:f/fwd*1.2}}

/* ---------- loop ---------- */
function loop(ts){if(!A.on)return;A.raf=requestAnimationFrame(loop);if(document.hidden)return;const minGap=A.mode==='minimal'?80:33;if(ts-A.last<minGap)return;const dt=Math.min(.25,(ts-(A.last||ts))/1000);A.last=ts;
  const k=A.keys,sp=1.4*A.spd;
  if(A.real){const L=SM.live();if(L.fix&&Date.now()-L.fix.t<30000){A.pos={x:L.fix.x,y:L.fix.y};A.fix={x:L.fix.x,y:L.fix.y,acc:L.fix.acc,t:L.fix.t}}else A.fix=A.fix?Object.assign({},A.fix,{lost:true}):null;if(L.heading!=null&&!k.left&&!k.right)A.head=L.heading}
  else{if(k.left)A.head=(A.head-70*dt+360)%360;if(k.right)A.head=(A.head+70*dt)%360;
    let mv=(k.fwd?1:0)-(k.back?.6:0);const pk=ARCORE.state.packet;
    if(A.auto&&pk&&pk.nav&&pk.nav.arrival!=='arrived'){const nx=pk.nav.ahead.find((q,i)=>i>0&&U().dist(A.pos,{x:q[1],y:q[0]})>6)||pk.nav.ahead[pk.nav.ahead.length-1];if(nx){const b=U().bearing(A.pos,{x:nx[1],y:nx[0]}),d=U().angDiff(A.head,b);A.head=(A.head+Math.max(-120*dt,Math.min(120*dt,d))+360)%360;mv=Math.abs(d)<60?1:.2}}
    if(mv)A.pos=U().fromENU(A.pos,Math.sin(A.head*D2R)*sp*mv*dt,Math.cos(A.head*D2R)*sp*mv*dt);
    const now=Date.now();if(now-A.noiseAt>1000){A.noiseAt=now;A.noise=[gauss()*A.acc*.5,gauss()*A.acc*.5]}
    if(A.lost){if(A.fix)A.fix=Object.assign({},A.fix,{lost:true})}else{const f=U().fromENU(A.pos,A.noise[0],A.noise[1]);A.fix={x:f.x,y:f.y,acc:A.acc,sim:true,t:now}}}
  const pk=ARCORE.step(A.fix,A.head);
  const W=cv.clientWidth,H=cv.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);mapCam();
  const vf=36.87,hf=A.cam?(W>H?62:48):2*Math.atan(Math.tan(vf/2*D2R)*W/H)/D2R;A.view={from:A.pos,head:A.head,hfov:hf,bottom:dock.getBoundingClientRect().top-26,top:Math.max(58,parseInt(getComputedStyle(el.querySelector('.artop')).height)+16),project};
  if(A.outdoor){ctx.save();ctx.fillStyle='rgba(0,0,0,.12)';ctx.fillRect(0,0,W,H);ctx.restore()}
  const ad=ARADAPTERS[A.dev];(A.mode==='minimal'?ARDRAW.drawMinimal:ARDRAW.drawSpatial)(ctx,W,H,pk,A.view);
  /* tiny status strip: what is simulated right now */
  ctx.save();ctx.font='700 11px Inter,sans-serif';ctx.fillStyle='rgba(255,255,255,.75)';ctx.textAlign='left';const dt0=dock.getBoundingClientRect().top;ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.65)';ctx.lineJoin='round';const stx=(A.real?'Real GPS':'Simulated walk')+' · ±'+Math.round(pk.gps?pk.gps.acc_m:0)+' m'+(pk.gps&&pk.gps.lost?' · NO SIGNAL':'')+(pk.nav?' · '+({walk:'walking route',close:'final approach',direct:'direct line (no walk data here)'}[pk.nav.route_kind]):'')+(A.cam?'':' · 3D map view');ctx.strokeText(stx,12,dt0-10);ctx.fillStyle='#fff';ctx.fillText(stx,12,dt0-10);ctx.restore();
  if(!$('#ar-pk').hidden&&Date.now()-A.pkAt>500){A.pkAt=Date.now();const s=JSON.stringify(pk);$('#ar-pk').textContent='HUD packet v1 · '+s.length+' bytes (what a pair of glasses would receive)\n'+JSON.stringify(Object.assign({},pk,{nav:pk.nav&&Object.assign({},pk.nav,{ahead:pk.nav.ahead.length+' points'})}),null,1)}}

/* ---------- open / close ---------- */
async function startCam(){try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});vid.srcObject=s;await vid.play();A.cam=s;el.classList.add('cam');btn('cam',true);SM.toast('Camera on · point it where you’re walking')}
  catch(e){A.cam=null;el.classList.remove('cam');btn('cam',false);SM.toast('Camera not available here (claude.ai blocks it). Using the 3D map view instead.')}}
function stopCam(){if(A.cam){A.cam.getTracks().forEach(t=>t.stop());A.cam=null}el.classList.remove('cam');btn('cam',false);A.mapAt=null}
const btn=(a,on)=>{const b=el.querySelector('[data-a='+a+']');if(b)b.classList.toggle('on',!!on)};
function open(id){if(A.on)return;ARCORE.loadNet();const map=SM.map();A.on=true;el.classList.add('on');document.body.classList.add('aron');
  if(!A.pos){const L=SM.live();A.pos=L.fix?{x:L.fix.x,y:L.fix.y}:Object.assign({},SM.ME())}
  if(map){A.saved={c:map.getCenter(),z:map.getZoom(),p:map.getPitch(),b:map.getBearing(),pad:map.getPadding(),mp:map.getMaxPitch()};try{map.setMaxPitch(85)}catch(e){}map.setPadding({top:0,bottom:0,left:0,right:0});['dragPan','dragRotate','scrollZoom','touchZoomRotate','doubleClickZoom','keyboard'].forEach(h=>map[h]&&map[h].disable())}
  const m=ARCORE.setTarget(id);if(m)A.head=U().bearing(A.pos,SM.place(m));setMode(ARADAPTERS[A.dev].mode);devSel();tgtSel();A.mapAt=null;mapCam(true);A.last=0;A.raf=requestAnimationFrame(loop);
  if(!m)SM.toast('No mission with a place right now. Accept a place mission or add an event side quest.')}
function close(){A.on=false;cancelAnimationFrame(A.raf);stopCam();el.classList.remove('on');document.body.classList.remove('aron');const map=SM.map();
  if(map&&A.saved){['dragPan','dragRotate','scrollZoom','touchZoomRotate','doubleClickZoom','keyboard'].forEach(h=>map[h]&&map[h].enable());map.setPadding(A.saved.pad);map.jumpTo({center:A.saved.c,zoom:A.saved.z,pitch:Math.min(A.saved.p,A.saved.mp),bearing:A.saved.b});try{map.setMaxPitch(A.saved.mp)}catch(e){}}}

/* ---------- input ---------- */
el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.tagName==='SELECT'||b.tagName==='INPUT')return;const a=b.dataset.a;SM.sfx('select');
  if(a==='close')close();
  if(a==='mode')setMode(A.mode==='minimal'?'spatial':'minimal');
  if(a==='auto'){A.auto=!A.auto;btn('auto',A.auto)}
  if(a==='spd'){A.spd=A.spd===1?5:A.spd===5?20:1;b.textContent=A.spd+'×'}
  if(a==='more'){dock.classList.toggle('col');b.classList.toggle('on',!dock.classList.contains('col'))}
  if(a==='near'){const m=ARCORE.state.target&&SM.byId(ARCORE.state.target);if(!m)return SM.toast('Pick a mission first');const T=SM.place(m);ARCORE.loadNet().then(()=>{
    /* try a few directions, keep the start whose walking route is closest to 300 m */
    let best=null;for(let k=0;k<8;k++){const b=k*45*D2R,s0=U().fromENU(T,Math.sin(b)*260,Math.cos(b)*260),rt=ARCORE.route(s0,T);let L=0;for(let i=1;i<rt.pts.length;i++)L+=U().dist(rt.pts[i-1],rt.pts[i]);const sc=(rt.walk?0:500)+Math.abs(L-300);if(!best||sc<best.sc)best={sc,p:rt.walk&&rt.pts.length>2?rt.pts[1]:rt.pts[0],walk:rt.walk,L}}
    ARCORE.state.notices.length=0;A.real=false;btn('real',false);A.pos={x:best.p.x,y:best.p.y};A.head=U().bearing(A.pos,T);ARCORE.setTarget(m.id);A.mapAt=null;SM.toast(best.walk?'Placed '+Math.round(best.L/10)*10+' m away by walking route':'Placed ~260 m away (no walk data here: straight line)')})}
  if(a==='real'){A.real=!A.real;btn('real',A.real);if(A.real){SM.startLive();SM.askCompass();SM.toast('Using real GPS and compass. Arrival can pay out for real.')}}
  if(a==='cam'){A.cam?stopCam():startCam()}
  if(a==='out'){A.outdoor=!A.outdoor;btn('out',A.outdoor)}
  if(a==='lost'){A.lost=!A.lost;btn('lost',A.lost)}
  if(a==='tnew')ARCORE.notify({k:'new',title:'Test: 25-min sprint',msg:'New mission · +$350'});
  if(a==='tpass'){ARCORE.notify({k:'pass',title:'Test mission',msg:'+$500'});SM.sfx('pass')}
  if(a==='pk'){const p=$('#ar-pk');p.hidden=!p.hidden;btn('pk',!p.hidden)}
  if(a==='info'){const i=$('#ar-info'),d=ARADAPTERS[A.dev];i.hidden=!i.hidden;btn('info',!i.hidden);i.innerHTML='<b>'+d.name+'</b> · '+(d.status==='implemented'?'implemented here':d.status==='simulated'?'simulated on your phone':'template for future devices')+'<br>'+Object.entries(d.caps).map(([k,v])=>'<b>'+k+'</b>: '+v).join('<br>')+'<br><i>'+d.real+'</i>'}});
el.addEventListener('change',e=>{const a=e.target.dataset.a;if(a==='dev'){A.dev=e.target.value;setMode(ARADAPTERS[A.dev].mode);devSel();if(!$('#ar-info').hidden){$('#ar-info').hidden=true;el.querySelector('[data-a=info]').click()}}
  if(a==='tgt'){const m=ARCORE.setTarget(e.target.value);if(m){SM.accept(m.id);SM.toast('Waypoint: '+SM.T(m.title))}}});
el.addEventListener('input',e=>{if(e.target.dataset.a==='acc'){A.acc=+e.target.value;$('#ar-acc').textContent='±'+A.acc+' m'}});
el.querySelectorAll('[data-hold]').forEach(b=>{const k=b.dataset.hold,on=e=>{e.preventDefault();A.keys[k]=true},off=()=>{A.keys[k]=false};b.addEventListener('pointerdown',on);['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,off))});
/* drag on the view to look around */
let drag=null;cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,h:A.head};cv.setPointerCapture(e.pointerId)});cv.addEventListener('pointermove',e=>{if(drag&&!(A.real&&SM.live().heading!=null))A.head=(drag.h-(e.clientX-drag.x)*.25+360)%360});cv.addEventListener('pointerup',()=>drag=null);
addEventListener('keydown',e=>{if(!A.on)return;const m={ArrowUp:'fwd',w:'fwd',ArrowDown:'back',s:'back',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'}[e.key];if(m){A.keys[m]=true;e.preventDefault()}if(e.key==='Escape')close()});
addEventListener('keyup',e=>{const m={ArrowUp:'fwd',w:'fwd',ArrowDown:'back',s:'back',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'}[e.key];if(m)A.keys[m]=false});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&A.cam){/* camera pauses with the page; nothing else runs while hidden */}});
window.ARSIM={open,close,get state(){return A}};
})();
